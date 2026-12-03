// Espelha as respostas de backend/app (main.py, station.py, db.py, openplc.py).

export type PlcMode = "simulation" | "openplc";

export interface PlcState {
  mode: PlcMode;
  mode_label: string;
  connected: boolean;
  simulated: boolean;
  // Vazios no modo OpenPLC: o Runtime não expõe leitura de variáveis via REST.
  inputs: Partial<{ RFID_AUTHORIZED: boolean; EMERGENCY_ACTIVE: boolean; PASSAGE_SENSOR: boolean }>;
  outputs: Partial<{ GATE_UNLOCK: boolean }>;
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

export interface RuntimeStatus {
  mode: PlcMode;
  applicable: boolean;
  message?: string;
  url?: string;
  reachable?: boolean;
  authenticated?: boolean;
  error?: string | null;
  plc_status?: string | null;
  switch_position?: string | null;
}

export interface AppConfig {
  version: string;
  mode: PlcMode;
  simulated: boolean;
  openplc?: {
    url: string;
    username_configured: boolean;
    password_configured: boolean;
    tls_verified: boolean;
    ca_file_configured: boolean;
    timeout_s: number;
  };
}

export interface CompilationStatus {
  status: "IDLE" | "UNZIPPING" | "COMPILING" | "SUCCESS" | "FAILED";
  logs: string[];
  exit_code: number | null;
}
