// Espelha as respostas de backend/app (main.py, station.py, db.py).

export type PlcMode = "simulation" | "openplc";

export interface PlcState {
  mode: PlcMode;
  mode_label: string;
  connected: boolean;
  inputs: { RFID_AUTHORIZED: boolean; EMERGENCY_ACTIVE: boolean; PASSAGE_SENSOR: boolean };
  outputs: { GATE_UNLOCK: boolean };
}

export type DenyReason = "unknown_card" | "card_not_authorized" | "plc_kept_locked";

export interface AccessResult {
  card_id: string;
  granted: boolean;
  reason: DenyReason | null;
}

export type PlcEvent =
  | { id: number; ts: number; kind: "access"; data: AccessResult }
  | { id: number; ts: number; kind: "gate"; data: { unlocked: boolean } }
  | { id: number; ts: number; kind: "emergency"; data: { active: boolean } }
  | { id: number; ts: number; kind: "passage"; data: Record<string, never> };

export interface Card {
  card_id: string;
  holder: string;
  authorized: boolean;
}

export type ServerMessage =
  | { type: "snapshot"; state: PlcState; events: PlcEvent[] }
  | { type: "event"; state: PlcState; event: PlcEvent };
