// Servidor HTTP simulado que reproduz o comportamento DOCUMENTADO do OpenPLC Runtime v4.
//
// ATENÇÃO: isto é um MOCK. Não é o OpenPLC Runtime, não compila nem executa ST.
// Os formatos de resposta seguem docs/API.md do repositório autonomy-logic/openplc-runtime
// e foram comparados com as respostas observadas no Runtime real v4.4.0 (ver docs/TEST_REPORT.md).
// Sem dependências externas (apenas node:http).
import http from "node:http";

export const DEFAULTS = {
  validUser: "mock-engineer",
  validPassword: "mock-password",
  tokenTtlMs: 15 * 60 * 1000, // documentado: 15 min
  delayMs: 0, // atraso artificial (para simular timeout)
  serverError: null, // null | 403 | 500 | 503
  loginMode: "ok", // ok | bad | rate-limited
  invalidResponse: null, // null | non-json | array | missing-field
  startReply: "START:OK",
  stopReply: "STOP:ERROR", // observado no Runtime real sem programa
  compileOutcome: "success", // success | failure
  compileDurationMs: 0, // tempo em COMPILING
};

export function createRuntimeMock(options = {}) {
  const cfg = { ...DEFAULTS, ...options };
  const tokens = new Map(); // token -> expiresAt
  let counter = 0;
  const state = {
    plcStatus: "EMPTY",
    switchPosition: "run",
    compile: { status: "IDLE", logs: [], exit_code: null, doneAt: 0 },
    logs: [{ id: 1, level: "INFO", message: "mock runtime started", timestamp: new Date().toISOString() }],
    requests: [],
  };

  const send = (res, status, body, headers = {}) => {
    if (body === undefined) {
      res.writeHead(status, headers);
      return res.end();
    }
    const text = typeof body === "string" ? body : JSON.stringify(body);
    res.writeHead(status, { "Content-Type": "application/json", "X-OpenPLC-Runtime-Version": "mock", ...headers });
    res.end(text);
  };

  const shape = (res, status, body) => {
    if (cfg.invalidResponse === "non-json") return send(res, status, "<html>not json</html>", { "Content-Type": "text/html" });
    if (cfg.invalidResponse === "array") return send(res, status, [body]);
    if (cfg.invalidResponse === "missing-field") return send(res, status, {});
    return send(res, status, body);
  };

  const authOk = (req) => {
    const h = req.headers.authorization ?? "";
    if (!h.startsWith("Bearer ")) return false;
    const exp = tokens.get(h.slice(7));
    return exp !== undefined && exp > Date.now();
  };

  const handler = async (req, res) => {
    const url = new URL(req.url, "http://mock");
    const path = url.pathname.replace(/^\/api/, "");
    state.requests.push({ method: req.method, path, auth: Boolean(req.headers.authorization) });
    let raw = "";
    for await (const chunk of req) raw += chunk;
    if (cfg.delayMs > 0) await new Promise((r) => setTimeout(r, cfg.delayMs));

    if (path === "/version") return send(res, 200, { version: "v4.4.0" });
    if (path === "/capabilities") return send(res, 200, { hmi: true, minEditorVersion: "4.3.5", projectSnapshot: true, runtimeVersion: "v4.4.0" });

    if (path === "/login" && req.method === "POST") {
      if (cfg.loginMode === "rate-limited") return send(res, 429, "Too many attempts", { "Retry-After": "30" });
      let body = {};
      try { body = JSON.parse(raw || "{}"); } catch { /* corpo inválido */ }
      if (cfg.loginMode === "bad" || body.username !== cfg.validUser || body.password !== cfg.validPassword) {
        return send(res, 401, "Wrong username or password");
      }
      const token = `mock.jwt.${++counter}`;
      tokens.set(token, Date.now() + cfg.tokenTtlMs);
      return shape(res, 200, { access_token: token });
    }

    if (cfg.serverError) {
      const code = Number(cfg.serverError);
      return send(res, code, code === 403 ? { msg: "forbidden" } : { msg: "internal error" });
    }

    if (!req.headers.authorization) return send(res, 401, { msg: "Missing Authorization Header" });
    if (!authOk(req)) return send(res, 401, { msg: "Token has expired or is invalid" });

    if (path === "/status") return shape(res, 200, { status: `STATUS:${state.plcStatus}`, switchPosition: state.switchPosition });
    if (path === "/ping") return shape(res, 200, { status: "PING:OK" });

    if (path === "/start-plc") {
      if (cfg.startReply === "START:OK") state.plcStatus = state.plcStatus === "EMPTY" ? "EMPTY" : "RUNNING";
      return shape(res, 200, { status: cfg.startReply });
    }
    if (path === "/stop-plc") {
      if (!cfg.stopReply.includes("ERROR")) state.plcStatus = "STOPPED";
      return shape(res, 200, { status: cfg.stopReply });
    }

    if (path === "/upload-file" && req.method === "POST") {
      if (!raw.includes("PK")) {
        return shape(res, 200, { UploadFileFail: "Invalid or missing ZIP file", CompilationStatus: "FAILED" });
      }
      state.compile = { status: "COMPILING", logs: ["[INFO] Starting compilation"], exit_code: null,
        doneAt: Date.now() + cfg.compileDurationMs };
      return shape(res, 200, { UploadFileFail: "", CompilationStatus: "COMPILING", ProjectSnapshotWarning: "" });
    }

    if (path === "/compilation-status") {
      if (state.compile.status === "COMPILING" && Date.now() >= state.compile.doneAt) {
        const ok = cfg.compileOutcome === "success";
        state.compile = ok
          ? { status: "SUCCESS", logs: [...state.compile.logs, "[INFO] Build finished"], exit_code: 0, doneAt: 0 }
          : { status: "FAILED", logs: [...state.compile.logs, "[ERROR] Missing required source files: core/generated/generated.hpp"], exit_code: 1, doneAt: 0 };
      }
      return shape(res, 200, { status: state.compile.status, logs: state.compile.logs, exit_code: state.compile.exit_code });
    }

    if (path === "/runtime-logs") return shape(res, 200, { "runtime-logs": state.logs });
    if (path === "/whoami") return shape(res, 200, { id: 1, role: "engineer", username: cfg.validUser });

    return send(res, 404, { msg: "not found" });
  };

  const server = http.createServer((req, res) => {
    handler(req, res).catch((err) => send(res, 500, { msg: String(err) }));
  });

  return {
    state,
    /** Atualiza a configuração do cenário em tempo de execução. */
    set(patch) { Object.assign(cfg, patch); },
    /** Invalida todos os tokens emitidos (simula expiração). */
    expireTokens() { tokens.clear(); },
    listen() {
      return new Promise((resolve) => {
        server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${server.address().port}`));
      });
    },
    close() {
      return new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      });
    },
  };
}
