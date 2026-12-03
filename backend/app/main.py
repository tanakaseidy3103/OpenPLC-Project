import asyncio
import logging
import os
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Callable

from fastapi import FastAPI, File, HTTPException, Query, UploadFile, WebSocket, WebSocketDisconnect
from fastapi import Path as PathParam
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from .db import Database
from .errors import OpenPlcAuthError, PlcError, PlcUnavailable
from .openplc import MAX_UPLOAD_BYTES
from .plc import make_plc
from .station import Station

VERSION = "0.3.0"
SCAN_INTERVAL_S = 0.02  # igual à task0 do projeto OpenPLC (T#20ms)
CARD_ID_PATTERN = r"^[A-Za-z0-9_-]{1,64}$"
ZIP_TYPES = {"application/zip", "application/x-zip-compressed", "application/octet-stream"}

log = logging.getLogger("aiplc")


class SwipeIn(BaseModel):
    card_id: str = Field(pattern=CARD_ID_PATTERN)


class EmergencyIn(BaseModel):
    active: bool


class CardIn(BaseModel):
    holder: str = Field(min_length=1, max_length=100)
    authorized: bool


def configure_logging() -> None:
    level = os.environ.get("LOG_LEVEL", "INFO").upper()
    logging.basicConfig(level=level, format="%(asctime)s %(levelname)-7s %(name)s: %(message)s")


