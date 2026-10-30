"""Backends de PLC. O modo ativo é sempre exposto na API e no dashboard.

- simulation: motor Python independente (rules/turnstile.py). NÃO é o OpenPLC;
  é uma cópia da lógica de plc/catraca validada pelos mesmos cenários.
- openplc: integração com OpenPLC Runtime real. Ainda não implementada; o modo
  existe para que a UI nunca confunda simulação com PLC real.
"""
from rules.turnstile import Turnstile

INPUTS = ("RFID_AUTHORIZED", "EMERGENCY_ACTIVE", "PASSAGE_SENSOR")
OUTPUTS = ("GATE_UNLOCK",)


class PlcUnavailable(RuntimeError):
    pass


class SimulatedPlc:
    mode = "simulation"
    label = "Simulação independente — motor Python (não é o OpenPLC)"
    connected = True

    def __init__(self):
        self.engine = Turnstile()
        self.inputs = dict.fromkeys(INPUTS, False)
        self.outputs = dict.fromkeys(OUTPUTS, False)

    def write_input(self, name: str, value: bool) -> None:
        self.inputs[name] = value

    def scan(self, now: float) -> None:
        self.outputs["GATE_UNLOCK"] = self.engine.scan(
            now, self.inputs["RFID_AUTHORIZED"], self.inputs["EMERGENCY_ACTIVE"], self.inputs["PASSAGE_SENSOR"])


class OpenPlcRuntimePlc:
    mode = "openplc"
    label = "OpenPLC Runtime — integração ainda não implementada"
    connected = False

    def __init__(self):
        self.inputs = dict.fromkeys(INPUTS, False)
        self.outputs = dict.fromkeys(OUTPUTS, False)  # estado seguro: travada

    def write_input(self, name: str, value: bool) -> None:
        raise PlcUnavailable("OpenPLC Runtime não conectado; use PLC_MODE=simulation")

    def scan(self, now: float) -> None:
        pass


def make_plc(mode: str):
    if mode == "simulation":
        return SimulatedPlc()
    if mode == "openplc":
        return OpenPlcRuntimePlc()
    raise ValueError(f"PLC_MODE inválido: {mode!r}")
