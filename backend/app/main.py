import asyncio
import os
import time
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi import Path as PathParam
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from .db import Database
from .plc import PlcUnavailable, make_plc
from .station import Station

SCAN_INTERVAL_S = 0.02  # igual à task0 do projeto OpenPLC (T#20ms)
CARD_ID_PATTERN = r"^[A-Za-z0-9_-]{1,64}$"


class SwipeIn(BaseModel):
    card_id: str = Field(pattern=CARD_ID_PATTERN)


class EmergencyIn(BaseModel):
    active: bool


class CardIn(BaseModel):
    holder: str = Field(min_length=1, max_length=100)
    authorized: bool


def create_app(db_path: str = None, plc_mode: str = None, clock=time.monotonic, run_loop: bool = True) -> FastAPI:
    db_path = db_path or os.environ.get("DB_PATH", str(Path(__file__).resolve().parent.parent / "data" / "aiplc.db"))
    if db_path != ":memory:":
        Path(db_path).parent.mkdir(parents=True, exist_ok=True)
    db = Database(db_path)
    station = Station(make_plc(plc_mode or os.environ.get("PLC_MODE", "simulation")), db, clock)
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

    app = FastAPI(title="AI PLC Studio", lifespan=lifespan)
    app.state.station = station

    @app.exception_handler(PlcUnavailable)
    async def plc_unavailable(_, exc):
        return JSONResponse(status_code=503, content={"detail": str(exc)})

    @app.get("/health")
    async def health():
        return {"status": "ok"}

    @app.get("/api/state")
    async def get_state():
        return station.state()

    @app.post("/api/rfid/swipe")
    async def swipe(body: SwipeIn):
        return station.swipe(body.card_id)

    @app.post("/api/sensors/passage", status_code=204)
    async def passage():
        station.passage()

    @app.post("/api/emergency", status_code=204)
    async def emergency(body: EmergencyIn):
        station.set_emergency(body.active)

    @app.get("/api/events")
    async def events(limit: int = Query(50, ge=1, le=500)):
        return db.list_events(limit)

    @app.get("/api/cards")
    async def cards():
        return db.list_cards()

    @app.put("/api/cards/{card_id}")
    async def put_card(body: CardIn, card_id: str = PathParam(pattern=CARD_ID_PATTERN)):
        return db.upsert_card(card_id, body.holder, body.authorized)

    @app.delete("/api/cards/{card_id}", status_code=204)
    async def delete_card(card_id: str = PathParam(pattern=CARD_ID_PATTERN)):
        if not db.delete_card(card_id):
            raise HTTPException(404, "cartão não encontrado")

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

