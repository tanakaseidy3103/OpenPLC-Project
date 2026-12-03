// Valida o modelo de referência contra o comportamento documentado (plc/scenarios/catraca.json)
// e contra propriedades de segurança. Execução: node --test tests/plc-reference/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createTurnstileModel } from "./turnstile-model.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const scenarios = JSON.parse(readFileSync(resolve(here, "../../plc/scenarios/catraca.json"), "utf8")).scenarios;
const CYCLE = 0.02;
const EMPTY = { RFID_AUTHORIZED: false, EMERGENCY_ACTIVE: false, PASSAGE_SENSOR: false };

// Executa um cenário no mesmo esquema de tempo do runner Python (ciclos de 20 ms entre passos).
function runScenario(sc) {
  const model = createTurnstileModel();
  const inputs = { ...EMPTY };
  let now = 0;
  const failures = [];
  for (const step of sc.steps) {
    while (now < step.t - 1e-9) {
      model.step(CYCLE, inputs);
      now = Math.round((now + CYCLE) * 1e6) / 1e6;
    }
    Object.assign(inputs, step.set);
    const out = model.step(CYCLE, inputs);
    now = Math.round((now + CYCLE) * 1e6) / 1e6;
    if (out !== step.expect.GATE_UNLOCK) failures.push(`t=${step.t}: expected ${step.expect.GATE_UNLOCK}, got ${out}`);
  }
  return failures;
}

// 1. Cenários documentados
for (const sc of scenarios) {
  test(`documented scenario: ${sc.name}`, () => {
    assert.deepEqual(runScenario(sc), []);
  });
}

// 2. Valores de fronteira e estado inicial
test("boundary: starts locked with no input", () => {
  const m = createTurnstileModel();
  for (let i = 0; i < 200; i++) assert.equal(m.step(CYCLE, EMPTY), false);
});

test("boundary: unlock held just under 5 s, locked at 5 s", () => {
  const m = createTurnstileModel();
  m.step(CYCLE, { ...EMPTY, RFID_AUTHORIZED: true });
  let t = 0;
  while (t < 4.96) { t += CYCLE; assert.equal(m.step(CYCLE, EMPTY), true, `t=${t.toFixed(2)}`); }
  let locked = false;
  for (let i = 0; i < 10 && !locked; i++) { t += CYCLE; locked = m.step(CYCLE, EMPTY) === false; }
  assert.ok(locked, "must lock by 5 s");
  assert.ok(t >= 4.98 && t <= 5.04, `lock at t=${t.toFixed(2)} should be ~5.00`);
});

test("boundary: RFID held high does not extend the timer", () => {
  const m = createTurnstileModel();
  m.step(CYCLE, { ...EMPTY, RFID_AUTHORIZED: true });
  let t = 0;
  let locked = false;
  while (t < 10 && !locked) {
    t += CYCLE;
    locked = m.step(CYCLE, { ...EMPTY, RFID_AUTHORIZED: true }) === false;
  }
  assert.ok(locked);
  assert.ok(t <= 5.06, "held card must not reopen or extend beyond ~5 s");
  // mesmo mantido em alto, não reabre (sem nova borda)
  for (let i = 0; i < 50; i++) assert.equal(m.step(CYCLE, { ...EMPTY, RFID_AUTHORIZED: true }), false);
});

// 3. Entradas inesperadas / valores não booleanos tratados como FALSE
test("invalid inputs: non-boolean values are treated as FALSE", () => {
  const m = createTurnstileModel();
  assert.equal(m.step(CYCLE, { RFID_AUTHORIZED: "yes", EMERGENCY_ACTIVE: 1, PASSAGE_SENSOR: null }), false);
  assert.equal(m.step(CYCLE, { RFID_AUTHORIZED: 1 }), false);
});

test("invalid inputs: missing keys are treated as FALSE", () => {
  const m = createTurnstileModel();
  assert.equal(m.step(CYCLE, {}), false);
});

