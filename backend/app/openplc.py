"""Adaptador para o OpenPLC Runtime v4 (REST, HTTPS, autenticação JWT).

Somente os endpoints verificados contra o Runtime real (imagem
ghcr.io/autonomy-logic/openplc-runtime, v4.4.0) são usados:

  POST /api/login            {username, password} -> {access_token}
  GET  /api/status           -> {status: "STATUS:<X>", switchPosition}
  GET  /api/ping             -> {status: "PING:OK"}
  GET  /api/start-plc        -> {status: "START:OK" | "START:ERROR_..."}
  GET  /api/stop-plc         -> {status: "STOP:..."}
  POST /api/upload-file      multipart `file` = ZIP gerado pelo OpenPLC Editor
  GET  /api/compilation-status
  GET  /api/runtime-logs?id=

NÃO implementado (não existe na API REST verificada): leitura/escrita de
variáveis (entradas/saídas). O monitoramento de variáveis usa o WebSocket
/api/debug, cujo protocolo não foi verificado aqui.
"""
import logging
from dataclasses import dataclass
from typing import Any, Optional

import httpx

from .errors import OpenPlcAuthError, OpenPlcProtocolError, PlcNotSupported, PlcRejected, PlcUnavailable

log = logging.getLogger("aiplc.openplc")

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # limite do próprio Runtime por arquivo


@dataclass(frozen=True)
class OpenPlcSettings:
    url: str = "https://127.0.0.1:8443"
    username: Optional[str] = None
    password: Optional[str] = None
    ca_file: Optional[str] = None      # certificado do Runtime (autoassinado) para verificar TLS
    verify_tls: bool = True
    timeout_s: float = 5.0

    @classmethod
    def from_env(cls, env) -> "OpenPlcSettings":
        verify = env.get("OPENPLC_VERIFY_TLS", "true").strip().lower() not in ("0", "false", "no")
        return cls(
            url=env.get("OPENPLC_URL", cls.url).rstrip("/"),
            username=env.get("OPENPLC_USERNAME") or None,
            password=env.get("OPENPLC_PASSWORD") or None,
            ca_file=env.get("OPENPLC_CA_FILE") or None,
            verify_tls=verify,
            timeout_s=float(env.get("OPENPLC_TIMEOUT_S", "5")),
        )


def _strip_prefix(value: Any) -> Optional[str]:
    """'STATUS:RUNNING' -> 'RUNNING'; 'START:OK' -> 'OK'; None fica None."""
    if not isinstance(value, str):
        return None
    return value.split(":", 1)[1] if ":" in value else value


