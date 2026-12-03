"""Backends de PLC. O modo ativo é sempre exposto na API e no dashboard.

- simulation: motor Python independente (rules/turnstile.py). NÃO é o OpenPLC;
  é uma cópia da lógica de plc/catraca validada pelos mesmos cenários.
- openplc: adaptador REST para o OpenPLC Runtime v4 real (ver openplc.py).
  Não simula entradas e nunca cai para a simulação.
"""
from .errors import PlcNotSupported
from .openplc import OpenPlcClient, OpenPlcRuntimePlc, OpenPlcSettings

INPUTS = ("RFID_AUTHORIZED", "EMERGENCY_ACTIVE", "PASSAGE_SENSOR")
OUTPUTS = ("GATE_UNLOCK",)


class SimulatedPlc:
    mode = "simulation"
    simulated = True
    label = "Simulação independente — motor Python (não é o OpenPLC)"
    connected = True

    def __init__(self):
        from rules.turnstile import Turnstile  # import tardio: o pacote rules fica fora de backend/

        self.engine = Turnstile()
        self.inputs = dict.fromkeys(INPUTS, False)
        self.outputs = dict.fromkeys(OUTPUTS, False)

    def write_input(self, name: str, value: bool) -> None:
        self.inputs[name] = value

    def scan(self, now: float) -> None:
        self.outputs["GATE_UNLOCK"] = self.engine.scan(
            now, self.inputs["RFID_AUTHORIZED"], self.inputs["EMERGENCY_ACTIVE"], self.inputs["PASSAGE_SENSOR"])


def make_plc(mode: str, env=None, transport=None):
    if mode == "simulation":
        return SimulatedPlc()
    if mode == "openplc":
        import os

        settings = OpenPlcSettings.from_env(env if env is not None else os.environ)
        return OpenPlcRuntimePlc(OpenPlcClient(settings, transport=transport))
    raise ValueError(f"PLC_MODE inválido: {mode!r} (use 'simulation' ou 'openplc')")


__all__ = ["make_plc", "SimulatedPlc", "OpenPlcRuntimePlc", "PlcNotSupported", "INPUTS", "OUTPUTS"]
