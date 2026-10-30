"""Executa plc/scenarios/catraca.json contra o motor Python (scan a cada 20 ms, como task0)."""
import json
import unittest
from pathlib import Path

from turnstile import Turnstile

SCENARIOS = Path(__file__).resolve().parent.parent / "plc" / "scenarios" / "catraca.json"
CYCLE_S = 0.02


class ScenarioTest(unittest.TestCase):
    def test_scenarios(self):
        for sc in json.loads(SCENARIOS.read_text(encoding="utf-8"))["scenarios"]:
            with self.subTest(sc["name"]):
                t, inputs = Turnstile(), {"RFID_AUTHORIZED": False, "EMERGENCY_ACTIVE": False, "PASSAGE_SENSOR": False}
                now = 0.0
                for step in sc["steps"]:
                    while now < step["t"]:  # ciclos ate o instante do passo, entradas inalteradas
                        t.scan(now, inputs["RFID_AUTHORIZED"], inputs["EMERGENCY_ACTIVE"], inputs["PASSAGE_SENSOR"])
                        now = round(now + CYCLE_S, 6)
                    inputs.update(step["set"])
                    out = t.scan(now, inputs["RFID_AUTHORIZED"], inputs["EMERGENCY_ACTIVE"], inputs["PASSAGE_SENSOR"])
                    now = round(now + CYCLE_S, 6)
                    self.assertEqual(out, step["expect"]["GATE_UNLOCK"], f"t={step['t']}")


if __name__ == "__main__":
    unittest.main()
