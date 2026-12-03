# Full Validation Report — AI PLC Studio

- Date: 2026-12-03 (second validation pass, without OpenPLC Editor or Runtime installed)
- Scope: repository at `main` (`8e4cc0e`) plus the uncommitted working-tree changes made in the previous session.
- Restrictions honoured: no OpenPLC Editor or Runtime installed or started in this pass; no Windows security bypass; ST logic unchanged (`git diff` is empty for `plc/catraca/pous/programs/main.st`); `frontend/package-lock.json` unchanged; no application source code changed to make tests pass; no commits, no pushes; no processes killed (only the Vite servers started by this pass were stopped).

Status legend: **PASS** executed and passed · **FAIL** executed and failed (defect) · **BLOCKED** could not be executed (reason given) · **NOT IMPLEMENTED** feature absent.

---

## A. Executive summary

**Overall:** the Python simulation, the frontend and the Node-side mock are in good shape. The OpenPLC Runtime adapter was verified against the real Runtime in the previous session, but **this pass could not execute any Python code**: Windows Application Control blocks `backend\.venv\Scripts\python.exe` (`An Application Control policy has blocked this file`). All backend and adapter tests are therefore **BLOCKED** in this pass, and the Python results below come from earlier runs.

**Defects found in this pass (not fixed; no application code was changed):**

| # | Severity | Finding |
|---|---|---|
| D1 | Medium | `useLive` (frontend/src/useLive.ts:16–28): in development (React StrictMode runs effects twice), the closed first socket's `onclose` clears the live state and sets "offline" after the second socket has delivered its snapshot. The dashboard shows *再接続中* with a healthy backend. Production build is not affected (verified). |
| D2 | Medium | Runtime panel never shows an error: on a failed `/api/runtime` call it sets status to `null`, which renders "checking…" forever (App.tsx:212, 228). Confirmed in browser (scenario S7). |
| D3 | Medium | `/api/runtime` raises an unhandled `OpenPlcProtocolError` (HTTP 5xx from Runtime) → HTTP 502 instead of a structured "unreachable/unauthenticated" status (main.py:161–175 only catches auth and unavailable errors). |
| D4 | Medium | `/api/state` reports `connected: false` for `openplc` mode until someone calls `/api/runtime`; the connection status is therefore stale by design (station.py `state()` reads a flag set only by `runtime_status`). |
| D5 | Medium | `OPENPLC_URL` accepts `http://`, so the password and the JWT would travel in clear text. No scheme validation (openplc.py:34–52, 68). |
| D6 | Medium | Backend API has no authentication or authorisation: anyone who can reach the port can start/stop the PLC and upload projects. Default bind is 127.0.0.1 (uvicorn default), which limits exposure. |
| D7 | Medium | `/ws` accepts any origin (no Origin check). A web page visited in the same browser can read the live state and event history (cross-site WebSocket hijacking; read-only). |
| D8 | Medium | Python dependencies are not pinned in a requirements file. `httpx` (now used in production code) is only listed in the README install line. |

Full details, evidence and fixes are in sections E–H.

**Readiness:** suitable for local development and software demonstration; suitable for a mock-Runtime demonstration; **not** suitable for a real OpenPLC deployment without fixing D1–D8 and running the blocked Python suite. Real PLC use is out of scope of this project in any case (see §G).

---

## B. Test results

### B.1 Backend (Python) — all BLOCKED in this pass