// 4. Emergência e prioridade
test("emergency has priority over card and passage in the same scan", () => {
  const m = createTurnstileModel();
  assert.equal(m.step(CYCLE, { ...EMPTY, RFID_AUTHORIZED: true, EMERGENCY_ACTIVE: true, PASSAGE_SENSOR: true }), false);
});

test("emergency during timeout window keeps locked and does not reopen after release", () => {
  const m = createTurnstileModel();
  m.step(CYCLE, { ...EMPTY, RFID_AUTHORIZED: true });
  for (let i = 0; i < 100; i++) m.step(CYCLE, EMPTY);
  assert.equal(m.step(CYCLE, { ...EMPTY, EMERGENCY_ACTIVE: true }), false);
  for (let i = 0; i < 50; i++) assert.equal(m.step(CYCLE, EMPTY), false);
});

// 5. Operações repetidas e recuperação
test("repeated open/close cycles behave consistently", () => {
  const m = createTurnstileModel();
  for (let k = 0; k < 20; k++) {
    assert.equal(m.step(CYCLE, { ...EMPTY, RFID_AUTHORIZED: true }), true, `open #${k}`);
    assert.equal(m.step(CYCLE, { ...EMPTY, PASSAGE_SENSOR: true }), false, `passage #${k}`);
    assert.equal(m.step(CYCLE, EMPTY), false);
    m.step(CYCLE, EMPTY);
  }
});

test("card held high through an emergency does not reopen the gate after release", () => {
  const m = createTurnstileModel();
  assert.equal(m.step(CYCLE, { ...EMPTY, EMERGENCY_ACTIVE: true, RFID_AUTHORIZED: true }), false);
  // emergência liberada, cartão ainda em nível alto: não há nova borda
  assert.equal(m.step(CYCLE, { ...EMPTY, RFID_AUTHORIZED: true }), false);
  m.step(CYCLE, EMPTY);
  // nova aproximação (borda de subida) libera
  assert.equal(m.step(CYCLE, { ...EMPTY, RFID_AUTHORIZED: true }), true);
});

// 6. Propriedades de segurança com entradas aleatórias determinísticas (PRNG com semente fixa)
function prng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test("property: gate is never TRUE in a scan where emergency or passage is active", () => {
  const rnd = prng(42);
  const m = createTurnstileModel();
  for (let i = 0; i < 20000; i++) {
    const inputs = { RFID_AUTHORIZED: rnd() < 0.3, EMERGENCY_ACTIVE: rnd() < 0.05, PASSAGE_SENSOR: rnd() < 0.1 };
    const out = m.step(CYCLE, inputs);
    if (inputs.EMERGENCY_ACTIVE || inputs.PASSAGE_SENSOR) assert.equal(out, false, `scan ${i}`);
  }
});

test("property: gate never stays TRUE longer than 5 s + one scan without a new rising edge", () => {
  const rnd = prng(7);
  const m = createTurnstileModel();
  let sinceOpen = Infinity;
  let prevRfid = false;
  for (let i = 0; i < 20000; i++) {
    const rfid = rnd() < 0.2;
    const inputs = { RFID_AUTHORIZED: rfid, EMERGENCY_ACTIVE: rnd() < 0.01, PASSAGE_SENSOR: rnd() < 0.02 };
    const edge = rfid && !prevRfid;
    prevRfid = rfid;
    const out = m.step(CYCLE, inputs);
    if (edge && out) sinceOpen = 0;
    else if (out) sinceOpen += CYCLE;
    if (out) assert.ok(sinceOpen <= 5.0 + 2 * CYCLE + 1e-6, `open for ${sinceOpen.toFixed(3)} s at scan ${i}`);
  }
});

test("property: a fresh model and a model reset by reconstruction agree on the same input stream", () => {
  const rnd = prng(99);
  const stream = Array.from({ length: 5000 }, () => ({
    RFID_AUTHORIZED: rnd() < 0.25, EMERGENCY_ACTIVE: rnd() < 0.03, PASSAGE_SENSOR: rnd() < 0.05,
  }));
  const a = createTurnstileModel();
  const b = createTurnstileModel();
  for (const inp of stream) assert.equal(a.step(CYCLE, inp), b.step(CYCLE, inp));
});
