# Unity — Smart Building (Fase 4, MVP)

Recepção 3D com personagem, catraca, leitor RFID e sensor de passagem, ligada
ao backend FastAPI existente. **Unity 6000.0.60f1** (Built-in Render Pipeline,
Input Manager clássico).

## Como funciona

```
[E] no leitor ──► POST /api/rfid/swipe ──► backend ──► PLC (modo simulation)
                                                          │
Unity ◄── GET /api/state a cada 200 ms ◄── GATE_UNLOCK ◄──┘
  └─ braço da catraca abre SÓ se GATE_UNLOCK = TRUE
personagem cruza o sensor ──► POST /api/sensors/passage ──► PLC trava a catraca
```

- O Unity não decide nada: a catraca segue o `GATE_UNLOCK` vindo da API.
- **Sem conexão com o backend, a catraca fica travada** e o HUD mostra isso.
- O modo (`simulation`) aparece numa faixa fixa no topo da tela.
- **Sincronização com o dashboard:** os dois leem o mesmo backend. Um cartão
  aproximado no Unity aparece no dashboard (WebSocket), e o bloqueio
  operacional ligado no dashboard trava a catraca no Unity (em até 200 ms).

| Script | Função |
|---|---|
| `PlcApiClient` | REST com o backend, polling do estado, estado seguro offline |
| `ThirdPersonController` / `ThirdPersonCamera` | WASD + Shift, câmera orbital com mouse |
| `RfidReader` | Prompt "Pressione E…", envia o cartão, mostra o resultado |
| `Turnstile` | Anima o braço e libera a colisão só com `GATE_UNLOCK` |
| `PassageSensor` | Trigger após a catraca → evento de passagem |
| `Hud` | Faixa do modo, estado da catraca, cartão, prompts (IMGUI) |
| `Editor/SceneBuilder` | Gera a cena inteira (menu **AI PLC Studio › Build Reception Scene**) |

## Pré-requisito: licença do Unity

Em 2026-10-30 o Unity recusou abrir o editor nesta máquina com
`No valid Unity Editor license found` (`Access token is unavailable`).

1. Abra o **Unity Hub** → faça login com a sua conta Unity.
2. Hub → ⚙ *Preferences* → *Licenses* → se não houver licença ativa, *Add* → **Get a free personal license**.

## Abrir e jogar

1. Inicie o backend (veja o README principal) em `http://127.0.0.1:8000`.
2. Unity Hub → *Add* → *Add project from disk* → `unity/SmartBuilding` → abra com 6000.0.60f1.
3. Abra `Assets/Scenes/Reception.unity` (ela já está gerada; se estiver faltando,
   use o menu **AI PLC Studio › Build Reception Scene**).
4. Clique em **Play**.

Controles: **WASD** andar · **Shift** correr · **Mouse** câmera · **E** aproximar
cartão · **1/2/3** escolher cartão (autorizado / bloqueado / não cadastrado) ·
**Esc** liberar o cursor (clique para capturar de novo).

Roteiro de demonstração:
1. Ande até a catraca → aparece "Pressione E para aproximar cartão".
2. Tecla **2** + **E** → "Acesso negado — cartão bloqueado"; a catraca continua fechada e bloqueia o personagem.
3. Tecla **1** + **E** → luz verde, braço abre; atravesse em até 5 s → a catraca fecha atrás do personagem.
4. Com o dashboard (`http://localhost:5173`) aberto ao lado: os eventos aparecem em tempo real;
   ative o bloqueio no dashboard e tente o cartão 1 → "PLC manteve a catraca travada".

O backend mudou de endereço? Selecione `PlcSystems` na Hierarchy → `PlcApiClient` → *Base Url*.

## Testes automáticos (PlayMode, integração real)

`Assets/Tests/PlayMode/ReceptionIntegrationTests.cs` carrega a cena e conversa
com um backend real: cartão bloqueado não abre e o personagem não atravessa;
bloqueio ativo mantém a catraca fechada; cartão autorizado abre, o personagem
atravessa e o PLC trava de novo; o evento `passage` chega ao backend.

Os testes exigem o backend rodando. Para não sujar o banco principal, use uma instância separada:

```sh
# na raiz do projeto
DB_PATH=backend/data/test-unity.db backend/.venv/Scripts/python -m uvicorn backend.app.main:create_app --factory --port 8010
```

Depois, no Unity: *Window › General › Test Runner* → *PlayMode* → *Run All*
(com `AIPLC_API_URL=http://127.0.0.1:8010` definida antes de abrir o Unity; sem ela os testes usam a porta 8000).

Linha de comando (exige licença válida; a licença Personal não roda `-batchmode`):

```sh
AIPLC_API_URL=http://127.0.0.1:8010 "C:/Program Files/Unity/Hub/Editor/6000.0.60f1/Editor/Unity.exe" \
  -projectPath unity/SmartBuilding -runTests -testPlatform PlayMode -testResults results.xml
```

## Limitações do MVP

- Gráficos com primitivas (cubos/cápsulas). Personagem é uma cápsula.
- HUD em IMGUI (sem pacotes extras); trocar por UI Toolkit numa fase de polimento.
- Sincronização por polling (200 ms), não WebSocket.
