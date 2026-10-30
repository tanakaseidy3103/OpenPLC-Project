# Catraca em Ladder (equivalente ao `main.st`)

Variáveis: as mesmas do programa ST (`RFID_AUTHORIZED`, `EMERGENCY_ACTIVE`,
`PASSAGE_SENSOR`, `GATE_UNLOCK`) + instâncias `card_edge : R_TRIG` e
`unlock_timeout : TON`.

```
Rung 1 — borda do cartão
 RFID_AUTHORIZED      +---------+
 ----| |--------------| R_TRIG  |-- CLK / Q --> card_edge.Q
                      +---------+  (card_edge)

Rung 2 — selo (latch) com reset dominante
 card_edge.Q   EMERGENCY_ACTIVE  PASSAGE_SENSOR  unlock_timeout.Q   GATE_UNLOCK
 ---+--| |--+-------|/|---------------|/|---------------|/|------------( )
    |       |
    +--| |--+
   GATE_UNLOCK

Rung 3 — timeout de 5 s
 GATE_UNLOCK        +---------+
 ----| |------------|  TON    |-- IN, PT := T#5s  (unlock_timeout)
                    +---------+
```

O contato fechado (`|/|`) em série depois do selo faz o reset ter prioridade,
igual ao `IF ... ELSIF` do ST.

## Como montar no OpenPLC Editor 4.3.3

1. No projeto `plc/catraca`, crie um novo POU do tipo Program em LD
   (ex.: `main_ld`) e declare as variáveis acima.
2. Monte os 3 rungs (blocos R_TRIG e TON estão na biblioteca padrão).
3. Em *Resource*, troque a instância `instance0` para usar `main_ld` em vez de
   `main` (só um programa deve escrever `GATE_UNLOCK`).
4. Compile e teste no simulador conforme o README.
