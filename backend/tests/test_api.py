import pytest
from fastapi.testclient import TestClient

from backend.app.main import create_app


class FakeClock:
    def __init__(self):
        self.now = 0.0

    def __call__(self):
        return self.now


@pytest.fixture
def clock():
    return FakeClock()


@pytest.fixture
def client(clock):
    app = create_app(db_path=":memory:", plc_mode="simulation", clock=clock, run_loop=False)
    with TestClient(app) as c:
        c.station = app.state.station
        yield c


def advance(client, clock, seconds):
    end = clock.now + seconds
    while clock.now < end:
        clock.now = round(clock.now + 0.02, 6)
        client.station.scan()


def test_state_reports_simulation_mode(client):
    s = client.get("/api/state").json()
    assert s["mode"] == "simulation"
    assert "não é o OpenPLC" in s["mode_label"]
    assert s["outputs"] == {"GATE_UNLOCK": False}


def test_authorized_card_opens_gate(client):
    r = client.post("/api/rfid/swipe", json={"card_id": "CARD-0001"}).json()
    assert r == {"card_id": "CARD-0001", "granted": True, "reason": None}
    assert client.get("/api/state").json()["outputs"]["GATE_UNLOCK"] is True


@pytest.mark.parametrize("card,reason", [("CARD-0002", "card_not_authorized"), ("XYZ", "unknown_card")])
def test_invalid_cards_denied(client, card, reason):
    r = client.post("/api/rfid/swipe", json={"card_id": card}).json()
    assert r["granted"] is False and r["reason"] == reason
    assert client.get("/api/state").json()["outputs"]["GATE_UNLOCK"] is False


def test_emergency_keeps_gate_locked(client):
    assert client.post("/api/emergency", json={"active": True}).status_code == 204
    r = client.post("/api/rfid/swipe", json={"card_id": "CARD-0001"}).json()
    assert r == {"card_id": "CARD-0001", "granted": False, "reason": "plc_kept_locked"}


def test_passage_relocks_and_timeout_relocks(client, clock):
    client.post("/api/rfid/swipe", json={"card_id": "CARD-0001"})
    client.post("/api/sensors/passage")
    assert client.get("/api/state").json()["outputs"]["GATE_UNLOCK"] is False

    advance(client, clock, 1)
    client.post("/api/rfid/swipe", json={"card_id": "CARD-0001"})
    advance(client, clock, 4.9)
    assert client.get("/api/state").json()["outputs"]["GATE_UNLOCK"] is True
    advance(client, clock, 0.2)
    assert client.get("/api/state").json()["outputs"]["GATE_UNLOCK"] is False


def test_swipe_during_active_pulse_still_creates_edge(client):
    # bug achado no teste e2e: cartão negado na emergência, emergência desligada e cartão de novo < 200 ms
    client.post("/api/emergency", json={"active": True})
    client.post("/api/rfid/swipe", json={"card_id": "CARD-0001"})
    client.post("/api/emergency", json={"active": False})
    assert client.post("/api/rfid/swipe", json={"card_id": "CARD-0001"}).json()["granted"] is True


def test_events_logged_newest_first(client):
    client.post("/api/rfid/swipe", json={"card_id": "CARD-0001"})
    kinds = [e["kind"] for e in client.get("/api/events").json()]
    assert kinds == ["access", "gate"]


def test_card_crud(client):
    assert client.put("/api/cards/NEW-1", json={"holder": "Ana", "authorized": True}).status_code == 200
    assert client.post("/api/rfid/swipe", json={"card_id": "NEW-1"}).json()["granted"] is True
    assert client.delete("/api/cards/NEW-1").status_code == 204
    assert client.delete("/api/cards/NEW-1").status_code == 404


@pytest.mark.parametrize("body", [{}, {"card_id": ""}, {"card_id": "a b"}, {"card_id": "x" * 65}])
def test_swipe_validation(client, body):
    assert client.post("/api/rfid/swipe", json=body).status_code == 422


def test_websocket_snapshot_and_events(client):
    with client.websocket_connect("/ws") as ws:
        assert ws.receive_json()["type"] == "snapshot"
        client.post("/api/rfid/swipe", json={"card_id": "CARD-0001"})
        kinds = {ws.receive_json()["event"]["kind"] for _ in range(2)}
        assert kinds == {"gate", "access"}


def test_openplc_mode_never_simulates_inputs(monkeypatch):
    # sem Runtime real: a API responde com erro claro e NÃO cai para a simulação
    for var in ("OPENPLC_USERNAME", "OPENPLC_PASSWORD"):
        monkeypatch.delenv(var, raising=False)
    app = create_app(db_path=":memory:", plc_mode="openplc", run_loop=False)
    with TestClient(app) as c:
        s = c.get("/api/state").json()
        assert s["mode"] == "openplc" and s["connected"] is False and s["simulated"] is False
        assert s["inputs"] == {} and s["outputs"] == {}
        r = c.post("/api/rfid/swipe", json={"card_id": "CARD-0001"})
        assert r.status_code == 409 and "modo openplc" in r.json()["detail"]
        assert c.post("/api/sensors/passage").status_code == 409
        assert c.post("/api/emergency", json={"active": True}).status_code == 409
        assert c.get("/api/events").json() == []  # nenhum evento simulado foi gravado
