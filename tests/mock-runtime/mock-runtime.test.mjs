// Valida o MOCK do OpenPLC Runtime (não o adaptador Python e não o Runtime real).
// Execução: node --test tests/mock-runtime/
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createRuntimeMock } from "./server.mjs";

let mock;
let base;

before(async () => {
  mock = createRuntimeMock();
  base = await mock.listen();
});
after(async () => {
  await mock.close();
});
beforeEach(() => {
  mock.set({
    loginMode: "ok", delayMs: 0, serverError: null, invalidResponse: null,
    startReply: "START:OK", stopReply: "STOP:ERROR", compileOutcome: "success", compileDurationMs: 0,
    tokenTtlMs: 15 * 60 * 1000,
  });
  mock.expireTokens();
  mock.state.plcStatus = "EMPTY";
  mock.state.compile = { status: "IDLE", logs: [], exit_code: null, doneAt: 0 };
  mock.state.requests.length = 0;
});

const login = async (username = "mock-engineer", password = "mock-password") =>
  fetch(`${base}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });

async function token() {
  const r = await login();
  assert.equal(r.status, 200);
  return (await r.json()).access_token;
}
const auth = (t) => ({ Authorization: `Bearer ${t}` });

// 1. Autenticação bem-sucedida
test("01 successful authentication returns access_token", async () => {
  const r = await login();
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.match(body.access_token, /^mock\.jwt\./);
});

// 2. Autenticação com falha
test("02 failed authentication returns 401 with text body", async () => {
  const r = await login("mock-engineer", "wrong");
  assert.equal(r.status, 401);
  assert.equal(await r.text(), "Wrong username or password");
});

// 3. Expiração do JWT
test("03 expired token is rejected with 401", async () => {
  const t = await token();
  mock.expireTokens();
  const r = await fetch(`${base}/api/status`, { headers: auth(t) });
  assert.equal(r.status, 401);
});

test("03b token with short TTL expires by time", async () => {
  mock.set({ tokenTtlMs: 50 });
  const t = await token();
  await new Promise((r) => setTimeout(r, 80));
  assert.equal((await fetch(`${base}/api/ping`, { headers: auth(t) })).status, 401);
  mock.set({ tokenTtlMs: 15 * 60 * 1000 });
});

// 4. Status
test("04 status returns STATUS:<X> prefix as observed on real Runtime", async () => {
  const t = await token();
  const r = await fetch(`${base}/api/status`, { headers: auth(t) });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { status: "STATUS:EMPTY", switchPosition: "run" });
});

// 5. Ping
test("05 ping returns PING:OK", async () => {
  const t = await token();
  const body = await (await fetch(`${base}/api/ping`, { headers: auth(t) })).json();
  assert.deepEqual(body, { status: "PING:OK" });
});

// 6. Start
test("06 start-plc returns START:OK", async () => {
  const t = await token();
  const body = await (await fetch(`${base}/api/start-plc`, { headers: auth(t) })).json();
  assert.equal(body.status, "START:OK");
});

test("06b start rejection is reported as START:ERROR_*", async () => {
  mock.set({ startReply: "START:ERROR_SWITCH_STOP" });
  const t = await token();
  const body = await (await fetch(`${base}/api/start-plc`, { headers: auth(t) })).json();
  assert.equal(body.status, "START:ERROR_SWITCH_STOP");
});

// 7. Stop
test("07 stop-plc without program returns STOP:ERROR (observed)", async () => {
  const t = await token();
  const body = await (await fetch(`${base}/api/stop-plc`, { headers: auth(t) })).json();
  assert.equal(body.status, "STOP:ERROR");
});

// 8. Upload
test("08 upload accepts a ZIP and reports COMPILING", async () => {
  const t = await token();
  const form = new FormData();
  form.append("file", new Blob([Buffer.from("PK\u0003\u0004mock")], { type: "application/zip" }), "p.zip");
  const r = await fetch(`${base}/api/upload-file`, { method: "POST", headers: auth(t), body: form });
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.UploadFileFail, "");
  assert.equal(body.CompilationStatus, "COMPILING");
});

test("08b upload of invalid file reports UploadFileFail", async () => {
  const t = await token();
  const form = new FormData();
  form.append("file", new Blob(["not a zip"], { type: "text/plain" }), "p.txt");
  const body = await (await fetch(`${base}/api/upload-file`, { method: "POST", headers: auth(t), body: form })).json();
  assert.equal(body.CompilationStatus, "FAILED");
  assert.match(body.UploadFileFail, /Invalid/);
});

// 9 / 10 / 11. Compilação em andamento, sucesso e falha
test("09 compilation in progress: status COMPILING with exit_code null", async () => {
  mock.set({ compileDurationMs: 60_000 });
  const t = await token();
  const form = new FormData();
  form.append("file", new Blob([Buffer.from("PK\u0003\u0004")]), "p.zip");
  await fetch(`${base}/api/upload-file`, { method: "POST", headers: auth(t), body: form });
  const body = await (await fetch(`${base}/api/compilation-status`, { headers: auth(t) })).json();
  assert.equal(body.status, "COMPILING");
  assert.equal(body.exit_code, null);
});

test("10 compilation success: SUCCESS with exit_code 0", async () => {
  const t = await token();
  mock.state.compile = { status: "COMPILING", logs: [], exit_code: null, doneAt: 0 };
  const body = await (await fetch(`${base}/api/compilation-status`, { headers: auth(t) })).json();
  assert.equal(body.status, "SUCCESS");
  assert.equal(body.exit_code, 0);
});

test("11 compilation failure: FAILED with exit_code 1 and log line", async () => {
  mock.set({ compileOutcome: "failure" });
  const t = await token();
  mock.state.compile = { status: "COMPILING", logs: [], exit_code: null, doneAt: 0 };
  const body = await (await fetch(`${base}/api/compilation-status`, { headers: auth(t) })).json();
  assert.equal(body.status, "FAILED");
  assert.equal(body.exit_code, 1);
  assert.ok(body.logs.some((l) => l.includes("generated.hpp")));
});

// 12. Logs
test("12 runtime-logs returns entries with id, level, message, timestamp", async () => {
  const t = await token();
  const body = await (await fetch(`${base}/api/runtime-logs`, { headers: auth(t) })).json();
  const entry = body["runtime-logs"][0];
  assert.deepEqual(Object.keys(entry).sort(), ["id", "level", "message", "timestamp"]);
});

// 13. Timeout (atraso maior que o timeout do cliente)
test("13 artificial delay produces a slow response (client timeout test)", async () => {
  mock.set({ delayMs: 300 });
  const t = await token();
  const started = Date.now();
  await fetch(`${base}/api/ping`, { headers: auth(t) });
  assert.ok(Date.now() - started >= 300);
  mock.set({ delayMs: 0 });
});

// 14. Runtime indisponível (servidor fechado -> conexão recusada)
test("14 server unavailable: connection refused after close", async () => {
  const other = createRuntimeMock();
  const url = await other.listen();
  await other.close();
  await assert.rejects(fetch(`${url}/api/ping`), (err) => err instanceof TypeError);
});

// 15. Respostas inválidas
test("15a invalid response: non-JSON body", async () => {
  const t = await token(); // login antes: invalidResponse também afeta o login
  mock.set({ invalidResponse: "non-json" });
  const r = await fetch(`${base}/api/status`, { headers: auth(t) });
  assert.equal(r.status, 200);
  const text = await r.text();
  assert.match(text, /^<html/);
  assert.throws(() => JSON.parse(text), SyntaxError);
});

test("15b invalid response: JSON array instead of object", async () => {
  const t = await token();
  mock.set({ invalidResponse: "array" });
  const body = await (await fetch(`${base}/api/status`, { headers: auth(t) })).json();
  assert.ok(Array.isArray(body));
});

test("15c invalid response: missing status field", async () => {
  const t = await token();
  mock.set({ invalidResponse: "missing-field" });
  const body = await (await fetch(`${base}/api/start-plc`, { headers: auth(t) })).json();
  assert.equal(body.status, undefined);
});

// Casos extras de erro HTTP
test("extra: missing Authorization header is 401 JSON (observed on real Runtime)", async () => {
  const r = await fetch(`${base}/api/status`);
  assert.equal(r.status, 401);
  assert.deepEqual(await r.json(), { msg: "Missing Authorization Header" });
});

test("extra: rate-limited login returns 429 with Retry-After", async () => {
  mock.set({ loginMode: "rate-limited" });
  const r = await login();
  assert.equal(r.status, 429);
  assert.equal(r.headers.get("retry-after"), "30");
});

test("extra: forced 403 for authenticated engineer action", async () => {
  const t = await token();
  mock.set({ serverError: "403" });
  assert.equal((await fetch(`${base}/api/start-plc`, { headers: auth(t) })).status, 403);
});

test("extra: forced 500 is returned as 500", async () => {
  const t = await token();
  mock.set({ serverError: "500" });
  assert.equal((await fetch(`${base}/api/status`, { headers: auth(t) })).status, 500);
});
