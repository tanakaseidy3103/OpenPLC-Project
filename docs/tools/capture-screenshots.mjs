// Captura as telas reais do AI PLC Studio (não são imagens geradas).
//
// Pré-requisitos (não fazem parte das dependências do projeto):
//   1) backend rodando (ex.: porta 8000) e dashboard (ex.: porta 5173)
//   2) Playwright instalado fora do repositório:  npm i playwright   (e navegador: npx playwright install chromium)
//      ou aponte para um Chrome/Edge instalado com BROWSER_PATH.
//
// Uso:
//   BASE_URL=http://localhost:5173 API_URL=http://127.0.0.1:8000 \
//   BROWSER_PATH="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" \
//   node docs/tools/capture-screenshots.mjs
//
// O script usa apenas o modo simulação (cartões e sensores simulados). Não recebe credenciais.
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:5173";
const API_URL = process.env.API_URL ?? "http://127.0.0.1:8000";
const BROWSER_PATH = process.env.BROWSER_PATH;
const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, "..", "images");
mkdirSync(OUT, { recursive: true });

const consoleErrors = [];
const results = {};

async function api(method, path, body) {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return res.status;
}

// Seção (<section>) que contém um título de painel.
const panel = (page, title) => page.locator("section", { has: page.locator("h2", { hasText: title }) }).first();

async function shot(locatorOrPage, file, name) {
  await locatorOrPage.screenshot({ path: join(OUT, file), animations: "disabled" });
  results[name] = file;
  console.log("saved", file);
}

const browser = await chromium.launch({ headless: true, ...(BROWSER_PATH ? { executablePath: BROWSER_PATH } : {}) });

try {
  await api("POST", "/api/emergency", { active: false }); // estado inicial conhecido
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  desktop.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
  desktop.on("pageerror", (e) => consoleErrors.push(String(e)));

  await desktop.goto(BASE_URL, { waitUntil: "networkidle" });
  await desktop.locator('[data-testid="mode-badge"]').waitFor();
  await desktop.waitForTimeout(500);

  await shot(desktop, "01-dashboard.png", "01-dashboard");
  await shot(panel(desktop, "PLC接続状態"), "02-plc-status.png", "02-plc-status");
  await shot(panel(desktop, "シミュレーション操作"), "03-simulation.png", "03-simulation");

  // cartão autorizado
  await desktop.getByRole("button", { name: /カードをかざす/ }).click();
  await desktop.locator('[data-testid="last-access"]').waitFor();
  await shot(panel(desktop, "シミュレーション操作"), "04-rfid-authorized.png", "04-rfid-authorized");
  await shot(panel(desktop, "改札"), "05-gate-unlocked.png", "05-gate-unlocked");

  // passagem trava a catraca (dentro dos 5 s da liberação)
  await desktop.getByRole("button", { name: /通過を模擬/ }).click();
  await desktop.waitForTimeout(400);
  await shot(panel(desktop, "改札"), "06-passage-detected.png", "06-passage-detected");

  // bloqueio operacional
  await desktop.getByRole("button", { name: /非常停止を有効化/ }).click();
  await desktop.waitForTimeout(400);
  await shot(panel(desktop, "改札"), "07-emergency-active.png", "07-emergency-active");
  await desktop.getByRole("button", { name: /非常停止を解除/ }).click();
  await desktop.waitForTimeout(300);

  await shot(panel(desktop, "イベント履歴"), "08-event-history.png", "08-event-history");

  // documentação da API (servida pelo próprio backend)
  const docs = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await docs.goto(`${API_URL}/docs`, { waitUntil: "networkidle" });
  await docs.waitForTimeout(500);
  await shot(docs, "09-api-docs.png", "09-api-docs");

  // layout responsivo (celular)
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  mobile.on("console", (m) => m.type() === "error" && consoleErrors.push(`[mobile] ${m.text()}`));
  mobile.on("pageerror", (e) => consoleErrors.push(`[mobile] ${String(e)}`));
  await mobile.goto(BASE_URL, { waitUntil: "networkidle" });
  await mobile.locator('[data-testid="mode-badge"]').waitFor();
  await mobile.waitForTimeout(500);
  await shot(mobile, "10-mobile-dashboard.png", "10-mobile-dashboard");
} finally {
  await browser.close();
  await api("POST", "/api/emergency", { active: false });
  writeFileSync(join(OUT, "capture-log.json"), JSON.stringify({ captured: results, consoleErrors }, null, 2));
  console.log("console errors:", consoleErrors.length);
  for (const e of consoleErrors) console.log("  -", e);
}
