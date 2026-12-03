// Validação de UI com respostas SIMULADAS (page.route / routeWebSocket). Não usa backend real.
// Cada cenário descreve o que o frontend recebe; o resultado é a interface observada.
//
// Pré-requisitos (fora das dependências do projeto): npm i playwright ; navegador Chromium/Edge.
// Uso: VITE_URL=http://localhost:5175 BROWSER_PATH="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" \
//      node ui-mocked.mjs
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";

const BASE = process.env.VITE_URL ?? "http://localhost:5175";
const BROWSER_PATH = process.env.BROWSER_PATH;
const OUT = process.env.OUT_FILE;

const simSnapshot = {
  type: "snapshot",
  state: {
    mode: "simulation", mode_label: "Simulação independente — motor Python (não é o OpenPLC)",
    connected: true, simulated: true,
    inputs: { RFID_AUTHORIZED: false, EMERGENCY_ACTIVE: false, PASSAGE_SENSOR: false },
    outputs: { GATE_UNLOCK: false },
  },
  events: [],
};
const openplcSnapshot = {
  type: "snapshot",
  state: { mode: "openplc", mode_label: "OpenPLC Runtime v4 — conexão REST (HTTPS)", connected: true, simulated: false, inputs: {}, outputs: {} },
  events: [],
};
const config = {
  version: "0.3.0", mode: "openplc", simulated: false,
  openplc: { url: "https://127.0.0.1:8443", username_configured: true, password_configured: true,
    tls_verified: true, ca_file_configured: true, timeout_s: 5 },
};
const cards = [{ card_id: "CARD-0001", holder: "Visitante autorizado", authorized: true }];

const runtimeReady = { mode: "openplc", applicable: true, url: "https://127.0.0.1:8443", reachable: true,
  authenticated: true, error: null, plc_status: "EMPTY", switch_position: "run" };

const scenarios = [
  { id: "S1-sim-ja", snapshot: simSnapshot, runtime: { mode: "simulation", applicable: false }, expect: { badge: "シミュレーションモード" } },
  { id: "S2-sim-en", lang: "en", snapshot: simSnapshot, runtime: { mode: "simulation", applicable: false }, expect: { badge: "SIMULATION MODE" } },
  { id: "S3-sim-pt", lang: "pt", snapshot: simSnapshot, runtime: { mode: "simulation", applicable: false }, expect: { badge: "MODO SIMULAÇÃO" } },
  { id: "S4-openplc-ready", snapshot: openplcSnapshot, config, runtime: runtimeReady,
    expect: { badge: "OpenPLCモード", startEnabled: true, simDisabled: true, simOnlyNote: true } },
  { id: "S5-openplc-auth-failure", snapshot: openplcSnapshot, config,
    runtime: { ...runtimeReady, authenticated: false, error: "Runtime recusou o usuário/senha configurados", plc_status: null },
    expect: { startEnabled: false, text: "Runtime recusou o usuário/senha configurados" } },
  { id: "S6-openplc-unreachable", snapshot: openplcSnapshot, config,
    runtime: { ...runtimeReady, reachable: false, authenticated: false, error: "OpenPLC Runtime indisponível em https://127.0.0.1:8443 (conexão recusada ou inválida)", plc_status: null },
    expect: { startEnabled: false, text: "indisponível" } },
  { id: "S7-runtime-endpoint-503", snapshot: openplcSnapshot, config, runtimeStatus: 503,
    runtimeBody: { detail: "erro interno" }, expect: { text: "接続を確認中" } },
  { id: "S8-backend-down", noBackend: true, expect: { text: "再接続中" } },
  { id: "S9-start-rejected", snapshot: openplcSnapshot, config, runtime: runtimeReady, startStatus: 409,
    startBody: { detail: "Runtime recusou o start: START:ERROR_SWITCH_STOP" }, action: "start",
    expect: { text: "Runtime recusou o start" } },
  { id: "S10-upload-rejected", snapshot: openplcSnapshot, config, runtime: runtimeReady, uploadStatus: 415,
    uploadBody: { detail: "envie um arquivo .zip" }, action: "upload", expect: { text: "envie um arquivo .zip" } },
  { id: "S11-openplc-mobile", viewport: { width: 390, height: 844 }, snapshot: openplcSnapshot, config, runtime: runtimeReady,
    expect: { noHorizontalOverflow: true } },
];

const results = [];
const browser = await chromium.launch({ headless: true, ...(BROWSER_PATH ? { executablePath: BROWSER_PATH } : {}) });

