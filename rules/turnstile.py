"""Motor de regras da catraca, espelho exato de plc/catraca/pous/programs/main.st.

Usado quando o simulador OpenPLC nao pode ser dirigido por software.
Cada chamada de scan() equivale a um ciclo do PLC.
"""
from dataclasses import dataclass, field
from typing import Optional

UNLOCK_TIMEOUT_S = 5.0


@dataclass
class Turnstile:
    gate_unlock: bool = False
    _prev_card: bool = field(default=False, repr=False)
    _unlocked_since: Optional[float] = field(default=None, repr=False)

    def scan(self, now: float, rfid_authorized: bool, emergency_active: bool,
             passage_sensor: bool) -> bool:
        card_edge = rfid_authorized and not self._prev_card  # R_TRIG
        self._prev_card = rfid_authorized
        # TON.Q avaliado com o estado do ciclo anterior, como no ST
        timeout = (self._unlocked_since is not None
                   and now - self._unlocked_since >= UNLOCK_TIMEOUT_S)

        if emergency_active or passage_sensor or timeout:
            self.gate_unlock = False
        elif card_edge:
            self.gate_unlock = True

        if not self.gate_unlock:
            self._unlocked_since = None
        elif self._unlocked_since is None:
            self._unlocked_since = now
        return self.gate_unlock
