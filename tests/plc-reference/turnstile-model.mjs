// Modelo de referência INDEPENDENTE da lógica de plc/catraca/pous/programs/main.st.
// Escrito a partir do comportamento ST (IF/ELSIF, R_TRIG, TON) e NÃO importa rules/turnstile.py,
// para que a comparação não seja circular. Não executa nem compila o ST.
//
// Modelo de ciclo: uma chamada a step() = um scan do PLC (ordem do programa main).
export function createTurnstileModel() {
  let gateUnlock = false; // GATE_UNLOCK (saída)
  let prevCard = false; // memória do R_TRIG (card_edge)
  let timerIn = false; // entrada do TON (unlock_timeout.IN) no scan anterior
  let timerElapsed = 0; // tempo acumulado do TON em segundos
  let timerQ = false; // unlock_timeout.Q

  return {
    get gateUnlock() {
      return gateUnlock;
    },
    /**
     * @param {number} dt segundos desde o scan anterior
     * @param {{RFID_AUTHORIZED?: boolean, EMERGENCY_ACTIVE?: boolean, PASSAGE_SENSOR?: boolean}} inputs
     */
    step(dt, inputs) {
      const rfid = inputs.RFID_AUTHORIZED === true;
      const emergency = inputs.EMERGENCY_ACTIVE === true;
      const passage = inputs.PASSAGE_SENSOR === true;

      // card_edge(CLK := RFID_AUTHORIZED): Q é TRUE somente na borda de subida
      const cardEdge = rfid && !prevCard;
      prevCard = rfid;

      // IF EMERGENCY OR PASSAGE OR unlock_timeout.Q THEN FALSE ELSIF card_edge.Q THEN TRUE
      // (unlock_timeout.Q é o valor do scan anterior, pois o TON é chamado depois)
      if (emergency || passage || timerQ) {
        gateUnlock = false;
      } else if (cardEdge) {
        gateUnlock = true;
      }

      // unlock_timeout(IN := GATE_UNLOCK, PT := T#5s)
      if (gateUnlock) {
        if (!timerIn) timerElapsed = 0; // borda de subida do IN reinicia o TON
        timerElapsed += dt;
        // tolerância de 1e-9 s: somar 0,02 s 250 vezes dá 4,9999…; o TON conta ciclos inteiros
        timerQ = timerElapsed >= 5.0 - 1e-9;
      } else {
        timerElapsed = 0;
        timerQ = false;
      }
      timerIn = gateUnlock;
      return gateUnlock;
    },
  };
}
