"""Check the independent vertical-entry fixtures used by Vitest, offline."""
import json
import math
import subprocess
import sys
import unittest
from pathlib import Path

DOCS = Path(__file__).resolve().parents[2] / "docs"


class NumericalReferences(unittest.TestCase):
    def test_vertical_checkpoints(self):
        fixture = json.loads((DOCS / "perseids/numerical-reference.json").read_text(encoding="utf-8"))
        for model in ("entry", "thermal"):
            with self.subTest(model=model):
                script = DOCS / f"reference-{model}.py"
                data = subprocess.check_output([sys.executable, "-B", str(script), "--perseids"])
                self.compare(fixture[model], json.loads(data))

    def compare(self, expected, actual):
        if isinstance(expected, dict):
            for key in expected:
                with self.subTest(field=key):
                    self.compare(expected[key], actual[key])
        else:
            self.assertTrue(math.isclose(actual, expected, rel_tol=1e-9), (actual, expected))


if __name__ == "__main__":
    unittest.main()
