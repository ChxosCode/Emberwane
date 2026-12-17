"""Offline checks for training selection, fitted heights and calibration generation."""
import hashlib
import json
import math
import statistics
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import flights as f
import holdout
from test_trajectories import header, row


def observation(mag, begin, end, fraction, angle, residual=0):
    peak = begin - fraction * (begin - end)
    return (mag, begin, peak, end, fraction, 0.35, angle, 60, 59, residual)


def synthetic():
    # Independent, balanced slant and scatter, with distinct intercepts for each bin.
    for low in f.EDGES[:-1]:
        for angle in (30, 50, 70):
            slant = math.log(math.sin(math.radians(50)) / math.sin(math.radians(angle)))
            for j in range(41):
                noise = (j - 20) / 20
                yield observation(low + 0.5, 108 + 4 * slant + noise, 94 + low + 5 * slant - noise,
                                  0.61 - 0.05 * slant, angle, residual=noise / 3)


class FlightCalibrationTests(unittest.TestCase):
    def test_pinned_selection_and_header_validation(self):
        with TemporaryDirectory() as tmp:
            data = header() + row(**{"17": 58.9}) + row("GEM") + row(year=2023) + row(**{"82": False})
            source = {**f.sources()[0], "sha256": hashlib.sha256(data.encode()).hexdigest()}
            path = Path(tmp) / source["file"]
            path.write_bytes(data.encode())
            rows, rejected = f.read(Path(tmp), source)
            self.assertEqual(len(rows), 1)
            self.assertEqual(rejected, {"fieldOfView": 1})
            self.assertEqual(rows[0][8], 58.9)
            path.write_bytes(data.encode() + b"\n")
            with self.assertRaisesRegex(ValueError, "SHA-256"):
                f.read(Path(tmp), source)
            path.write_bytes(data.replace("HtBeg", "Height").encode())
            with self.assertRaisesRegex(ValueError, "HtBeg"):
                f.read(Path(tmp), source)

    def test_training_only(self):
        train = f.sources()
        self.assertEqual([x["year"] for x in train], [2022, 2023, 2024])
        # Changing allocation must fail before any attempt to open the file.
        for invalid in ({"year": 2025}, {"role": "validation"}):
            with self.assertRaisesRegex(ValueError, "non-training"):
                f.read(Path("missing"), {**train[0], **invalid})
        with self.assertRaisesRegex(ValueError, "training season"):
            f.fit([{}] * 4)

    def test_validation_archive_is_separate_and_hash_checked(self):
        with TemporaryDirectory() as tmp, patch.object(holdout, "DOCS", Path(tmp)):
            directory = Path(tmp)
            manifest = directory / "flight-sources.json"
            data = (header() + row(year=2025, **{"17": 58.9}) + row(year=2024)).encode()
            source = {"role": "validation", "year": 2025, "file": "traj_summary_monthly_202508.txt",
                      "sha256": hashlib.sha256(data).hexdigest()}
            manifest.write_text(json.dumps({"files": [source]}))
            path = directory / source["file"]
            path.write_bytes(data)
            rows = holdout.cohort(directory)["rows"]
            self.assertEqual(len(rows), 1)
            self.assertEqual(rows[0][8], 58.9)
            path.write_bytes(data + b"\n")
            with self.assertRaisesRegex(ValueError, "SHA-256"):
                holdout.cohort(directory)
            source["sha256"] = f.sources()[0]["sha256"]
            manifest.write_text(json.dumps({"files": [source]}))
            with self.assertRaisesRegex(ValueError, "independent"):
                holdout.cohort(directory)

    def test_boundary_preserves_peak_height(self):
        raw = observation(-4, 125, 85, 0.8, 50)
        _, slant, begin, end, fraction, _ = f.representable(raw)
        self.assertEqual(slant, 0)
        self.assertEqual(begin, 119.99)
        self.assertLess(fraction, raw[4])
        self.assertAlmostEqual(begin - (begin - end) * fraction, raw[2])
        self.assertIsNone(f.representable(observation(-5, 125, 105, 0.2, 50)))

    def test_angle_normalization_detrending_and_quality(self):
        rows = list(synthetic())
        annual = f.annual(rows)
        for rate, expected in zip(annual["slopes"], (4, 5, -0.05)):
            self.assertAlmostEqual(rate, expected)
        for b in annual["bins"]:
            self.assertAlmostEqual(b["median"][1], 108)
            self.assertAlmostEqual(b["median"][2], 94 + b["lowerMagnitude"])
            self.assertAlmostEqual(b["median"][3], 0.61)
            self.assertAlmostEqual(b["scatter"]["endCorrelation"], -1)
            self.assertAlmostEqual(b["scatter"]["peakSigma"], 0)
        self.assertAlmostEqual(annual["pooled"]["magnitudeSigma"], (1.6 / 3) / f.TRIANGLE)
        extras = [observation(2, 112, 105, 0.3, 45), observation(-3, 115, 90, 0.7, 10),
                  observation(-5, 125, 105, 0.2, 50), observation(-7, 114, 85, 0.6, 30)]
        self.assertEqual(annual, f.annual(rows + extras))
        with self.assertRaisesRegex(ValueError, "Insufficient"):
            f.annual(rows[100:])
        with self.assertRaisesRegex(ValueError, "variation"):
            f.annual([r for r in rows if r[6] == 50])

    def test_frozen_training_report(self):
        self.assertEqual(f.build(None, verify=True), 63790)
        data = json.loads(f.FIT.read_text(encoding="utf-8"))
        combined = data["combinedObserved"]
        self.assertEqual(combined["all"]["peakOutside"], 1)
        self.assertEqual(combined["all"]["beginGe120"], 1492)
        self.assertEqual([r["accepted"] for r in combined["byMagnitude"]],
                         [63, 1155, 14201, 39226, 9074, 71, 0])
        self.assertEqual(sum(r["accepted"] for r in combined["byAngle"]), 63790)
        for errors in data["scatterMeanAbsoluteErrorByOmittedSeason"].values():
            for k, pooled in errors["pooled"].items():
                self.assertLess(errors["byMagnitude"][k], pooled, k)
        model = data["calibration"]
        self.assertEqual(len(model["anchors"]), len(model["anchorScatter"]))
        for i, anchor in enumerate(model["anchors"][1:-1]):
            median = [year["normalized"]["bins"][i]["median"] for year in data["seasons"]]
            self.assertEqual(anchor[:4], [round(statistics.mean(col), 5) for col in zip(*median)])
        self.assertEqual(model["anchors"][0][0], -6)
        _, begin, end, _, width = model["anchors"][-2]
        faint = model["anchors"][-1]
        self.assertEqual(faint, [6.5, begin, round(begin - 0.6 * (begin - end), 5), 0.5, width])
        self.assertEqual(model["anchorScatter"][-1], model["anchorScatter"][-2])

    def test_verification_never_writes(self):
        with TemporaryDirectory() as tmp, patch.object(f, "PRESET", Path(tmp) / "changed.ts"):
            f.PRESET.write_text("stale", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "Stale output"):
                f.build(None, verify=True)
            self.assertEqual(f.PRESET.read_text(encoding="utf-8"), "stale")
            with self.assertRaisesRegex(ValueError, "archive-dir"):
                f.build(None, verify=False)


if __name__ == "__main__":
    unittest.main()
