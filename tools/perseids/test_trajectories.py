"""Offline tests for the monthly GMN reference importer."""

import hashlib
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "docs/reference-flights.py"


def row(code="PER", year=2022, **changes):
    fields = ["0"] * 86
    values = {
        0: str(year) + "0813182400_example", 4: code, 15: 58.68, 57: 61, 59: 59.7,
        61: 56.9, 67: 120, 73: 93, 75: 0.24, 76: -2, 77: 108, 78: 0.44,
        79: 0.000001, 80: 15, 81: 5, 82: True, 83: True, 85: "PER-test-station",
    }
    values.update({int(key): value for key, value in changes.items()})
    for i, value in values.items():
        fields[i] = str(value)
    return ";".join(fields) + "\n"


def header():
    # Put Vgeo in a different position to detect reliance on column offsets.
    names = [""] * 86
    units = [""] * 86
    for index, name, unit in [
        (0, "Unique trajectory", "identifier"), (3, "IAU", "No"), (4, "IAU", "code"),
        (17, "Vgeo", "km/s"), (57, "Elev", "deg"), (59, "Vinit", "km/s"),
        (61, "Vavg", "km/s"), (67, "HtBeg", "km"), (73, "HtEnd", "km"),
        (75, "Duration", "sec"), (76, "Peak", "AbsMag"), (77, "Peak Ht", "km"),
        (79, "Mass kg", "tau=0.7%"), (80, "Qc", "deg"),
        (82, "Beg in", "FOV"), (83, "End in", "FOV"),
    ]:
        names[index], units[index] = name, unit
    return "# " + ";".join(names) + "\n\r# " + ";".join(units) + "\n\r"


class TrajectoryReferenceTests(unittest.TestCase):
    def invoke(self, *args, data="", ok=True):
        result = subprocess.run([sys.executable, "-B", str(SCRIPT), *args], input=data,
                                text=True, capture_output=True, check=False)
        if ok:
            self.assertEqual(result.returncode, 0, result.stderr)
            return result.stdout
        self.assertNotEqual(result.returncode, 0, result.stdout)
        return result.stderr

    def test_exact_code_year_and_header_units(self):
        data = header() + row(**{"17": 58.77}) + row("GEM") + row(year=2023)
        summary = json.loads(self.invoke("--shower", "PER", "--years", "2022", "-", data=data))
        self.assertEqual(summary["candidates"], 1)
        self.assertEqual(summary["byMagnitude"][1]["count"], 1)
        self.assertEqual(summary["overall"]["beginAtOrAbove120Km"], 1)
        self.assertEqual(summary["overall"]["peakAtOrAbove120Km"], 0)
        median = summary["overall"]["median"]
        self.assertEqual(median["initialKmS"], 59.7)
        self.assertEqual(median["geocentricKmS"], 58.77)
        self.assertEqual(median["angleDeg"], 61)
        self.assertEqual(summary["sources"][0]["sha256"], hashlib.sha256(data.encode()).hexdigest())
        error = self.invoke("--shower", "PER", "-", data=data.replace("km/s", "m/s"), ok=False)
        self.assertIn("Vinit", error)

    def test_cuts_and_percentiles(self):
        data = row() + row(year=2023, **{"67": 130, "77": 120, "76": 1})
        for index, value in [(82, False), (83, False), (80, 14.9), (67, 108),
                             (57, 91), (75, 0), (79, -1), (59, "nan"), (15, "?")]:
            data += row(**{str(index): value})
        summary = json.loads(self.invoke("--shower", "per", "--years", "2022,2023", "-", data=data))
        self.assertEqual(summary["acceptedByYear"], {"2022": 1, "2023": 1})
        self.assertEqual(summary["rejectedByReason"],
                         {"malformed": 2, "fieldOfView": 2, "convergence": 1, "physical": 4})
        self.assertEqual(summary["rejected"], 9)
        self.assertEqual(summary["overall"]["p10"]["beginKm"], 121)
        self.assertEqual(summary["overall"]["peakAtOrAbove120Km"], 1)

    def test_legacy_geminid_report(self):
        data = "".join(row("GEM", year) for year in range(2020, 2024)) + row()
        result = self.invoke("-", data=data)
        self.assertIn("Accepted by year {'2020': 1, '2021': 1, '2022': 1}", result)
        self.assertIn("2020–21    count", result)
        self.assertIn("2022    count", result)
        self.assertIn("All               2", result)

    def test_verify_rejects_changed_bytes_even_if_selected_rows_match(self):
        with tempfile.TemporaryDirectory() as tmp:
            target = str(Path(tmp) / "report.json")
            self.invoke("--shower", "PER", "--json", target, "-", data=row())
            self.invoke("--shower", "PER", "--verify", target, "-", data=row())
            failure = self.invoke("--shower", "PER", "--verify", target, "-",
                                  data=row() + row("GEM"), ok=False)
            self.assertIn("differ", failure)

    def test_archived_summary(self):
        s = json.loads((ROOT / "docs/perseids/trajectories.json").read_text(encoding="utf-8"))
        self.assertEqual((s["shower"], s["years"]), ("PER", ["2022"]))
        self.assertEqual(s["sources"][0]["sha256"],
                         "55f3f766dd739059d9fbe83fe681880b6dd501a952fc00f21b5c03e65415f395")
        self.assertEqual(s["accepted"], 12910)
        self.assertEqual(sum(group["count"] for group in s["byMagnitude"]), s["accepted"])
        self.assertEqual(s["candidates"], s["accepted"] + sum(s["rejectedByReason"].values()))
        self.assertEqual(s["overall"]["beginAtOrAbove120Km"], 245)
        self.assertEqual(s["overall"]["peakAtOrAbove120Km"], 0)
        self.assertAlmostEqual(s["overall"]["median"]["geocentricKmS"], 58.81527)


if __name__ == "__main__":
    unittest.main()
