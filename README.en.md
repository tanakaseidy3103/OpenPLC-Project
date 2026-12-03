# AI PLC Studio

[English](README.en.md) · [日本語](README.md) · [Português](README.pt.md)

> ⚠️ **Safety notice:** this project is for **simulation and low-voltage models (maquete) only**.
> Do not connect it to real doors, gates, emergency-stop circuits, evacuation systems or industrial machinery.
> The AI never writes directly to a PLC.

## 1. Project overview

**AI PLC Studio** is an educational project for learning PLC control (ladder logic and Structured Text).
The case study is a **turnstile at a smart-building reception desk**. The project combines:

- **PLC program** in IEC 61131-3 Structured Text (ST) implementing the turnstile logic
- **Python simulation engine** reproducing the same behaviour
- **FastAPI backend** (input validation, event history, PLC connection)
- **React dashboard** (monitoring and control)
- **OpenPLC Runtime v4 adapter** (connects to the official Runtime container, not to real hardware)
- **Unity 3D reception scene** (separate folder `unity/`, see [unity/README.md](unity/README.md))

It was built as a portfolio project (HAL Nagoya). It deliberately reports what works and what is not implemented.

## 2. Background and purpose

In factory and building control, a PLC reads inputs (card reader, sensors, emergency stop) and
decides outputs (electromagnetic lock). Getting the **fail-safe priorities** right matters: emergency
has the highest priority, and the system must start locked.

The goals are:

1. Verify ST control logic against an independent Python implementation **using the same scenarios**.
2. Operate **simulation** and **OpenPLC Runtime** through the same API and dashboard.
3. Guarantee that when a connection or authentication fails, the system **does not silently fall back to simulation**.

## 3. Problems addressed

| Problem | Approach in this project |
|---|---|
| Checking PLC logic without hardware | Automated tests of the Python engine using shared scenarios (`plc/scenarios/catraca.json`) |
| ST and Python behaviour could drift apart | The same scenarios are executed against both |
| Connecting to OpenPLC is unclear | An adapter following the official Runtime v4 REST API, plus integration tests against the real Runtime |
| Behaviour when the connection fails is ambiguous | Explicit 503 / 502 / 409 errors; state shown as unknown |
| No evidence for "it works" | Test results and screenshots recorded in [docs/TEST_REPORT.md](docs/TEST_REPORT.md) |

## 4. Main features

- **Turnstile logic:** unlock on the rising edge of RFID authorisation, lock immediately on passage, emergency has top priority, automatic lock after 5 s, locked at start-up.
- **Two operating modes** (always shown in the API as `mode`):
  - `simulation`: Python engine simulation (not OpenPLC)
  - `openplc`: REST connection to OpenPLC Runtime v4 (authentication, status, start/stop, ZIP upload, compilation status)
- **Dashboard:** gate state, PLC I/O, PLC connection status, system configuration, simulation controls, event history. Japanese, English and Portuguese labels.
- **Event history** with real-time updates (WebSocket `/ws`).
- **Card management:** create, update and delete (stored in SQLite).

## 5. System architecture

| Layer | Role | Implementation |
|---|---|---|
| PLC logic | Turnstile control (ST) | `plc/catraca/pous/programs/main.st` |
| Control engine (simulated) | Python version of the ST logic | `rules/turnstile.py` |
| Backend | API, events, PLC connection | `backend/app/` |
| OpenPLC adapter | Runtime v4 REST client | `backend/app/openplc.py` |
| Dashboard | Monitoring and control | `frontend/src/` |
| 3D reception (optional) | Unity client | `unity/SmartBuilding/` |

## 6. Architecture diagram

