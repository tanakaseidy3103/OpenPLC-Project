import json
import sqlite3
import time

SCHEMA = """
CREATE TABLE IF NOT EXISTS cards (
  card_id TEXT PRIMARY KEY, holder TEXT NOT NULL, authorized INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts REAL NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL);
"""
DEMO_CARDS = [("CARD-0001", "Visitante autorizado", 1), ("CARD-0002", "Cartão bloqueado", 0)]


class Database:
    def __init__(self, path: str):
        self.conn = sqlite3.connect(path, check_same_thread=False, timeout=10)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA journal_mode=WAL")
        self.conn.executescript(SCHEMA)
        if not self.conn.execute("SELECT 1 FROM cards LIMIT 1").fetchone():
            self.conn.executemany("INSERT INTO cards VALUES (?, ?, ?)", DEMO_CARDS)
        self.conn.commit()

    def get_card(self, card_id: str):
        row = self.conn.execute("SELECT * FROM cards WHERE card_id = ?", (card_id,)).fetchone()
        return _card(row) if row else None

    def list_cards(self):
        return [_card(r) for r in self.conn.execute("SELECT * FROM cards ORDER BY card_id")]

    def upsert_card(self, card_id: str, holder: str, authorized: bool):
        self.conn.execute("INSERT OR REPLACE INTO cards VALUES (?, ?, ?)", (card_id, holder, int(authorized)))
        self.conn.commit()
        return self.get_card(card_id)

    def delete_card(self, card_id: str) -> bool:
        deleted = self.conn.execute("DELETE FROM cards WHERE card_id = ?", (card_id,)).rowcount
        self.conn.commit()
        return deleted > 0

    def log(self, kind: str, data: dict) -> dict:
        ts = time.time()
        cur = self.conn.execute("INSERT INTO events (ts, kind, data) VALUES (?, ?, ?)", (ts, kind, json.dumps(data)))
        self.conn.commit()
        return {"id": cur.lastrowid, "ts": ts, "kind": kind, "data": data}

    def list_events(self, limit: int):
        rows = self.conn.execute("SELECT * FROM events ORDER BY id DESC LIMIT ?", (limit,))
        return [{"id": r["id"], "ts": r["ts"], "kind": r["kind"], "data": json.loads(r["data"])} for r in rows]


def _card(row):
    return {"card_id": row["card_id"], "holder": row["holder"], "authorized": bool(row["authorized"])}
