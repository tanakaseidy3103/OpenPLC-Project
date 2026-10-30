PROGRAM main
  VAR
    RFID_AUTHORIZED : BOOL;   (* pulso: cartao validado pelo backend *)
    EMERGENCY_ACTIVE : BOOL;  (* bloqueio operacional *)
    PASSAGE_SENSOR : BOOL;    (* pessoa atravessou a catraca *)
    GATE_UNLOCK : BOOL;       (* saida: libera a catraca *)
    card_edge : R_TRIG;
    unlock_timeout : TON;
  END_VAR

card_edge(CLK := RFID_AUTHORIZED);

  (* Reset dominante: qualquer condicao de fechamento vence o cartao. *)
  IF EMERGENCY_ACTIVE OR PASSAGE_SENSOR OR unlock_timeout.Q THEN
    GATE_UNLOCK := FALSE;
  ELSIF card_edge.Q THEN
    GATE_UNLOCK := TRUE;
  END_IF;

  unlock_timeout(IN := GATE_UNLOCK, PT := T#5s);

END_PROGRAM