| ID | Test | Expected | Actual | Status | Evidence / reason |
|---|---|---|---|---|---|
| B-01 | `pytest -m "not integration"` (36 tests: API, adapter with MockTransport, errors, config) | All pass | Not executed | BLOCKED | Python blocked by Application Control. Last run before the block: 36 passed (previous session). |
| B-02 | `pytest -m integration` against real Runtime v4.4.0 (6 tests) | Connection, auth, status, start, stop, compile-fail, bad password | Not executed | BLOCKED | Same cause. Last run before the block: 6 passed. Runtime container was not started in this pass (Runtime installation/running prohibited for this pass). |
| B-03 | `GET /api/health` | 200 `{status: ok}` | Verified in previous session on a live server (`/api/health` → `{"status":"ok",...}`) | PASS (prior run) | Not re-executed. |
| B-04 | `GET /api/config` does not return secrets | No password/username values | Source review: `main.py:113–117` returns booleans only | PASS (static review) | Unit test `test_config_never_exposes_secrets` exists but was not re-executed. |
| B-05 | `GET /api/runtime` in simulation | `applicable: false` | Verified previous session | PASS (prior run) | |
| B-06 | Start/stop/upload/compilation/logs endpoints | Correct codes and schemas | Not executed in this pass | BLOCKED | Covered by mock tests (C.2) and by the adapter tests listed in B-01 (blocked). |
| B-07 | Invalid config: unparseable `OPENPLC_TIMEOUT_S` | Clear startup error | Not executed | BLOCKED | Static review: `float(...)` raises `ValueError` at startup with a generic traceback (openplc.py:50). Expected to be a Low finding (F-L3). |
| B-08 | Invalid config: missing `OPENPLC_CA_FILE` path | Clear error | Not executed | BLOCKED | Static review: path is passed to `httpx.Client(verify=...)`, which fails at construction; no pre-check (openplc.py:64–70). |
| B-09 | Missing credentials | 502 with message, no secret | Covered by unit test `test_missing_credentials_fail_clearly` | BLOCKED (not re-run) | Static review: openplc.py:81–82. |
| B-10 | Invalid upload (non-ZIP content, type `text/plain`) | 415 | Route checks `content_type` only (main.py:193) | BLOCKED (not re-run) | Unit test `test_upload_route_rejects_non_zip_and_forwards_zip` exists. |
| B-11 | Oversized upload (>10 MB) | 413 | Route reads `MAX+1` bytes (main.py:195–196) | BLOCKED (not re-run) | |
| B-12 | JWT expiry → automatic re-login | One retry, success | Unit test exists; behaviour in openplc.py:108–110 | BLOCKED (not re-run) | |
| B-13 | JWT renewal via `POST /api/renew` | Renewal used | Not used by adapter | NOT IMPLEMENTED | Adapter re-logs in on 401 instead. Documented in README §16. |
| B-14 | TLS certificate validation | Verified against CA file; failure on wrong CA | Real Runtime verification passed in previous session (B-02 with `OPENPLC_CA_FILE`) | PASS (prior run, real Runtime) | Negative test (wrong CA rejected) not executed. |
| B-15 | HTTP 403 handling | `OpenPlcAuthError`, 502 | Unit test exists; mock scenario 403 verified (C.2) | BLOCKED (adapter part) | Mock side PASS. |
| B-16 | HTTP 5xx handling | `OpenPlcProtocolError`, 502 | Unit test exists | BLOCKED (adapter part) | Mock side PASS. See D3 for the `/api/runtime` inconsistency. |
| B-17 | Timeout handling | `PlcUnavailable`, 503 | Unit tests exist | BLOCKED (adapter part) | Mock side PASS (artificial delay 300 ms). |
| B-18 | Connection refused | `PlcUnavailable`, 503 | Unit test + real closed-port integration test (previous session) | PASS (prior run) | |

### B.2 Rules engine and PLC logic (Python) — BLOCKED in this pass

| ID | Test | Actual | Status |
|---|---|---|---|
| P-01 | `rules/` unittest (13 unit + 1 scenario test over 8 scenarios) | Not re-run in this pass | BLOCKED (last run: 14 OK, previous session) |
| P-02 | Independent reference model vs. documented scenarios and properties (`tests/plc-reference/`, 20 tests) | `node --test tests/plc-reference/` | PASS (20/20) — see D.3 |

### B.3 Node-side mock Runtime — executed in this pass

Command: `node --test --test-reporter=spec tests/mock-runtime/` → **24 pass, 0 fail**.
(These validate the **mock itself**, not the Python adapter. See section C.)

### B.4 Frontend — executed in this pass