```mermaid
flowchart LR
    subgraph UI["Clients"]
        DASH["React dashboard"]
        UNITY["Unity 3D (optional)"]
    end
    subgraph BE["FastAPI backend"]
        API["REST / WebSocket"]
        ST["Station (simulated devices)"]
        SIM["SimulatedPlc<br/>rules/turnstile.py"]
        OPC["OpenPlcRuntimePlc<br/>openplc.py"]
        DB[("SQLite<br/>cards, events")]
    end
    RT["OpenPLC Runtime v4<br/>(HTTPS :8443, JWT)"]

    DASH -- "/api, /ws" --> API
    UNITY -- "/api" --> API
    API --> ST
    ST --> DB
    ST -- "PLC_MODE=simulation" --> SIM
    ST -- "PLC_MODE=openplc" --> OPC
    OPC -- "REST (login, status, start-plc, upload-file…)" --> RT
```

> Note: the **Python simulation**, the **OpenPLC Simulator** and the **OpenPLC Runtime v4** are different things.
> See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## 7. Technologies

- **PLC:** IEC 61131-3 ST, OpenPLC Editor 4.3.3 (version recorded in the project), OpenPLC Runtime v4.4.0 (official Docker image)
- **Backend:** Python 3.11, FastAPI 0.115.6, Uvicorn 0.32.1, httpx 0.28.1, python-multipart 0.0.20, pytest 8.3.4
- **Frontend:** React 18.3.1, TypeScript 5.6.3, Vite 5.4.11, Tailwind CSS 4.0.17, Vitest 2.1.8
- **3D (optional):** Unity 6000.0.60f1
- **Screenshots:** Playwright (not a project dependency; see [docs/tools/capture-screenshots.mjs](docs/tools/capture-screenshots.mjs))

## 8. Directory structure

```
OpenPLC-Project/
├── README.md / README.en.md / README.pt.md   … Japanese (primary), English, Portuguese
├── .env.example                              … environment template (no secrets)
├── backend/
│   ├── app/                                  … FastAPI (main, station, plc, openplc, errors, db)
│   └── tests/                                … pytest (API, adapter, integration)
├── rules/                                    … Python control engine and unit tests
├── plc/
│   ├── catraca/                              … OpenPLC project (main.st)
│   └── scenarios/catraca.json                … scenarios shared by ST and Python checks
├── frontend/                                 … React dashboard
├── unity/                                    … Unity 3D reception (optional)
├── docs/
│   ├── ARCHITECTURE.md / PLC_LOGIC.md / SETUP.md / TEST_REPORT.md
│   ├── images/                               … real application screenshots
│   ├── tools/capture-screenshots.mjs         … screenshot script
│   └── ladder.md / validacao-openplc.md      … ladder version and manual validation table
└── project.json, library.json, devices/      … original "PLC PROJETO" (unchanged)
```

## 9. Setup

Details are in [docs/SETUP.md](docs/SETUP.md). In short:

```sh
# Python (backend and tests)
py -3.11 -m venv backend/.venv
backend/.venv/Scripts/python -m pip install fastapi==0.115.6 "uvicorn[standard]==0.32.1" pytest==8.3.4 httpx==0.28.1 python-multipart==0.0.20

# Node.js (dashboard)
cd frontend && npm install && cd ..
```

Verified with Python 3.11 and Node.js (v26.13.0).

## 10. Running the application

```sh
# 1) Backend (port 8000, mode: simulation)
backend/.venv/Scripts/python -m uvicorn backend.app.main:create_app --factory --port 8000

# 2) Dashboard (port 5173; /api and /ws are proxied to port 8000)
cd frontend && npm run dev
```

Open <http://localhost:5173> in a browser. The API reference is at <http://localhost:8000/docs>.

To use the OpenPLC Runtime, set `PLC_MODE=openplc` and the `OPENPLC_*` variables ([docs/SETUP.md](docs/SETUP.md)).

## 11. How to operate

In the **Simulation controls** panel:

1. **Choose a card:** `CARD-0001` (authorised), `CARD-0002` (not authorised), or an unregistered card.
2. **Present card:** an authorised card unlocks the gate; it locks automatically after 5 s.
3. **Simulate passage:** the passage sensor fires and the gate locks immediately.
4. **Activate emergency lock:** the gate locks and cards cannot unlock it. After release, a new card unlocks it again.

The **PLC connection** panel shows, in `openplc` mode, reachability, authentication and PLC state, and allows start, stop and ZIP upload (requires engineer or admin role). In `simulation` mode it states that the Runtime is not used.

Events appear newest-first in the **Event history** at the bottom.

## 12. Testing the PLC simulation

The PLC logic is verified by running the same scenarios through the **Python engine**:

```sh
cd rules && python -m unittest -v
```

- `rules/test_turnstile.py`: boundary cases (locked at start, repeated cards, emergency priority, emergency during the timeout window, and others)
- `rules/test_scenarios.py`: runs the 8 scenarios in `plc/scenarios/catraca.json` at a 20 ms scan period

The manual checklist for OpenPLC Simulator is in [docs/validacao-openplc.md](docs/validacao-openplc.md). **It has not been carried out yet** (`openplc-cli` is not installed here). See [docs/TEST_REPORT.md](docs/TEST_REPORT.md).

## 13. API specification

The generated specification is at <http://localhost:8000/docs> (Swagger UI).

| Method | Path | Description | Valid in mode |
|---|---|---|---|
| GET | `/api/health` | Backend status (does not contact the Runtime) | both |
| GET | `/api/config` | Active configuration (**secret values are never returned**, only whether they are set) | both |
| GET | `/api/state` | PLC state (mode, connection, I/O) | both |
| POST | `/api/rfid/swipe` | Present card `{card_id}` | simulation |
| POST | `/api/sensors/passage` | Simulate passage (204) | simulation |
| POST | `/api/emergency` | Emergency lock on/off `{active}` (204) | simulation |
| GET | `/api/events?limit=` | Event history (newest first) | both |
| GET / PUT / DELETE | `/api/cards[/{card_id}]` | Card management | both |
| GET | `/api/runtime` | Live Runtime connection status | both (simulation reports not applicable) |
| POST | `/api/runtime/start` | Start the PLC | openplc |
| POST | `/api/runtime/stop` | Stop the PLC | openplc |
| POST | `/api/runtime/upload` | Send a ZIP (generated by OpenPLC Editor) and start compilation | openplc |
| GET | `/api/runtime/compilation` | Compilation status | openplc |
| GET | `/api/runtime/logs?limit=` | Runtime logs (latest entries) | openplc |
| WS | `/ws` | Real-time state and events | both |

Error responses have the form `{"detail": "..."}`.

| Situation | HTTP |
|---|---|
| Runtime unreachable (refused, timeout) | 503 |
| Authentication failure, insufficient role, Runtime 5xx | 502 |
| Operation not valid in this mode, or refused by the Runtime | 409 |
| Input validation error | 422 |

**Not implemented:** reading and writing OpenPLC Runtime variables (inputs/outputs). The Runtime's REST API has no endpoint for this. The WebSocket `/api/debug` is a candidate for variable monitoring, but its protocol has not been verified, so it is not implemented.

## 14. Test results

Details and run dates are in [docs/TEST_REPORT.md](docs/TEST_REPORT.md). Summary:

| Area | Result |
|---|---|
| Backend (unit, mocked adapter, API) | 36 PASS (at the time of the run) |
| Integration with OpenPLC Runtime v4.4.0 | 6 PASS (run against the real container) |
| Control engine (unit and scenarios) | 14 PASS |
| Frontend (type check, unit tests, build) | PASS |
| Program execution on OpenPLC (ST) | BLOCKED (see below) |

> ⚠️ Environment limitation: during the final test session, Windows Application Control blocked the
> virtual-environment Python executable. The backend results above come from runs made before that block.
> See [docs/TEST_REPORT.md](docs/TEST_REPORT.md).

