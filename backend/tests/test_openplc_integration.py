"""Integração REAL com o OpenPLC Runtime v4 (container oficial).

Só roda quando OPENPLC_INTEGRATION=1 e as credenciais estão no ambiente
(nunca no código). Veja docs/SETUP.md, seção "Teste de integração".

    OPENPLC_INTEGRATION=1 OPENPLC_URL=https://127.0.0.1:18443 \
    OPENPLC_USERNAME=... OPENPLC_PASSWORD=... OPENPLC_CA_FILE=... \
    backend/.venv/Scripts/python -m pytest -m integration -v
"""
import os
from pathlib import Path

import pytest

from backend.app.errors import OpenPlcAuthError, PlcRejected, PlcUnavailable
from backend.app.openplc import OpenPlcClient, OpenPlcSettings

pytestmark = pytest.mark.integration

ENABLED = os.environ.get("OPENPLC_INTEGRATION") == "1"
skip_unless_enabled = pytest.mark.skipif(not ENABLED, reason="defina OPENPLC_INTEGRATION=1 para testar o Runtime real")


@pytest.fixture
def client():
    settings = OpenPlcSettings.from_env(os.environ)
    c = OpenPlcClient(settings)
    yield c
    c.close()


@skip_unless_enabled
def test_real_runtime_ping_and_status(client):
    assert client.ping() is True
    status = client.status()
    assert status["plc_status"] in {"EMPTY", "INIT", "RUNNING", "STOPPED", "ERROR"}


@skip_unless_enabled
def test_real_runtime_start_without_program_is_not_running(client):
    # Observado: START:OK é respondido, mas sem programa o PLC continua EMPTY (confirmar com status).
    assert client.start() == "START:OK"
    assert client.status()["plc_status"] != "RUNNING"


@skip_unless_enabled
def test_real_runtime_stop_without_program_is_rejected(client):
    # Observado: STOP:ERROR quando não há programa carregado.
    with pytest.raises(PlcRejected):
        client.stop()


@skip_unless_enabled
def test_real_runtime_compile_of_raw_st_zip_fails_as_documented(client):
    # O Runtime compila C++ gerado pelo OpenPLC Editor; um ZIP só com main.st não compila.
    # Este teste registra esse limite real (não é um sucesso de compilação).
    import time

    zip_path = Path(__file__).resolve().parents[2] / "plc" / "catraca" / "pous" / "programs" / "main.st"
    import io
    import zipfile

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.write(zip_path, "main.st")
    client.upload_zip("catraca.zip", buf.getvalue())
    for _ in range(60):
        comp = client.compilation_status()
        if comp["status"] in {"SUCCESS", "FAILED"}:
            break
        time.sleep(1)
    assert comp["status"] == "FAILED"
    assert any("generated.hpp" in line for line in comp["logs"])


@skip_unless_enabled
def test_real_runtime_bad_password_is_auth_error(client):
    bad = OpenPlcClient(OpenPlcSettings(url=client.settings.url, username=client.settings.username,
                                        password="wrong-password-for-test",
                                        ca_file=client.settings.ca_file, verify_tls=client.settings.verify_tls))
    with pytest.raises(OpenPlcAuthError):
        bad.status()
    bad.close()


def test_unreachable_runtime_is_unavailable_without_real_server():
    # Não precisa do container: porta fechada local.
    c = OpenPlcClient(OpenPlcSettings(url="https://127.0.0.1:1", username="u", password="p", timeout_s=1))
    with pytest.raises(PlcUnavailable):
        c.ping()
    c.close()
