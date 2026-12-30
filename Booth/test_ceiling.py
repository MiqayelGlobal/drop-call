"""Run with PyCharm's unittest runner or python -m unittest Booth.test_ceiling."""
import contextlib
import io
import itertools
import runpy
import json
import subprocess
import unittest

from unittest.mock import patch

from Booth import ceiling


def expected_cargo(code):
    """Rebuild the ten awards in Python, independent of the Node probe."""
    values = [100] * 3 + [150] * 3 + [200, 200, 250, 250]
    mask = (1 << 32) - 1
    for i in range(9, 0, -1):
        code = (code + 0x6D2B79F5) & mask
        word = ((code ^ (code >> 15)) * (code | 1)) & mask
        mixed = (word ^ (word >> 7)) * (word | 61)
        word ^= (mixed + word) & mask
        j = ((word ^ (word >> 14)) * (i + 1)) >> 32
        values[i], values[j] = values[j], values[i]
    return values


class BoardAudit(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        probe = subprocess.check_output(
            ["node", "-e", ceiling.PROBE], cwd=ceiling.ROOT, timeout=60
        )
        cls.cases = json.loads(probe)

    def test_every_boundary_once(self):
        proof = ceiling.ROOT / "Booth" / "cup-proof.json"
        courses = json.loads(proof.read_text(encoding="utf-8"))["courses"]
        codes = {row["code"] for row in courses}
        self.assertEqual(len(codes), 49)
        expected = set(itertools.product(codes, range(11), range(4), range(4)))
        for code, tail, run, boosts, _ in self.cases:
            key = (code, len(tail), run, boosts)
            self.assertIn(key, expected)
            expected.remove(key)
        self.assertFalse(expected)

    def test_all_suffixes_against_python_shuffle(self):
        for code, tail, run, boosts, _ in self.cases:
            self.assertEqual(tail, expected_cargo(code)[10 - len(tail):],
                             (code, len(tail), run, boosts))

    def test_command_line_audit(self):
        stream = io.StringIO()
        with contextlib.redirect_stdout(stream):
            runpy.run_path(ceiling.__file__, run_name="__main__")
        self.assertIn("8624 states, 51744 maxima, 1604848 hit patterns",
                      stream.getvalue())
        self.assertIn("Detected deliberate 25-point error", stream.getvalue())

    def test_command_fails_if_the_validator_is_disabled(self):
        # A disabled comparison must never turn the control into a pass.
        with patch.object(ceiling, "check", return_value="unchecked"):
            with contextlib.redirect_stdout(io.StringIO()):
                with self.assertRaisesRegex(RuntimeError, "escaped"):
                    ceiling.main()

    def test_corrupt_score_rejected(self):
        code, tail, run, boosts, maxima = self.cases[0]
        wrong = maxima.copy()
        wrong[2] -= 25
        with self.assertRaisesRegex(ValueError, "expected"):
            ceiling.check([(code, tail, run, boosts, wrong)])

    def test_partial_matrix_rejected(self):
        with self.assertRaisesRegex(ValueError, "Missing"):
            ceiling.check([])


if __name__ == "__main__":
    unittest.main()