| ID | Test | Command | Result |
|---|---|---|---|
| F-01 | TypeScript type check | `npx tsc -b` | PASS (exit 0) |
| F-02 | Unit and component tests | `npm test` | PASS: 4 files, **44 tests** |
| F-03 | Production build | `npm run build` | PASS (`built in ~1 s`, 164.8 kB JS) |
| F-04 | API contract (routes, methods, bodies, error mapping, uploads) | `src/api.test.ts` (16 tests) | PASS |
| F-05 | Dictionary parity ja/en/pt, no empty values, Japanese in ja, no CJK in en/pt, no secret-like text | `src/i18n.test.ts` | PASS |
| F-06 | Server-side render of `App` in ja/en/pt, language selector, disabled controls without backend, no secret text, no Portuguese leakage | `src/app.render.test.tsx` | PASS |
| F-07 | Browser (mocked REST and WebSocket), production build: 11 scenarios (C.3) | Playwright + Edge on `vite preview` | PASS (11/11) |
| F-08 | Browser (mocked), development server | same scenarios on `vite dev` | **FAIL** S1–S6 (D1) |
| F-09 | Lint | no linter configured | NOT IMPLEMENTED |

### B.5 Security static checks — executed in this pass

| Check | Command | Result |
|---|---|---|
| Secret-like literals in tracked files | `git grep -E "(password|secret|token)\s*[:=]\s*..."` | No matches |
| Tracked env files | `git ls-files` | Only `.env.example` |
| Password/Bearer text in frontend bundle sources | `grep` | Only test assertions and a boolean label |
| ST logic unchanged | `git diff -- plc/catraca/pous/programs/main.st` | Empty |
| Lockfile unchanged | `git diff -- frontend/package-lock.json` | Empty |

---

## C. Runtime mock results (simulated — NOT the real Runtime)

### C.1 What the mock is
`tests/mock-runtime/server.mjs` is a standalone HTTP server (`node:http`, no dependencies) that follows the documented OpenPLC Runtime v4 API (autonomy-logic/openplc-runtime `docs/API.md`). Its response shapes are aligned with what the **real v4.4.0 container returned** in the previous session (`STATUS:EMPTY`, `START:OK`, `STOP:ERROR`, `{"msg":"Missing Authorization Header"}`). It does **not** compile, execute or store ST, and it is plain HTTP (the TLS path is not exercised by it).

### C.2 Scenario results (24 tests, all PASS — mock validated)

| # | Scenario | Test | Result |
|---|---|---|---|
| 1 | Successful authentication | `01` | PASS |
| 2 | Failed authentication (401, text body) | `02` | PASS |
| 3 | JWT expiration (server-side revoke and TTL) | `03`, `03b` | PASS |
| 4 | Status (`STATUS:EMPTY`) | `04` | PASS |
| 5 | Ping (`PING:OK`) | `05` | PASS |
| 6 | Start (`START:OK`, and `START:ERROR_*`) | `06`, `06b` | PASS |
| 7 | Stop (`STOP:ERROR` without a program) | `07` | PASS |
| 8 | Upload (accepted; invalid file → `UploadFileFail`) | `08`, `08b` | PASS |
| 9 | Compilation in progress (`COMPILING`, `exit_code` null) | `09` | PASS |
| 10 | Compilation success (`SUCCESS`, exit 0) | `10` | PASS |
| 11 | Compilation failure (`FAILED`, exit 1, `generated.hpp` log line) | `11` | PASS |
| 12 | Runtime logs (`id, level, message, timestamp`) | `12` | PASS |
| 13 | Connection timeout (artificial delay) | `13` | PASS (mock side only) |
| 14 | Server unavailable (connection refused) | `14` | PASS (mock side only) |
| 15a | Invalid response: non-JSON | `15a` | PASS |
| 15b | Invalid response: JSON array | `15b` | PASS |
| 15c | Invalid response: missing field | `15c` | PASS |
| extra | Missing Authorization header → 401 JSON | — | PASS |
| extra | Rate-limited login → 429 + `Retry-After` | — | PASS |
| extra | Forced 403 | — | PASS |
| extra | Forced 500 | — | PASS |