def create_app(db_path: str = None, plc_mode: str = None, clock: Callable[[], float] = time.monotonic,
               run_loop: bool = True, plc_transport=None) -> FastAPI:
    configure_logging()
    db_path = db_path or os.environ.get("DB_PATH", str(Path(__file__).resolve().parent.parent / "data" / "aiplc.db"))
    if db_path != ":memory:":
        Path(db_path).parent.mkdir(parents=True, exist_ok=True)
    mode = plc_mode or os.environ.get("PLC_MODE", "simulation")
    db = Database(db_path)
    plc = make_plc(mode, transport=plc_transport)
    station = Station(plc, db, clock)
    log.info("AI PLC Studio %s iniciado: modo=%s", VERSION, mode)
    clients: set = set()

    async def broadcast(message: dict):
        for ws in list(clients):
            try:
                await ws.send_json(message)
            except Exception:
                clients.discard(ws)

    def on_event(event: dict):
        message = {"type": "event", "event": event, "state": station.state()}
        try:
            asyncio.get_running_loop().create_task(broadcast(message))
        except RuntimeError:  # sem event loop (ex.: chamado fora do servidor)
            pass

    station.on_event = on_event

    async def scan_loop():
        while True:
            station.scan()
            await asyncio.sleep(SCAN_INTERVAL_S)

    @asynccontextmanager
    async def lifespan(app):
        task = asyncio.create_task(scan_loop()) if run_loop else None
        yield
        if task:
            task.cancel()
        if hasattr(plc, "client"):
            plc.client.close()

    app = FastAPI(title="AI PLC Studio", version=VERSION, lifespan=lifespan)
    app.state.station = station

    @app.exception_handler(PlcError)
    async def plc_error(_, exc: PlcError):
        return JSONResponse(status_code=exc.status_code, content={"detail": str(exc)})

    def require_openplc():
        if plc.simulated:
            raise HTTPException(409, "operação disponível apenas no modo openplc (PLC_MODE=openplc)")
        return plc.client

    # --- saúde e configuração ----------------------------------------------

    @app.get("/api/health", tags=["sistema"], summary="Saúde do backend (não consulta o Runtime)")
    async def health():
        db.conn.execute("SELECT 1").fetchone()
        return {"status": "ok", "version": VERSION, "mode": mode, "database": "ok"}

    @app.get("/api/config", tags=["sistema"], summary="Configuração ativa (sem segredos)")
    async def config():
        data = {"version": VERSION, "mode": mode, "scan_interval_s": SCAN_INTERVAL_S,
                "simulated": plc.simulated}
        if not plc.simulated:
            s = plc.client.settings
            data["openplc"] = {"url": s.url, "username_configured": bool(s.username),
                               "password_configured": bool(s.password), "tls_verified": s.verify_tls,
                               "ca_file_configured": bool(s.ca_file), "timeout_s": s.timeout_s}
        return data

    # --- PLC simulado (modo simulation) ------------------------------------

    @app.get("/api/state", tags=["PLC"], summary="Estado atual das entradas e saídas")
    async def get_state():
        return station.state()

    @app.post("/api/rfid/swipe", tags=["simulação"], summary="Aproximar cartão (simulação)")
    async def swipe(body: SwipeIn):
        return station.swipe(body.card_id)

    @app.post("/api/sensors/passage", status_code=204, tags=["simulação"], summary="Passagem (simulação)")
    async def passage():
        station.passage()

    @app.post("/api/emergency", status_code=204, tags=["simulação"], summary="Bloqueio operacional (simulação)")
    async def emergency(body: EmergencyIn):
        station.set_emergency(body.active)

    @app.get("/api/events", tags=["histórico"], summary="Histórico de eventos (mais recente primeiro)")
    async def events(limit: int = Query(50, ge=1, le=500)):
        return db.list_events(limit)

    @app.get("/api/cards", tags=["cartões"], summary="Cartões cadastrados")
    async def cards():
        return db.list_cards()

    @app.put("/api/cards/{card_id}", tags=["cartões"], summary="Cadastrar ou alterar cartão")
    async def put_card(body: CardIn, card_id: str = PathParam(pattern=CARD_ID_PATTERN)):
        return db.upsert_card(card_id, body.holder, body.authorized)

    @app.delete("/api/cards/{card_id}", status_code=204, tags=["cartões"], summary="Remover cartão")
    async def delete_card(card_id: str = PathParam(pattern=CARD_ID_PATTERN)):
        if not db.delete_card(card_id):
            raise HTTPException(404, "cartão não encontrado")

    # --- OpenPLC Runtime v4 (modo openplc) ---------------------------------

    @app.get("/api/runtime", tags=["OpenPLC Runtime"], summary="Estado da conexão com o Runtime (consulta ao vivo)")
    def runtime_status():
        if plc.simulated:
            return {"mode": mode, "applicable": False,
                    "message": "modo simulação: o OpenPLC Runtime não é usado"}
        client = plc.client
        base = {"mode": mode, "applicable": True, "url": client.settings.url}
        try:
            reachable = client.ping()
            plc.connected = reachable
            status = client.status()
            return {**base, "reachable": reachable, "authenticated": True, "error": None, **status}
        except OpenPlcAuthError as exc:
            plc.connected = False
            return {**base, "reachable": True, "authenticated": False, "error": str(exc),
                    "plc_status": None, "switch_position": None}
        except PlcUnavailable as exc:
            plc.connected = False
            return {**base, "reachable": False, "authenticated": False, "error": str(exc),
                    "plc_status": None, "switch_position": None}

    @app.post("/api/runtime/start", tags=["OpenPLC Runtime"], summary="Iniciar o PLC no Runtime")
    def runtime_start():
        client = require_openplc()
        reply = client.start()
        return {"result": reply, "plc_status": client.status()["plc_status"]}

    @app.post("/api/runtime/stop", tags=["OpenPLC Runtime"], summary="Parar o PLC no Runtime")
    def runtime_stop():
        client = require_openplc()
        reply = client.stop()
        return {"result": reply, "plc_status": client.status()["plc_status"]}

    @app.post("/api/runtime/upload", tags=["OpenPLC Runtime"],
              summary="Enviar projeto (ZIP gerado pelo OpenPLC Editor) e compilar")
    def runtime_upload(file: UploadFile = File(...)):
        client = require_openplc()
        if file.content_type not in ZIP_TYPES:
            raise HTTPException(415, "envie um arquivo .zip")
        data = file.file.read(MAX_UPLOAD_BYTES + 1)
        if len(data) > MAX_UPLOAD_BYTES:
            raise HTTPException(413, "arquivo maior que 10 MB")
        return client.upload_zip(file.filename or "project.zip", data)

    @app.get("/api/runtime/compilation", tags=["OpenPLC Runtime"], summary="Status da compilação")
    def runtime_compilation():
        return require_openplc().compilation_status()

    @app.get("/api/runtime/logs", tags=["OpenPLC Runtime"], summary="Logs do Runtime (últimas entradas)")
    def runtime_logs(limit: int = Query(100, ge=1, le=1000)):
        return {"logs": require_openplc().runtime_logs(limit)}

    # --- WebSocket ---------------------------------------------------------

    @app.websocket("/ws")
    async def ws(websocket: WebSocket):
        await websocket.accept()
        clients.add(websocket)
        await websocket.send_json({"type": "snapshot", "state": station.state(), "events": db.list_events(50)})
        try:
            while True:
                await websocket.receive_text()  # mantém a conexão; o cliente não envia comandos
        except WebSocketDisconnect:
            clients.discard(websocket)

    return app
