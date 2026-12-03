import unittest

from turnstile import Turnstile


class TurnstileTest(unittest.TestCase):
    def setUp(self):
        self.t = Turnstile()

    def scan(self, now, card=False, emergency=False, passage=False):
        return self.t.scan(now, card, emergency, passage)

    def test_starts_locked(self):
        self.assertFalse(self.scan(0))

    def test_authorized_card_unlocks_and_holds(self):
        self.assertTrue(self.scan(0, card=True))
        self.assertTrue(self.scan(1))

    def test_emergency_blocks_card(self):
        self.assertFalse(self.scan(0, card=True, emergency=True))

    def test_emergency_relocks(self):
        self.scan(0, card=True)
        self.assertFalse(self.scan(1, emergency=True))
        self.assertFalse(self.scan(2))  # nao religa sozinho apos emergencia

    def test_passage_relocks(self):
        self.scan(0, card=True)
        self.assertFalse(self.scan(1, passage=True))

    def test_timeout_relocks(self):
        self.scan(0, card=True)
        self.assertTrue(self.scan(4.9))
        self.assertFalse(self.scan(5.0))

    def test_held_card_does_not_reopen_after_timeout(self):
        self.scan(0, card=True)
        self.scan(5.0, card=True)
        self.assertFalse(self.scan(6.0, card=True))

    def test_new_swipe_after_release_reopens(self):
        self.scan(0, card=True)
        self.scan(1, passage=True)
        self.scan(2)
        self.assertTrue(self.scan(3, card=True))

    # --- casos de borda adicionais ---

    def test_repeated_swipes_while_open_do_not_extend_timeout(self):
        # novas bordas de RFID com a catraca aberta não reiniciam o TON de 5 s
        self.scan(0, card=True)
        self.scan(2, card=False)
        self.assertTrue(self.scan(3, card=True))
        self.assertTrue(self.scan(4.9, card=False))
        self.assertFalse(self.scan(5.0))

    def test_card_held_high_through_passage_does_not_reopen(self):
        # cartão mantido em nível alto: não há nova borda, logo a passagem trava e nada reabre
        self.assertTrue(self.scan(0, card=True))
        self.assertFalse(self.scan(1, card=True, passage=True))
        self.assertFalse(self.scan(2, card=True))

    def test_emergency_has_priority_over_passage_and_card(self):
        self.assertFalse(self.scan(0, card=True, emergency=True, passage=True))
        self.assertFalse(self.scan(1, card=True, emergency=True, passage=True))

    def test_emergency_during_timeout_window_keeps_locked(self):
        self.scan(0, card=True)
        self.assertFalse(self.scan(5.0, emergency=True, card=True))
        self.assertFalse(self.scan(5.1))

    def test_starts_locked_without_any_input(self):
        for step in range(100):
            self.assertFalse(self.scan(step * 0.02))


if __name__ == "__main__":
    unittest.main()
