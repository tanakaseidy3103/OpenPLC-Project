# Validação do programa OpenPLC da catraca

Versão: OpenPLC Editor 4.3.3 · Projeto: `plc/catraca` · Alvo: OpenPLC Simulator

## O que está verificado (automaticamente, 2026-10-30)

| Verificação | Comando | Resultado |
|---|---|---|
| Compilação ST → firmware do simulador | `openplc-cli compile plc/catraca --target "OpenPLC Simulator"` | ✅ `ok: true` |
| Carga no simulador | `openplc-cli upload plc/catraca --target "OpenPLC Simulator" --port=sim -y` | ✅ `uploaded: true` |
| Cenários contra o motor Python (cópia da lógica, **não** o OpenPLC) | `cd rules && python -m unittest` | ✅ 9/9 em 2026-10-30; 14/14 (8 cenários) em 2026-12-03 |

## O que NÃO pôde ser automatizado

A execução com entradas forçadas no simulador exige uma sessão de debug.
Pela CLI (`openplc-cli debug open`) ela falha no Windows:

- Sem `--host/--port/--user/--password`: `Malformed daemon config`. O pai envia
  esses campos como `undefined` e o daemon exige strings (bug da 4.3.3).
- Mesmo passando os quatro: `Malformed daemon config`. O processo daemon,
  iniciado em segundo plano, não recebe a config pelo stdin.
- O simulador do alvo "OpenPLC Simulator" roda **dentro** do processo
  (`isInProcessSimulator`), então ele termina junto com o `upload`.

Por isso a execução real do programa é validada **manualmente na GUI**, com
os mesmos cenários de [`plc/scenarios/catraca.json`](../plc/scenarios/catraca.json).

## Roteiro manual (GUI)

1. OpenPLC Editor → *Open Project* → `plc/catraca`.
2. Placa **OpenPLC Simulator** → compilar → iniciar simulação/debug.
3. Para cada cenário, force as variáveis no instante indicado (o tempo é
   aproximado, ±1 s está ok) e anote `GATE_UNLOCK`.
4. Depois de cada cenário, solte todos os *force* (todas as entradas FALSE) e
   aguarde mais de 5 s.

| Cenário | Passos (t → ação ⇒ esperado) | Resultado na GUI |
|---|---|---|
| cartao_autorizado_libera_e_expira | 1 s RFID=T ⇒ T · 2 s RFID=F ⇒ T · 7 s ⇒ F | ☐ |
| emergencia_bloqueia_cartao | 0 EMERG=T ⇒ F · 1 s RFID=T ⇒ F · 2 s RFID=F, EMERG=F ⇒ F | ☐ |
| emergencia_trava_catraca_liberada | 0 RFID=T ⇒ T · 1 s RFID=F, EMERG=T ⇒ F · 2 s EMERG=F ⇒ F | ☐ |
| passagem_trava_imediatamente | 0 RFID=T ⇒ T · 1 s RFID=F, PASS=T ⇒ F · 2 s PASS=F ⇒ F | ☐ |
| pulsos_repetidos_nao_estendem_tempo | 0 RFID=T ⇒ T · 2 s RFID=F ⇒ T · 3 s RFID=T ⇒ T · 4.9 s ⇒ T · 5 s ⇒ F | ☐ |
| emergencia_tem_prioridade_sobre_passagem_e_cartao | 0 RFID=T, EMERG=T, PASS=T ⇒ F · 1 s RFID=F, PASS=F ⇒ F | ☐ |
| cartao_mantido_com_passagem_nao_reabre | 0 RFID=T ⇒ T · 1 s PASS=T ⇒ F · 2 s PASS=F ⇒ F | ☐ |
| cartao_mantido_nao_reabre | 0 RFID=T ⇒ T · 6 s ⇒ F · 9 s RFID=F ⇒ F · 10 s RFID=T ⇒ T | ☐ |

Data / responsável: __________

Quando todos passarem, o motor Python e o OpenPLC estão demonstradamente
equivalentes **para estes cenários**.