for (const sc of scenarios) {
  const ctx = await browser.newContext({ viewport: sc.viewport ?? { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const consoleErrors = [];
  const failedRequests = [];
  page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
  page.on("pageerror", (e) => consoleErrors.push(`pageerror: ${e}`));
  page.on("requestfailed", (r) => failedRequests.push(`${r.url()} ${r.failure()?.errorText}`));
  const checks = {};
  const notes = [];

  if (sc.lang) await ctx.addInitScript((l) => localStorage.setItem("aiplc.lang", l), sc.lang);

  if (!sc.noBackend) {
    await page.routeWebSocket(/\/ws$/, (ws) => ws.send(JSON.stringify(sc.snapshot)));
    await page.route(/\/api\/config$/, (r) => r.fulfill({ json: sc.config ?? { version: "0.3.0", mode: "simulation", simulated: true } }));
    await page.route(/\/api\/cards$/, (r) => r.fulfill({ json: cards }));
    await page.route(/\/api\/runtime$/, (r) => sc.runtimeStatus
      ? r.fulfill({ status: sc.runtimeStatus, json: sc.runtimeBody })
      : r.fulfill({ json: sc.runtime }));
    await page.route(/\/api\/runtime\/start$/, (r) => sc.startStatus
      ? r.fulfill({ status: sc.startStatus, json: sc.startBody })
      : r.fulfill({ json: { result: "START:OK", plc_status: "EMPTY" } }));
    await page.route(/\/api\/runtime\/upload$/, (r) => sc.uploadStatus
      ? r.fulfill({ status: sc.uploadStatus, json: sc.uploadBody })
      : r.fulfill({ json: { CompilationStatus: "COMPILING" } }));
  } else {
    // backend indisponível: REST e WebSocket recusados
    await page.route(/\/api\//, (r) => r.abort("connectionrefused"));
  }

  try {
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.waitForTimeout(800);
    if (sc.expect.badge) checks.badge = await page.locator('[data-testid="mode-badge"]').innerText().then((t) => t.includes(sc.expect.badge)).catch(() => false);
    if (sc.id === "S8-backend-down") await page.waitForTimeout(1500);
    if (sc.action === "start") {
      await page.getByRole("button", { name: /PLCを開始|Iniciar PLC|Start PLC/ }).click();
      await page.waitForTimeout(500);
    }
    if (sc.action === "upload") {
      await page.locator('input[type="file"]').setInputFiles({ name: "p.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
      await page.getByRole("button", { name: /送信|Enviar|Upload/ }).click();
      await page.waitForTimeout(500);
    }
    const body = await page.locator("body").innerText();
    if (sc.expect.text) checks.text = body.includes(sc.expect.text);
    if (sc.expect.startEnabled !== undefined) {
      const start = page.getByRole("button", { name: /PLCを開始|Iniciar PLC|Start PLC/ });
      checks.startEnabled = (await start.count()) > 0 ? await start.isEnabled() : false;
      checks.startEnabledMatches = checks.startEnabled === sc.expect.startEnabled;
    }
    if (sc.expect.simDisabled) {
      const swipe = page.getByRole("button", { name: /カードをかざす/ });
      checks.simDisabled = await swipe.isDisabled();
    }
    if (sc.expect.simOnlyNote) checks.simOnlyNote = body.includes("シミュレーションモードでのみ");
    if (sc.expect.noHorizontalOverflow) {
      checks.noHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    }
    checks.secretVisible = /TestOnly|password_configured|OPENPLC_PASSWORD|Bearer/.test(body);
    if (sc.id === "S7-runtime-endpoint-503") notes.push(`runtime panel text: ${body.match(/PLC接続状態[\s\S]{0,120}/)?.[0]?.replace(/\n/g, " | ")}`);
    if (sc.id === "S9-start-rejected") notes.push("start clicked");
  } catch (e) {
    notes.push(`exception: ${String(e).slice(0, 200)}`);
  }

  const pass = Object.entries(checks).every(([k, v]) => (k === "secretVisible" ? v === false : k === "startEnabled" ? true : v === true || v === undefined));
  results.push({ id: sc.id, pass: pass && !notes.some((n) => n.startsWith("exception")), checks, consoleErrors, failedRequests, notes });
  console.log(`${pass ? "PASS" : "CHECK"} ${sc.id} ${JSON.stringify(checks)} consoleErrors=${consoleErrors.length}`);
  await ctx.close();
}

await browser.close();
if (OUT) writeFileSync(OUT, JSON.stringify(results, null, 2));
