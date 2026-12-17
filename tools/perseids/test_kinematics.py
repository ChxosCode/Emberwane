"""Check the Perseid velocity analysis offline with a reordered GMN table."""
import hashlib
import json
import math
import unittest
from dataclasses import replace
from pathlib import Path
from tempfile import TemporaryDirectory

import kinematics as k
from test_trajectories import header, row


def kinematic_columns():
    names, units = [s.lstrip("# ").split(";") for s in header().splitlines() if s.strip()]
    for i, name, unit in [
        (5, "Sol lon", "deg"), (7, "RAgeo", "deg"), (9, "DECgeo", "deg"),
        (11, "LAMgeo", "deg"), (13, "BETgeo", "deg"), (81, "MedianFitErr", "arcsec"),
        (84, "Num", "stat"),
    ]:
        names[i], units[i] = name, unit
    # The fixture deliberately places Vgeo at index 17 instead of 15.
    for i in (8, 10, 18, 62):
        names[i], units[i] = "+/-", "sigma"
    return names, units


def measurement(**changes):
    # Center on the fitted radiant and velocity one degree after the reference.
    values = {"5": 141.1, "8": 0.4, "9": 60, "10": 0.1, "11": 64.699, "13": 38.303,
              "17": 58.669, "18": 0.2, "62": 1, "81": 60, "84": 4}
    return row(**{**values, **changes})


class KinematicsTests(unittest.TestCase):
    def test_header_and_quality_filters(self):
        data = "".join("# " + ";".join(fields) + "\n\r" for fields in kinematic_columns())
        data += measurement() + measurement(**{"17": 59.669, "18": 0})
        for column, value in [(62, 1.01), (81, 61), (81, "nan"), (10, 0.16), (5, 145)]:
            data += measurement(**{str(column): value})
        data += measurement(**{"80": 14.9}) + row("GEM")
        with TemporaryDirectory() as tmp:
            archive = Path(tmp) / "sample.txt"
            archive.write_bytes(data.encode())
            source = {"sha256": hashlib.sha256(data.encode()).hexdigest()}
            reference = {"sources": [source], "accepted": 7, "rejectedByReason": {"convergence": 1},
                         "credit": "test", "columns": "test"}
            result = k.report(str(archive), reference)
            self.assertEqual(result["all"]["count"], 7)
            self.assertEqual(result["nineDayWindow"]["count"], 6)
            self.assertEqual(result["quality"], {"count": 2, "medianResidualKmS": 0.5,
                                                 "scaledMadKmS": 0.7413})
            self.assertEqual(result["qualityWithZeroVgeoSigma"], 1)
            self.assertEqual(result["qualityByPositiveVgeoSigma"][2]["count"], 1)
            self.assertEqual(result["sensitivity"][1]["qualityWithinOneSigma"], 1)
            with self.assertRaisesRegex(ValueError, "selection"):
                k.report(str(archive), {**reference, "accepted": 6})
            archive.write_bytes((data + row("GEM")).encode())
            with self.assertRaisesRegex(ValueError, "SHA-256"):
                k.report(str(archive), reference)

    def test_invalid_metadata_and_measurements(self):
        labels, units = kinematic_columns()
        for i in (8, 10, 18, 62, 81, 84):
            broken = units.copy()
            broken[i] = "?"
            with self.subTest(column=i), self.assertRaises(ValueError):
                k.decoder(labels, broken)
        decode = k.decoder(labels, units)
        for i, value in [(11, "nan"), (18, -1), (62, "inf"), (84, 0)]:
            with self.subTest(field=i), self.assertRaises(ValueError):
                decode(measurement(**{str(i): value}).split(";"), 58.669, -2)

    def test_drift_and_residuals(self):
        decode = k.decoder(*kinematic_columns())
        obs = decode(measurement(**{"11": 65.699, "13": 37.303}).split(";"), 58.669, -2)
        self.assertAlmostEqual(obs.longitude_residual, math.cos(math.radians(38.303)))
        self.assertAlmostEqual(obs.latitude_residual, -1)
        self.assertAlmostEqual(obs.speed_residual, 0)
        with self.assertRaisesRegex(ValueError, "nine-day"):
            k.analyze([replace(obs, delta_deg=x) for x in (k.HALF_WINDOW, -k.HALF_WINDOW)])
        self.assertEqual(k.pearson([1, 2, 3], [0, -2, -4]), -1)
        self.assertIsNone(k.pearson([1, 1], [2, 3]))

    def test_archived_report(self):
        summary = json.loads(k.REFERENCE.read_text(encoding="utf-8"))
        result = json.loads(k.REFERENCE.with_name("kinematics.json").read_text(encoding="utf-8"))
        self.assertEqual(result["source"], summary["sources"][0])
        self.assertEqual(result["referenceLongitudeDeg"], k.REFERENCE_DEG)
        self.assertEqual(result["exclusiveHalfWindowDeg"], k.HALF_WINDOW)
        self.assertEqual(result["sigmaLimit"], k.SIGMA_LIMIT)
        self.assertEqual(result["all"]["count"], summary["accepted"])
        self.assertEqual(result["nineDayWindow"]["count"], 8688)
        self.assertEqual(result["quality"], {"count": 3202, "medianResidualKmS": 0.197676,
                                              "scaledMadKmS": 0.813797})
        self.assertEqual(sum(r["count"] for r in result["qualityByAbsoluteMagnitude"]), 3202)
        self.assertEqual(result["qualityByStations"][-1]["count"], 1441)
        self.assertEqual(result["qualityByPositiveVgeoSigma"][-1]["count"], 1051)
        self.assertAlmostEqual(result["qualitySpeedResidualPearson"]["latitudeResidual"], -0.396102)
        self.assertEqual(result["adoptedSigmaKmS"], 0.8)
        self.assertEqual([r["qualityOutsideLimit"] for r in result["sensitivity"]], [107, 41, 17])
        for row in result["sensitivity"]:
            margin = row["sigmaKmS"] * k.SIGMA_LIMIT
            self.assertAlmostEqual(row["seasonalMinKmS"], k.mean_speed(k.END - k.REFERENCE_DEG) - margin, 6)
            self.assertAlmostEqual(row["seasonalMaxKmS"], k.mean_speed(k.START - k.REFERENCE_DEG) + margin, 6)


if __name__ == "__main__":
    unittest.main()
