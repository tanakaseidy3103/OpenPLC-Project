import type { PlcEvent, PlcState, ServerMessage } from "./types";

export const MAX_EVENTS = 200;

export interface LiveState {
  state: PlcState | null;
  events: PlcEvent[]; // mais recente primeiro
}

export const initialLive: LiveState = { state: null, events: [] };

export function applyMessage(live: LiveState, msg: ServerMessage): LiveState {
  if (msg.type === "snapshot") return { state: msg.state, events: msg.events.slice(0, MAX_EVENTS) };
  if (live.events.some((e) => e.id === msg.event.id)) return { ...live, state: msg.state };
  return { state: msg.state, events: [msg.event, ...live.events].slice(0, MAX_EVENTS) };
}

export function parseMessage(raw: string): ServerMessage | null {
  try {
    const msg: unknown = JSON.parse(raw);
    if (typeof msg === "object" && msg !== null && "type" in msg && "state" in msg) {
      const t = (msg as { type: unknown }).type;
      if (t === "snapshot" || t === "event") return msg as ServerMessage;
    }
  } catch {
    // mensagem malformada: ignorada
  }
  return null;
}
