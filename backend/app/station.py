"""Estação da catraca: dispositivos simulados (leitor RFID, sensor de passagem,
botão de bloqueio) ligados às entradas do PLC. Na fase Raspberry Pi, os mesmos
métodos serão chamados pelo serviço de hardware em vez do dashboard/Unity."""
from typing import Callable, Optional

PULSE_S = 0.2  # duração dos pulsos de RFID e sensor de passagem


class Station:
    def __init__(self, plc, db, clock: Callable[[], float]):
        self.plc, self.db, self.clock = plc, db, clock
        self._pulse_until = {}
        self.on_event: Optional[Callable[[dict], None]] = None

    def state(self) -> dict:
        return {"mode": self.plc.mode, "mode_label": self.plc.label, "connected": self.plc.connected,
                "inputs": dict(self.plc.inputs), "outputs": dict(self.plc.outputs)}

    def scan(self) -> None:
        now = self.clock()
        for name, until in list(self._pulse_until.items()):
            if now >= until:
                self.plc.write_input(name, False)
                del self._pulse_until[name]
        before = self.plc.outputs["GATE_UNLOCK"]
        self.plc.scan(now)
        after = self.plc.outputs["GATE_UNLOCK"]
        if after != before:
            self._emit("gate", {"unlocked": after})

    def swipe(self, card_id: str) -> dict:
        card = self.db.get_card(card_id)
        if card is None:
            reason = "unknown_card"
        elif not card["authorized"]:
            reason = "card_not_authorized"
        else:
            self._pulse("RFID_AUTHORIZED")
            self.scan()  # a decisão de abrir é do PLC, não do backend
            reason = None if self.plc.outputs["GATE_UNLOCK"] else "plc_kept_locked"
        result = {"card_id": card_id, "granted": reason is None, "reason": reason}
        self._emit("access", result)
        return result

    def passage(self) -> None:
        self._pulse("PASSAGE_SENSOR")
        self._emit("passage", {})
        self.scan()

    def set_emergency(self, active: bool) -> None:
        self.plc.write_input("EMERGENCY_ACTIVE", active)
        self._emit("emergency", {"active": active})
        self.scan()

    def _pulse(self, name: str) -> None:
        if self._pulse_until.pop(name, None) is not None:
            # pulso anterior ainda ativo: um ciclo em FALSE para o R_TRIG do PLC ver a nova borda
            self.plc.write_input(name, False)
            self.plc.scan(self.clock())
        self.plc.write_input(name, True)
        self._pulse_until[name] = self.clock() + PULSE_S

    def _emit(self, kind: str, data: dict) -> None:
        event = self.db.log(kind, data)
        if self.on_event:
            self.on_event(event)
