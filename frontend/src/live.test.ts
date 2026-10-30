import { describe, expect, it } from "vitest";
import { describeEvent } from "./i18n";
import { applyMessage, initialLive, MAX_EVENTS, parseMessage } from "./live";
import type { PlcEvent, PlcState } from "./types";

const state = (open: boolean): PlcState => ({
  mode: "simulation",
  mode_label: "sim",
  connected: true,
  inputs: { RFID_AUTHORIZED: false, EMERGENCY_ACTIVE: false, PASSAGE_SENSOR: false },
  outputs: { GATE_UNLOCK: open },
});
const gate = (id: number): PlcEvent => ({ id, ts: 0, kind: "gate", data: { unlocked: true } });

describe("applyMessage", () => {
  it("snapshot replaces state and events", () => {
    const live = applyMessage(initialLive, { type: "snapshot", state: state(false), events: [gate(2), gate(1)] });
    expect(live.state?.outputs.GATE_UNLOCK).toBe(false);
    expect(live.events.map((e) => e.id)).toEqual([2, 1]);
  });

  it("event is prepended and updates state", () => {
    const live = applyMessage(
      { state: state(false), events: [gate(1)] },
      { type: "event", state: state(true), event: gate(2) },
    );
    expect(live.state?.outputs.GATE_UNLOCK).toBe(true);
    expect(live.events.map((e) => e.id)).toEqual([2, 1]);
  });

  it("ignores duplicate events", () => {
    const live = applyMessage({ state: state(false), events: [gate(1)] }, { type: "event", state: state(true), event: gate(1) });
    expect(live.events).toHaveLength(1);
  });

  it("caps event history", () => {
    let live = initialLive;
    for (let i = 1; i <= MAX_EVENTS + 5; i++) live = applyMessage(live, { type: "event", state: state(true), event: gate(i) });
    expect(live.events).toHaveLength(MAX_EVENTS);
    expect(live.events[0]?.id).toBe(MAX_EVENTS + 5);
  });
});

describe("parseMessage", () => {
  it("rejects malformed input", () => {
    expect(parseMessage("not json")).toBeNull();
    expect(parseMessage('{"type":"other","state":{}}')).toBeNull();
    expect(parseMessage("null")).toBeNull();
  });
  it("accepts snapshot", () => {
    expect(parseMessage(JSON.stringify({ type: "snapshot", state: state(false), events: [] }))?.type).toBe("snapshot");
  });
});

describe("describeEvent", () => {
  it("explains denial reason", () => {
    const text = describeEvent({ id: 1, ts: 0, kind: "access", data: { card_id: "X", granted: false, reason: "unknown_card" } });
    expect(text).toContain("cartão desconhecido");
  });
});