**Important:** these PASS results prove that the **mock** behaves as described. They do not prove that the **adapter** handles these responses correctly; that requires running the blocked Python tests (B-01, B-06, B-12, B-15–B-17).

### C.3 Browser UI with mocked responses (production build)

| Scenario | Mocked input | Observed | Status |
|---|---|---|---|
| S1 sim, ja | simulation snapshot | badge `シミュレーションモード` | PASS |
| S2 sim, en | simulation, `localStorage=en` | badge `SIMULATION MODE` | PASS |
| S3 sim, pt | simulation, `localStorage=pt` | badge `MODO SIMULAÇÃO` | PASS |
| S4 OpenPLC ready | openplc snapshot + ready runtime | badge `OpenPLCモード`; Start enabled; simulation buttons disabled; "simulation-only" note | PASS |
| S5 auth failure | `authenticated: false` + error | error text shown; Start disabled | PASS |
| S6 unreachable | `reachable: false` + error | error text shown; Start disabled | PASS |
| S7 runtime endpoint 503 | `/api/runtime` → 503 | panel stays at "接続を確認中…" | **PASS as observed, but reveals D2** |
| S8 backend down | all `/api` aborted, WS refused | "再接続中…" shown | PASS |
| S9 start rejected (409) | click Start | `Runtime recusou o start…` shown | PASS |
| S10 upload rejected (415) | upload `.txt` | error text shown | PASS |
| S11 mobile 390 px | openplc ready | no horizontal overflow | PASS |

Console errors in production runs were **only** the expected network errors from scenarios S7–S10 (503, connection refused, 409, 415). No page errors (exceptions) occurred. Secret text (`password`, `Bearer`, `TestOnly`) was never visible.

Development server (same scenarios): S1–S6 showed "再接続中…" instead of the mocked state, because of D1. Evidence: a single-socket test reproduced the same snapshot correctly in production.

---

## D. PLC logic analysis

### D.1 What was verified independently (in previous session, Python — re-execution BLOCKED)
- Rules 1–8 (rising edge, unlock, passage lock, emergency lock, 5 s timeout, emergency priority, start locked, repeated RFID) are covered by 13 unit tests and 8 shared scenarios. Last run: 14 OK.

### D.2 Static comparison ST ↔ Python (this pass, code reading only)
- ST: `IF EMERGENCY_ACTIVE OR PASSAGE_SENSOR OR unlock_timeout.Q THEN … ELSIF card_edge.Q THEN …`; Python: `if emergency_active or passage_sensor or timeout … elif card_edge`. **Equivalent.**
- Timer: ST `TON(IN := GATE_UNLOCK, PT := T#5s)` is evaluated after the reset; Python uses the previous cycle's `_unlocked_since`. **Equivalent** for the one-cycle lag; to be confirmed on a real ST run (unverified).
- Edge: ST `R_TRIG` on `RFID_AUTHORIZED`; Python `_prev_card`. **Equivalent.**

