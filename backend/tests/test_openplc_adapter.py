"""Adaptador OpenPLC Runtime v4 testado com um Runtime simulado por httpx.MockTransport.

Estes testes NÃO provam a integração real. O teste de integração contra o
container oficial está em test_openplc_integration.py (marcado com `integration`).
"""
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from backend.app.errors import OpenPlcAuthError, OpenPlcProtocolError, PlcNotSupported, PlcRejected, PlcUnavailable
from backend.app.main import create_app
from backend.app.openplc import MAX_UPLOAD_BYTES, OpenPlcClient, OpenPlcSettings

USER, PASSWORD = "engineer-test", "not-a-real-secret"


class FakeRuntime:
    """Comportamento documentado do Runtime v4, com os formatos observados no Runtime real."""

    def __init__(self):
        self.token_valid = True
        self.login_status = 200
        self.status_value = "STATUS:EMPTY"
        self.start_reply = "START:OK"
        self.stop_reply = "STOP:ERROR"
        self.forbidden = False
        self.server_error = False
        self.calls = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        path = request.url.path.removeprefix("/api")
        self.calls.append((request.method, path))
        if path == "/login":
            body = json.loads(request.content)
            if self.login_status != 200 or body != {"username": USER, "password": PASSWORD}:
                return httpx.Response(401, text="Wrong username or password")
            self.token_valid = True
            return httpx.Response(200, json={"access_token": "tok-1"})
        if self.server_error:
            return httpx.Response(500, json={"msg": "boom"})
        if not request.headers.get("Authorization", "").startswith("Bearer ") or not self.token_valid:
            return httpx.Response(401, json={"msg": "Missing Authorization Header"})
        if self.forbidden:
            return httpx.Response(403, json={"msg": "forbidden"})
        if path == "/status":
            return httpx.Response(200, json={"status": self.status_value, "switchPosition": "run"})
        if path == "/ping":
            return httpx.Response(200, json={"status": "PING:OK"})
        if path == "/start-plc":
            return httpx.Response(200, json={"status": self.start_reply})
        if path == "/stop-plc":
            return httpx.Response(200, json={"status": self.stop_reply})
        if path == "/upload-file":
            return httpx.Response(200, json={"UploadFileFail": "", "CompilationStatus": "COMPILING"})
        if path == "/compilation-status":
            return httpx.Response(200, json={"status": "IDLE", "logs": [], "exit_code": None})
        if path == "/runtime-logs":
            return httpx.Response(200, json={"runtime-logs": [{"id": 1, "level": "INFO", "message": "x",
                                                                 "timestamp": "t"}]})
        return httpx.Response(404, json={"msg": "not found"})


def make_client(runtime, **overrides):
    settings = OpenPlcSettings(url="https://plc.test:8443", username=USER, password=PASSWORD, **overrides)
    return OpenPlcClient(settings, transport=httpx.MockTransport(runtime))


def test_login_then_status_strips_prefix():
    rt = FakeRuntime()
    rt.status_value = "STATUS:RUNNING"
    client = make_client(rt)
    assert client.status() == {"plc_status": "RUNNING", "switch_position": "run"}
    assert rt.calls[0] == ("POST", "/login")


def test_expired_token_is_renewed_once():
    rt = FakeRuntime()
    client = make_client(rt)
    client.status()  # login inicial
    rt.token_valid = False  # token expirou no servidor (15 min)
    assert client.status()["plc_status"] == "EMPTY"  # 401 -> novo login -> nova tentativa
    assert rt.calls.count(("POST", "/login")) == 2


def test_wrong_password_is_auth_error_without_leaking_secret():
    rt = FakeRuntime()
    rt.login_status = 401
    with pytest.raises(OpenPlcAuthError) as exc:
        make_client(rt).status()
    assert PASSWORD not in str(exc.value)


def test_missing_credentials_fail_clearly():
    client = OpenPlcClient(OpenPlcSettings(url="https://plc.test:8443"), transport=httpx.MockTransport(FakeRuntime()))
    with pytest.raises(OpenPlcAuthError, match="não configurados"):
        client.ping()


def test_connection_refused_is_unavailable():
    def refuse(request):
        raise httpx.ConnectError("refused", request=request)

    with pytest.raises(PlcUnavailable, match="conexão recusada"):
        make_client(refuse).ping()


def test_timeout_is_unavailable():
    def slow(request):
        raise httpx.ReadTimeout("slow", request=request)

    with pytest.raises(PlcUnavailable, match="tempo esgotado"):
        make_client(slow).ping()


def test_forbidden_role_is_reported():
    rt = FakeRuntime()
    rt.forbidden = True
    with pytest.raises(OpenPlcAuthError, match="sem permissão"):
        make_client(rt).start()