## 15. Screenshots

These are captured from the running application with Playwright (Microsoft Edge). No mock-ups or generated images are used. All values are simulation-mode values.

![Dashboard](docs/images/01-dashboard.png)

| State | Image |
|---|---|
| PLC connection status (as shown in simulation mode) | ![PLC status](docs/images/02-plc-status.png) |
| Simulation controls | ![Simulation](docs/images/03-simulation.png) |
| Card authorised | ![Authorised](docs/images/04-rfid-authorized.png) |
| Gate unlocked | ![Unlocked](docs/images/05-gate-unlocked.png) |
| Passage sensor locks the gate | ![Passage](docs/images/06-passage-detected.png) |
| Emergency active | ![Emergency](docs/images/07-emergency-active.png) |
| Event history | ![Events](docs/images/08-event-history.png) |
| API documentation | ![API](docs/images/09-api-docs.png) |
| Mobile layout | ![Mobile](docs/images/10-mobile-dashboard.png) |

> Image 02 shows simulation mode. A screenshot of the OpenPLC-mode connection panel could not be captured because Python execution was blocked (see [docs/TEST_REPORT.md](docs/TEST_REPORT.md)).

## 16. Security and safety

- **Use:** simulation and low-voltage models only. Do not use for real locking, evacuation or emergency-stop functions.
- **Credentials:** `OPENPLC_USERNAME` and `OPENPLC_PASSWORD` are passed as environment variables and are never stored in code or Git. `/api/config` never returns their values.
- **TLS:** the Runtime's HTTPS certificate is verified with `OPENPLC_CA_FILE`. `OPENPLC_VERIFY_TLS=false` disables verification and must not be used outside experiments.
- **Tokens:** the official documentation states that Runtime JWTs expire after 15 minutes (not verified in this project). On a 401 the adapter logs in again and retries once.
- **No fallback:** in `openplc` mode, if the Runtime cannot be reached the API returns an error and does not switch to simulation.
- **Runtime roles:** start, stop and upload require the engineer or admin role. Create operational accounts with least privilege.
- **Known gap:** the dashboard and API have no user authentication. Do not expose them beyond a local network.

## 17. Current limitations

- **OpenPLC variable monitoring and forcing are not implemented:** the REST API has no I/O read/write endpoints. In `openplc` mode, the simulated RFID, passage and emergency controls are unavailable (the API returns 409).
- **ZIP upload and compilation:** the Runtime needs C++ generated by OpenPLC Editor. A ZIP containing only `main.st` fails to compile (confirmed on the real Runtime).
- **Limited Runtime verification:** start and stop were only checked with no program loaded. No ST program was executed on the Runtime.
- **ST execution not yet verified:** `openplc-cli` is not available in the current environment, so manual validation of ST compilation and execution is incomplete.
- **Differences from the Runtime documentation:** the documentation gives states such as `EMPTY`, but the real Runtime returns `STATUS:EMPTY`. The adapter handles both. The success reply for stop with a program loaded has not been observed.
- **No user authentication or roles** in the dashboard and API.
- **Unity client:** neither built nor PlayMode-tested in this session (see [unity/README.md](unity/README.md)).
- **Data:** a single SQLite file; sharing between several instances is not supported.

## 18. Roadmap

- Generate C++ with OpenPLC Editor from the ST program, then establish the upload and compile procedure.
- Complete manual and automated ST verification on OpenPLC Simulator with `openplc-cli`.
- Verify the Runtime WebSocket `/api/debug` protocol and add variable monitoring.
- Add authentication to the dashboard, with role-based control.
- Test on a Raspberry Pi with a physical low-voltage model (non-safety circuits only).
- Run the Unity PlayMode tests in CI.

## 19. License

This repository **does not contain a LICENSE file**. Please confirm usage terms with the author.
OpenPLC Runtime, Unity and each library are subject to their own licences.