### D.3 Independent reference model (Node, new in this pass)
`tests/plc-reference/turnstile-model.mjs` implements the ST semantics directly (R_TRIG memory, IF/ELSIF with reset priority, TON with IN and PT := T#5s). It does **not** import `rules/turnstile.py`, so the comparison is not circular. `turnstile-model.test.mjs` runs it against:
- the 8 documented scenarios in `plc/scenarios/catraca.json` (20 ms cycle, same time base as the Python runner);
- boundary cases (start locked, lock at 5.00 s, held RFID does not extend the timer, card held through an emergency);
- invalid inputs (non-boolean and missing values treated as FALSE);
- seeded random streams (20 000 scans) checking two safety properties: gate never TRUE while emergency or passage is active; gate never open longer than 5 s + 2 scans without a new rising edge.

Result: **20/20 PASS**. One defect was found in the model itself during this work: summing 0.02 s 250 times gives 4.9999…, so the 5 s comparison locked one scan late. Fixed with a 1e-9 s tolerance in the model (a TON counts cycles). This was a test-model defect, not an ST or application defect.

Limit: the model was written by the same author from the same specification, so it checks consistency with the documented behaviour, not with the compiled ST. Section D.4 still applies.

### D.4 Still unverified (requires OpenPLC Editor, Runtime or hardware)
- Compilation of `main.st` (OpenPLC Editor 4.3.3 / matiec).
- Execution of the ST scan cycle, TON timing, and R_TRIG on the real runtime.
- Behaviour of the ZIP that the Editor generates for the Runtime.
- Any physical I/O.

---

## E. Frontend results

- **Type checking**: PASS (`tsc -b`).
- **Tests**: 44 PASS (api contract 16, i18n 10, app render 11, live and describeEvent 7).
- **Build**: PASS.
- **Languages**: ja, en, pt all present with identical key sets; no CJK in en/pt; ja uses Japanese for every text. **Translation gaps found by reading:**
  - `App.tsx:301` hard-codes English labels `"CA file"`, `"system CA"`, `"OFF"` in the configuration panel.
  - Backend error messages (`status.error`, `detail`) are Portuguese and are shown verbatim in the Japanese UI (mixed language).
- **Runtime connection status**: works for ready / auth failure / unreachable (S4–S6); stuck for HTTP errors (D2).
- **Configuration panel**: shows booleans and URL; no secret values (verified by S-scenarios and the render test).
- **Loading state**: "読み込み中…" / "接続を確認中…" shown. The second is never cleared on error (D2).
- **Error state**: request errors are shown; the Runtime panel has no error state (D2).
- **Disabled controls**: simulation controls disabled with explanation when not simulated; Runtime start/stop/upload disabled until reachable and authenticated (verified S4).
- **API unavailable**: UI shows "再接続中…" and empty states (S8).
- **Incorrect API URLs**: none found; all calls are relative (`/api/...`) and match the backend routes (api.test.ts asserts each path and method).
- **Console errors**: none from application code in production; development StrictMode race (D1) causes the wrong connection state.

---

## F. Security findings

Severity scale: Critical / High / Medium / Low / Informational.

**No Critical findings.** No secrets are committed or present in the frontend; the credentials are read only from environment variables; no shell execution exists; uploaded filenames are never used as local paths.

| ID | Sev | Area | Finding | Evidence | Practical impact |
|---|---|---|---|---|---|
| F-H1 | **High** (conditional on exposure) | Auth boundary | Backend has no authentication. `start`, `stop`, `upload`, card changes and the simulated controls are open to any client that can connect. | main.py routes; no dependency or middleware for auth | Anyone with network access to port 8000 can operate the Runtime. Mitigated only by the default bind to 127.0.0.1 (uvicorn default; the README command does not change it). |
| F-M1 | Medium | TLS / transport | `OPENPLC_URL=http://…` is accepted; username, password and JWT are sent in clear text. | openplc.py:34–52, 68 | Credential exposure on any network path. |
| F-M2 | Medium | WebSocket | `/ws` has no Origin check. | main.py websocket route | A visited web page can read live state and event history (includes card IDs) from the same machine. Read-only. |
| F-M3 | Medium | Information leakage | `GET /api/runtime/logs` returns Runtime logs without authentication. Runtime logs contain sign-in attempts with usernames and source IPs (seen in the real container: `Failed sign-in for x from 172.17.0.1`). | main.py runtime logs route; real log output observed | Exposes user names and IP addresses to any API client. |
| F-M4 | Medium | Secret handling | `OpenPlcSettings` is a dataclass whose default `repr` includes `password`. Any `repr`/log/traceback of settings leaks it. | openplc.py:33–37 | Accidental disclosure in logs. |
| F-L1 | Low | Information leakage | Errors return internal URLs and upstream detail (`str(exc)`). | openplc.py:119–120; main.py:94 | Mild reconnaissance value. |
| F-L2 | Low | Upload | Content-type check trusts the client header (`ZIP_TYPES` also allows `application/octet-stream`); bytes are not checked for the ZIP signature locally. The Runtime validates (documented zip-bomb/traversal checks). | main.py:23, 193 | Malformed files reach the Runtime; the Runtime rejects them. |
| F-L3 | Low | Configuration | Invalid `OPENPLC_TIMEOUT_S` or unreadable `OPENPLC_CA_FILE` fail at startup with raw tracebacks; no startup validation or warning for missing credentials. | openplc.py:50, 64–70 (blocked for execution) | Harder diagnosis. |
| F-L4 | Low | Filenames | Client filename is forwarded to the Runtime multipart body without sanitising. | main.py:198 | Relies on Runtime path checks. |
| F-I1 | Informational | CORS | No `CORSMiddleware`: cross-origin HTTP is blocked by default (good) but this is implicit, not configured. | main.py | Document intent. |
| F-I2 | Informational | Dev server | Vite dev server has no CSP or security headers; intended for local use only. | vite.config.ts | Local use only. |
| F-I3 | Informational | Docs | Docs state JWT renewal, but the adapter re-logs in instead; `/api/renew` is not implemented. | README §16 is correct; ARCHITECTURE and SETUP do not mention renewal | Accuracy only. |
| F-I4 | Informational | Licence | No LICENSE file. | repository root | Legal clarity. |

**Checked and not found:** command injection (no `subprocess`/`shell`); path traversal on the backend (no filesystem paths from input); SQL injection (parameterised queries in db.py); XSS (React escapes output, no `dangerouslySetInnerHTML`); secret exposure in `/api/config` (booleans only); destructive tests (none performed).

---

## G. Remaining limitations (require OpenPLC Editor, Runtime, or hardware)

1. Compiling `plc/catraca` with OpenPLC Editor / `openplc-cli` (`BLOCKED`, tool not installed; prohibited in this pass).
2. Executing the ST on OpenPLC Simulator or on the Runtime, including TON timing and R_TRIG behaviour.
3. Generating the C++ project from the Editor that the Runtime needs (a raw `main.st` ZIP fails to compile — verified in the previous session).
4. Runtime variable monitoring and forcing (NOT IMPLEMENTED: no REST endpoint; WebSocket `/api/debug` protocol not verified).
5. Running the Python test suite (BLOCKED by Application Control in this pass).
6. Negative TLS test (wrong CA rejected) and the mock-vs-adapter comparison (requires Python).
7. Unity client build and PlayMode tests (not part of this pass).
8. Physical I/O, safety circuits, emergency-stop integration: out of scope and must not be attempted.

---

## H. Recommended fixes (ordered by severity and practical impact)

1. **D5 / F-M1** — reject non-HTTPS `OPENPLC_URL` unless `OPENPLC_ALLOW_HTTP=1` is set explicitly; add a test. *(Medium, small change.)*
2. **F-H1 / F-M2 / F-M3** — before any non-local use: add an API token for mutating and log endpoints, an Origin check on `/ws`, and restrict `/api/runtime/logs` to authenticated users. *(High if exposed.)*
3. **D2** — give the runtime panel an error state: on rejection set `{error}` instead of `null`, and render it. *(Medium, user-visible.)*
4. **D1** — in `useLive`, guard `onopen`, `onmessage` and `onclose` with a per-connection flag (`if (stopped || ws !== current) return`), and do not clear state from a stale socket. *(Medium, dev and race.)*
5. **D3** — catch `OpenPlcProtocolError` in `runtime_status` and return `reachable: false` with the error. *(Medium, API consistency.)*
6. **D4** — update `connected` on every `/api/state` read by probing (throttled) or document it as "last known" in the API schema. *(Medium.)*
7. **D8** — add `backend/requirements.txt` with the pinned versions, including `httpx` and `python-multipart`. *(Medium, reproducibility.)*
8. **F-M4** — mark `OpenPlcSettings.password` with `field(repr=False)`. *(Low, one line.)*
9. **F-L3** — validate `OPENPLC_TIMEOUT_S` and `OPENPLC_CA_FILE` at start-up with clear messages. *(Low.)*
10. **Translations** — localise `"CA file"`, `"system CA"`, `"OFF"` in App.tsx:301; map backend error codes to translated messages. *(Low.)*
11. **Code quality** — remove the duplicate initialisation in `i18n.ts` (`let current` then `current = initial()`); drop unneeded `PlcNotSupported` from `plc.py` `__all__`; decide whether `application/octet-stream` should be accepted (F-L2). *(Low.)*
12. **Docs** — add the JWT re-login behaviour and the absence of `/api/renew` to SETUP.md and ARCHITECTURE.md (F-I3). Add LICENSE (F-I4). *(Informational.)*

Python tests to add once Python can run (mock-backed, no hardware): adapter tests for the compile states (COMPILING → SUCCESS/FAILED through `/api/runtime/compilation`), runtime logs, non-JSON and array responses, TLS negative test (wrong CA), HTTP 403 through the API, and configuration errors (F-L3). I have **not** written these as passing tests.

---

## I. Final assessment

| Use | Assessment | Basis |
|---|---|---|
| Local development | **Ready**, with D1 noted for dev-mode UI | Frontend tests, build, mock UI, Python tests passed in the previous session |
| Software demonstration (simulation mode) | **Ready** | Simulation UI verified in production build; 10 real screenshots; rules tests passed earlier |
| Mock Runtime demonstration | **Ready** | Node mock: 24/24; UI S4–S11 pass with mocked runtime |
| Real OpenPLC deployment | **Not ready** | ST not compiled or executed; Runtime variables not implemented; D1–D8 open; Python suite not re-run in this pass; no authentication (F-H1) |

**Blocking issues for this pass:** Python execution blocked by Windows Application Control. Action required by the user or their administrator; no bypass was attempted.

---

## J. Changes made in this pass

New files only (no application code, no ST, no lockfile changed). Node test totals in this pass: 24 mock + 20 reference = 44.

| File | Purpose |
|---|---|
| `tests/mock-runtime/server.mjs` | Mock OpenPLC Runtime v4 HTTP server (documented behaviour, scenario switches) |
| `tests/mock-runtime/mock-runtime.test.mjs` | 24 tests of the mock (`node --test`) |
| `tests/ui-mock/ui-mocked.mjs` | Playwright scenarios with mocked REST and WebSocket responses |
| `frontend/src/api.test.ts` | API contract tests with mocked `fetch` |
| `tests/plc-reference/turnstile-model.mjs` + `.test.mjs` | Independent reference model of the ST logic and 20 checks |
| `frontend/src/i18n.test.ts` | Dictionary parity and language persistence tests |
| `frontend/src/app.render.test.tsx` | Server-side render of `App` in ja/en/pt (no new dependencies) |
| `docs/FULL_VALIDATION_REPORT.md` | This report |

## K. Commands executed in this pass

```sh
node --test tests/plc-reference/                              # 20 pass
backend/.venv/Scripts/python.exe -c "print('py ok')"          # BLOCKED: Application Control
node --test --test-reporter=spec tests/mock-runtime/          # 24 pass
cd frontend && npx tsc -b                                     # pass
cd frontend && npx vitest run --reporter=verbose              # 44 pass (after one test-assertion fix)
cd frontend && npm test && npm run build                      # pass
cd frontend && npx vite --port 5175                           # UI mock (dev)  -> S1–S6 fail (D1)
cd frontend && npx vite preview --port 5176                   # UI mock (prod) -> 11/11 pass
node tests/ui-mock/ui-mocked.mjs  (copied to scratch, run with Microsoft Edge)
git grep / git ls-files / git diff  (static security and integrity checks)
```

Test-fixture defects fixed during this pass (test code only): the mock's invalid-response mode also affected the login reply (fixed by logging in first); an over-strict translation assertion (`'yes' !== 'yes'`) was removed; the UI runner's pass expression mis-classified an expected `false`.

## L. Git state

No commits, no pushes, no branches created. Working tree changes are the previous session's work plus the seven new files in §J.