def test_runtime_5xx_is_protocol_error():
    rt = FakeRuntime()
    rt.server_error = True
    with pytest.raises(OpenPlcProtocolError):
        make_client(rt).status()


def test_start_rejection_is_reported():
    rt = FakeRuntime()
    rt.start_reply = "START:ERROR_SWITCH_STOP"
    with pytest.raises(PlcRejected, match="START:ERROR_SWITCH_STOP"):
        make_client(rt).start()


def test_stop_error_is_rejection():
    with pytest.raises(PlcRejected):
        make_client(FakeRuntime()).stop()  # Runtime real sem programa responde STOP:ERROR


def test_upload_sends_zip_as_multipart_and_checks_size():
    rt = FakeRuntime()
    client = make_client(rt)
    body = client.upload_zip("project.zip", b"PK\x03\x04fake")
    assert body["CompilationStatus"] == "COMPILING"
    with pytest.raises(PlcNotSupported, match="10 MB"):
        client.upload_zip("big.zip", b"0" * (MAX_UPLOAD_BYTES + 1))


def test_runtime_logs_respects_limit():
    assert make_client(FakeRuntime()).runtime_logs(1)[0]["message"] == "x"


def test_settings_from_env_default_to_verified_tls():
    s = OpenPlcSettings.from_env({})
    assert s.url == "https://127.0.0.1:8443" and s.verify_tls is True and s.username is None
    s = OpenPlcSettings.from_env({"OPENPLC_VERIFY_TLS": "false", "OPENPLC_URL": "https://h:8443/"})
    assert s.verify_tls is False and s.url == "https://h:8443"


# --- rotas da API em modo openplc (Runtime simulado) ------------------------------------

@pytest.fixture
def openplc_app(monkeypatch):
    monkeypatch.setenv("OPENPLC_USERNAME", USER)
    monkeypatch.setenv("OPENPLC_PASSWORD", PASSWORD)
    rt = FakeRuntime()
    app = create_app(db_path=":memory:", plc_mode="openplc", run_loop=False, plc_transport=httpx.MockTransport(rt))
    with TestClient(app) as c:
        c.runtime = rt
        yield c


def test_runtime_endpoint_reports_connected(openplc_app):
    r = openplc_app.get("/api/runtime").json()
    assert r["reachable"] is True and r["authenticated"] is True
    assert r["plc_status"] == "EMPTY" and r["error"] is None


def test_runtime_endpoint_reports_unreachable(openplc_app):
    def down(request):
        raise httpx.ConnectError("refused", request=request)

    openplc_app.app.state.station.plc.client._http._transport = httpx.MockTransport(down)
    r = openplc_app.get("/api/runtime").json()
    assert r["reachable"] is False and "indisponível" in r["error"]


def test_start_when_runtime_unavailable_returns_503(openplc_app):
    def down(request):
        raise httpx.ConnectError("refused", request=request)

    openplc_app.app.state.station.plc.client._http._transport = httpx.MockTransport(down)
    r = openplc_app.post("/api/runtime/start")
    assert r.status_code == 503 and "indisponível" in r.json()["detail"]


def test_start_and_stop_routes(openplc_app):
    assert openplc_app.post("/api/runtime/start").json() == {"result": "START:OK", "plc_status": "EMPTY"}
    r = openplc_app.post("/api/runtime/stop")
    assert r.status_code == 409 and "STOP:ERROR" in r.json()["detail"]


def test_upload_route_rejects_non_zip_and_forwards_zip(openplc_app):
    r = openplc_app.post("/api/runtime/upload", files={"file": ("a.txt", b"x", "text/plain")})
    assert r.status_code == 415
    r = openplc_app.post("/api/runtime/upload", files={"file": ("p.zip", b"PK..", "application/zip")})
    assert r.status_code == 200 and r.json()["CompilationStatus"] == "COMPILING"


def test_config_never_exposes_secrets(openplc_app):
    text = json.dumps(openplc_app.get("/api/config").json())
    assert PASSWORD not in text and USER not in text
    assert "password_configured" in text


def test_simulation_runtime_routes_are_not_applicable():
    app = create_app(db_path=":memory:", plc_mode="simulation", run_loop=False)
    with TestClient(app) as c:
        assert c.get("/api/runtime").json()["applicable"] is False
        assert c.post("/api/runtime/start").status_code == 409
        assert c.get("/api/config").json()["simulated"] is True


def test_health_endpoint():
    app = create_app(db_path=":memory:", plc_mode="simulation", run_loop=False)
    with TestClient(app) as c:
        assert c.get("/api/health").json()["status"] == "ok"
