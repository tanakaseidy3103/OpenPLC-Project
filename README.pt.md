# AI PLC Studio (versão em português)

> Documentação principal em japonês: [README.md](README.md). Versão em inglês: [README.en.md](README.en.md).

Plataforma educacional de automação industrial com IA, programação visual,
simulação 3D e IoT. 就職作品 — HAL名古屋. **Estado: Fase 2 concluída; Fase 4 (Unity) MVP
implementado, aguardando teste no editor — veja [unity/README.md](unity/README.md).**

## Iniciar o sistema

Dois terminais, a partir da raiz do projeto:

```sh
# 1) Backend (porta 8000)
backend/.venv/Scripts/python -m uvicorn backend.app.main:create_app --factory --port 8000

# 2) Dashboard (porta 5173; /api e /ws são encaminhados ao backend)
cd frontend
npm install        # só na primeira vez
npm run dev
```

Abra **http://localhost:5173**. A documentação da API fica em http://localhost:8000/docs.

> ⚠️ Somente simulação e maquetes de baixa tensão. Não controla portas reais,
> não substitui parada de emergência, circuitos de segurança nem controle de
> evacuação. A IA nunca grava diretamente em um PLC.

## Estrutura

| Caminho | Conteúdo |
|---|---|
| `project.json`, `library.json`, `devices/`, `pous/` | Projeto original `PLC PROJETO` (tipo `plc-library`, intocado) |
| `plc/catraca/` | Projeto OpenPLC (`plc-project`) com a lógica da catraca em ST |
| `rules/` | Motor de regras Python equivalente + testes |
| `docs/ladder.md` | Lógica equivalente em Ladder |

## Lógica da catraca (cenário Smart Building)

- Borda de subida de `RFID_AUTHORIZED` → `GATE_UNLOCK := TRUE` (selo).
- `EMERGENCY_ACTIVE`, `PASSAGE_SENSOR` ou 5 s sem passagem → `GATE_UNLOCK := FALSE`.
- Reset tem prioridade; estado inicial e pós-emergência = travada.

## Requisitos verificados

- OpenPLC Editor **4.3.3** (Autonomy-Logic), com CLI headless
- Python 3.8+ (testes usam só a stdlib)

## Modos de PLC (sempre visíveis na API: `GET /api/state` → `mode`)

| `PLC_MODE` | O que executa a lógica | Estado |
|---|---|---|
| `simulation` | Motor Python independente (`rules/turnstile.py`). **Não é o OpenPLC.** | Implementado |
| `openplc` | OpenPLC Runtime v4 real (REST/HTTPS) | Implementado e testado contra o Runtime v4.4.0. Sem fallback para simulação. Veja [docs/SETUP.md](docs/SETUP.md). |

A equivalência entre o motor Python e o OpenPLC é verificada pelos cenários de
`plc/scenarios/catraca.json`. Veja [docs/validacao-openplc.md](docs/validacao-openplc.md).

## Backend (Fase 2)

```sh
py -3.11 -m venv backend/.venv
backend/.venv/Scripts/python -m pip install fastapi==0.115.6 "uvicorn[standard]==0.32.1" pytest==8.3.4 httpx==0.28.1
backend/.venv/Scripts/python -m uvicorn backend.app.main:create_app --factory --port 8000
```

API: `/docs` (Swagger) · `GET /api/state` · `GET /api/health` · `GET /api/runtime` · `POST /api/rfid/swipe {card_id}` ·
`POST /api/sensors/passage` · `POST /api/emergency {active}` · `GET /api/events` ·
`GET/PUT/DELETE /api/cards` · WebSocket `/ws`.
Cartões de demonstração: `CARD-0001` (autorizado), `CARD-0002` (bloqueado).

## Testes

```sh
cd rules && python -m unittest -v                # motor + cenários
backend/.venv/Scripts/python -m pytest           # API (na raiz do projeto)
cd frontend && npm test && npm run build         # lógica do dashboard + checagem de tipos
```

## Compilar pela CLI

O Claude Code / VS Code define `ELECTRON_RUN_AS_NODE=1`, o que quebra a CLI
(`bad option: --cli`). Em um terminal normal:

```sh
openplc-cli compile "plc/catraca" --target "OpenPLC Simulator"
```

No Git Bash dentro do VS Code: `env -u ELECTRON_RUN_AS_NODE openplc-cli ...`.

## Testar no OpenPLC Editor (manual)

1. *Open Project* → selecione a pasta `plc/catraca`.
2. Abra `main` em *Programs*; confirme as 4 variáveis.
3. Placa: **OpenPLC Simulator** → *Compile* → *Debug/Start simulation*.
4. No painel de debug, force as variáveis e observe `GATE_UNLOCK`:
   - `RFID_AUTHORIZED` TRUE → `GATE_UNLOCK` TRUE; após 5 s volta a FALSE.
   - Com `EMERGENCY_ACTIVE` TRUE o cartão não libera.
   - Liberada + `PASSAGE_SENSOR` TRUE → FALSE imediatamente.
   - Para nova liberação, `RFID_AUTHORIZED` precisa voltar a FALSE e subir de novo.