class OpenPlcClient:
    def __init__(self, settings: OpenPlcSettings, transport: Optional[httpx.BaseTransport] = None):
        self.settings = settings
        verify = settings.ca_file or settings.verify_tls
        if not settings.verify_tls:
            log.warning("OPENPLC_VERIFY_TLS=false: certificado do Runtime NÃO é verificado (use só em laboratório)")
        self._http = httpx.Client(
            base_url=f"{settings.url}/api",
            verify=verify,
            timeout=settings.timeout_s,
            transport=transport,
        )
        self._token: Optional[str] = None

    def close(self) -> None:
        self._http.close()

    # --- transporte -------------------------------------------------------

    def _login(self) -> None:
        if not self.settings.username or not self.settings.password:
            raise OpenPlcAuthError("OPENPLC_USERNAME e OPENPLC_PASSWORD não configurados")
        try:
            r = self._http.post("/login", json={"username": self.settings.username,
                                                "password": self.settings.password})
        except httpx.HTTPError as exc:
            raise self._unreachable(exc) from exc
        if r.status_code == 401:
            raise OpenPlcAuthError("Runtime recusou o usuário/senha configurados")
        if r.status_code == 429:
            raise OpenPlcAuthError(f"Runtime bloqueou o login temporariamente (aguarde {r.headers.get('Retry-After', '?')} s)")
        if r.status_code != 200:
            raise OpenPlcProtocolError(f"login: HTTP {r.status_code}")
        token = r.json().get("access_token")
        if not isinstance(token, str):
            raise OpenPlcProtocolError("login: resposta sem access_token")
        self._token = token

    def _request(self, method: str, path: str, *, retry_auth: bool = True, **kwargs) -> httpx.Response:
        if self._token is None:
            self._login()
        try:
            r = self._http.request(method, path, headers={"Authorization": f"Bearer {self._token}"}, **kwargs)
        except httpx.HTTPError as exc:
            raise self._unreachable(exc) from exc
        if r.status_code == 401 and retry_auth:  # token expira em 15 min
            self._token = None
            return self._request(method, path, retry_auth=False, **kwargs)
        if r.status_code == 401:
            raise OpenPlcAuthError("token recusado pelo Runtime")
        if r.status_code == 403:
            raise OpenPlcAuthError(f"usuário sem permissão para {method} {path} (perfil admin/engineer necessário)")
        if r.status_code >= 500:
            raise OpenPlcProtocolError(f"{method} {path}: HTTP {r.status_code}")
        return r

    def _unreachable(self, exc: Exception) -> PlcUnavailable:
        kind = "tempo esgotado" if isinstance(exc, httpx.TimeoutException) else "conexão recusada ou inválida"
        log.warning("OpenPLC Runtime inacessível em %s: %s", self.settings.url, kind)
        return PlcUnavailable(f"OpenPLC Runtime indisponível em {self.settings.url} ({kind})")

    @staticmethod
    def _json(r: httpx.Response) -> dict:
        try:
            body = r.json()
        except ValueError as exc:
            raise OpenPlcProtocolError("resposta do Runtime não é JSON") from exc
        if not isinstance(body, dict):
            raise OpenPlcProtocolError("resposta do Runtime com formato inesperado")
        return body

    # --- operações --------------------------------------------------------

    def ping(self) -> bool:
        body = self._json(self._request("GET", "/ping"))
        return body.get("status") == "PING:OK"

    def status(self) -> dict:
        body = self._json(self._request("GET", "/status"))
        return {"plc_status": _strip_prefix(body.get("status")),
                "switch_position": body.get("switchPosition")}

    def start(self) -> str:
        # Observado no Runtime real: "START:OK" (sem programa, o PLC continua EMPTY; confirme com status()).
        reply = self._json(self._request("GET", "/start-plc")).get("status")
        if reply != "START:OK":
            raise PlcRejected(f"Runtime recusou o start: {reply}")
        return reply

    def stop(self) -> str:
        # Observado no Runtime real sem programa: "STOP:ERROR". Com programa, a resposta de sucesso não foi
        # verificada; por isso só respostas com ERROR ou ausentes são tratadas como recusa.
        reply = self._json(self._request("GET", "/stop-plc")).get("status")
        if not isinstance(reply, str) or "ERROR" in reply.upper():
            raise PlcRejected(f"Runtime recusou o stop: {reply}")
        return reply

    def upload_zip(self, filename: str, data: bytes) -> dict:
        if len(data) > MAX_UPLOAD_BYTES:
            raise PlcNotSupported("arquivo maior que 10 MB (limite do Runtime)")
        r = self._request("POST", "/upload-file", files={"file": (filename, data, "application/zip")})
        body = self._json(r)
        if body.get("UploadFileFail"):
            raise PlcRejected(f"upload recusado: {body['UploadFileFail']}")
        return body

    def compilation_status(self) -> dict:
        return self._json(self._request("GET", "/compilation-status"))

    def runtime_logs(self, limit: int) -> list:
        body = self._json(self._request("GET", "/runtime-logs"))
        logs = body.get("runtime-logs", [])
        return logs[-limit:]


class OpenPlcRuntimePlc:
    """Backend de PLC que delega ao OpenPLC Runtime v4. Não simula entradas."""

    mode = "openplc"
    simulated = False

    def __init__(self, client: OpenPlcClient):
        self.client = client
        self.connected = False
        self.label = "OpenPLC Runtime v4 — conexão REST (HTTPS)"
        self.inputs: dict = {}
        self.outputs: dict = {}

    def write_input(self, name: str, value: bool) -> None:
        raise PlcNotSupported(
            "entradas simuladas não existem no modo OpenPLC: a API REST do Runtime não permite escrever variáveis. "
            "Use PLC_MODE=simulation para RFID/passagem/emergência")

    def scan(self, now: float) -> None:  # o ciclo é executado pelo Runtime, não pelo backend
        return None
