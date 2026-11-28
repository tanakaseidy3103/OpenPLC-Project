# AI PLC Studio

> Plataforma educacional de automação industrial: lógica PLC em ST/Ladder, motor de regras Python, API REST + WebSocket, dashboard React e visualização 3D em Unity.
> 就職作品 — HAL名古屋

![Python](https://img.shields.io/badge/Python-3.8%2B-blue)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-green)
![React](https://img.shields.io/badge/React-18-61dafb)
![Unity](https://img.shields.io/badge/Unity-2022-black)
![Tests](https://img.shields.io/badge/tests-passing-brightgreen)

---

## Screenshots

> _Adicione aqui um GIF ou screenshot do dashboard em `docs/screenshot.png` e da cena Unity._
> _Exemplo: `![Dashboard](docs/screenshot.png)`_

---

## Arquitetura

```
plc/catraca/   →  Lógica ST (OpenPLC Editor 4.3.3)
      ↓
rules/         →  Motor Python equivalente (validado pelos mesmos cenários)
      ↓
backend/       →  FastAPI · SQLite · WebSocket (Python 3.8+)
      ↓
frontend/      →  Dashboard React/TypeScript (Vite · Tailwind)
      ↓
unity/         →  Visualização 3D SmartBuilding (Unity 2022 · C#)
```

**Lógica da catraca:**
- Borda de subida de `RFID_AUTHORIZED` → `GATE_UNLOCK := TRUE` (selo).
- `EMERGENCY_ACTIVE`, `PASSAGE_SENSOR` ou 5 s sem passagem → `GATE_UNLOCK := FALSE`.
- Reset tem prioridade; estado inicial e pós-emergência = travada.

---

## Quickstart

Dois terminais, a partir da raiz do projeto:

```sh
# 1) Backend (porta 8000)
py -3.11 -m venv backend/.venv
backend/.venv/Scripts/python -m pip install fastapi==0.115.6 "uvicorn[standard]==0.32.1" pytest==8.3.4 httpx==0.28.1
backend/.venv/Scripts/python -m uvicorn backend.app.main:create_app --factory --port 8000

# 2) Dashboard (porta 5173)
cd frontend && npm install && npm run dev
```

Abra **http://localhost:5173**. Swagger em http://localhost:8000/docs.

Cartões de demo: `CARD-0001` (autorizado) · `CARD-0002` (bloqueado).

> ⚠️ Somente simulação e maquetes de baixa tensão. Não controla portas reais.

---

## API

| Endpoint | Método | Descrição |
|---|---|---|
| `/health` | GET | Health check |
| `/api/state` | GET | Estado atual do PLC |
| `/api/rfid/swipe` | POST | Simula leitura de cartão `{card_id}` |
| `/api/sensors/passage` | POST | Simula sensor de passagem |
| `/api/emergency` | POST | Liga/desliga emergência `{active}` |
| `/api/events` | GET | Histórico de eventos (mais recentes primeiro) |
| `/api/cards` | GET/PUT/DELETE | Gerencia cartões cadastrados |
| `/ws` | WebSocket | Push de estado em tempo real |

---

## Modos de PLC

| `PLC_MODE` | O que executa a lógica | Estado |
|---|---|---|
| `simulation` | Motor Python (`rules/turnstile.py`) — **não é o OpenPLC** | Implementado |
| `openplc` | OpenPLC Runtime real | Pendente: retorna 503, catraca travada |

A equivalência entre o motor Python e o OpenPLC é verificada pelos cenários de
`plc/scenarios/catraca.json`. Veja [docs/validacao-openplc.md](docs/validacao-openplc.md).

---

## Testes

```sh
cd rules && python -m unittest -v                # motor de regras + cenários PLC
backend/.venv/Scripts/python -m pytest           # API + integração (na raiz)
cd frontend && npm test && npm run build         # lógica do dashboard + type-check
```

---

## Estrutura

| Caminho | Conteúdo |
|---|---|
| `plc/catraca/` | Projeto OpenPLC (`plc-project`) com lógica ST |
| `rules/` | Motor Python equivalente + testes de cenários |
| `backend/` | FastAPI, SQLite, WebSocket |
| `frontend/` | Dashboard React/TypeScript |
| `unity/SmartBuilding/` | Visualização 3D (Unity 2022) |
| `docs/` | Ladder equivalente e validação OpenPLC |

---

## OpenPLC Editor (teste manual)

1. *Open Project* → selecione `plc/catraca`.
2. Placa: **OpenPLC Simulator** → *Compile* → *Debug/Start simulation*.
3. No painel de debug, force as variáveis e observe `GATE_UNLOCK`:
   - `RFID_AUTHORIZED` TRUE → abre; após 5 s fecha automaticamente.
   - Com `EMERGENCY_ACTIVE` TRUE o cartão não libera.
   - `PASSAGE_SENSOR` TRUE → fecha imediatamente.

**Compilar pela CLI** (fora do VS Code — `ELECTRON_RUN_AS_NODE` quebra a CLI):

```sh
openplc-cli compile "plc/catraca" --target "OpenPLC Simulator"
# No Git Bash dentro do VS Code:
env -u ELECTRON_RUN_AS_NODE openplc-cli compile "plc/catraca" --target "OpenPLC Simulator"
```
