"""Offline negative cases for both releases of the GMN tables and the locked fit."""
from dataclasses import replace
from pathlib import Path
from tempfile import TemporaryDirectory
import shutil
import subprocess
import sys
import unittest
from xml.etree import ElementTree

from bake import ROOT, SOURCES, outputs, typescript
from calibration import GRID, TRAINING, analyze, fit, resample, season
from flux import read_flux, read_sources


class ImportTests(unittest.TestCase):
    def test_different_column_layouts_and_units(self):
        tables = read_sources(SOURCES)
        self.assertEqual(list(tables), list(range(2020, 2026)))
        self.assertFalse(tables[2020].diurnal)
        self.assertTrue(tables[2024].diurnal)
        self.assertEqual([len(t.samples) for t in tables.values()], [136, 155, 300, 376, 414, 208])
        for row, expected in [
            (tables[2020].samples[0], [123.39243996, 0.001181, 0.000903, 0.001517]),
            (tables[2024].samples[0], [122.82090139, 0.000659, 0.000479, 0.000888]),
        ]:
            for value, reference in zip(row, expected):
                self.assertAlmostEqual(value, reference, places=12)
        # The later file also carries an uncorrected value 0.705 in column four.
        self.assertAlmostEqual(season(tables[2020])["factor"], (0.022 / 0.0221)**-0.75)
        self.assertAlmostEqual(season(tables[2024])["factor"], 1)

    def test_rejects_ambiguous_or_corrupt_inputs(self):
        original = (SOURCES / "PER-2024.csv").read_text()
        for old, new in [
            ("= PER", "= GEM"), ("= 2.20e-08 kg", "= 2.20e-08 g"),
            ("Flux@+6.5M (met / 1000", "Flux@+6.5M (met / 100"),
            ("TAP-weighted Sol", "Mean Sol"), ("0.705,0.659", "0.705,NaN"),
            ("0.705,0.659", "0.705,-1"), ("0.659,0.479", "0.659,0.9"),
            ("Diurnal correction = True", "Diurnal correction = False"),
        ]:
            with self.subTest(field=old):
                self.assertIn(old, original)
                with self.assertRaises(ValueError):
                    read_flux(original.replace(old, new, 1).splitlines(), "PER")
        with self.assertRaisesRegex(ValueError, "boundary"):
            read_flux(original.splitlines()[:-1], "PER")
        with self.assertRaisesRegex(ValueError, "unexpected data"):
            read_flux(original.splitlines() + original.splitlines()[-2:], "PER")

    def test_clean_rebuild_and_non_destructive_verification(self):
        with TemporaryDirectory() as tmp:
            base = Path(tmp)
            tools = base / "tools/perseids"
            shutil.copytree(SOURCES, tools / "sources")
            for module in SOURCES.parent.glob("*.py"):
                shutil.copyfile(module, tools / module.name)

            def run(*args, ok=True):
                result = subprocess.run([sys.executable, "-B", str(tools / "bake.py"), *args],
                                        cwd=base, text=True, capture_output=True)
                self.assertEqual(result.returncode == 0, ok, result.stderr)
                return result.stderr

            run()
            paths = [path.relative_to(ROOT) for path in outputs(analyze(read_sources(SOURCES)))]
            for path in paths:
                self.assertEqual((base / path).read_bytes(), (ROOT / path).read_bytes(), path)
            run("--verify")
            target = base / "docs/perseids/activity.csv"
            target.write_bytes(b"stale data")
            self.assertIn("activity.csv", run("--verify", ok=False))
            self.assertEqual(target.read_bytes(), b"stale data")
            with (tools / "sources/PER-2021.csv").open("ab") as table:
                table.write(b"\n")
            self.assertIn("checksum mismatch for 2021", run(ok=False))
            self.assertEqual(target.read_bytes(), b"stale data")


class CalibrationTests(unittest.TestCase):
    def test_reference_outburst_and_holdout_cannot_change_fitted_profile(self):
        tables = read_sources(SOURCES)
        expected = analyze(tables)
        for year in (2020, 2021, 2025):
            samples = tables[year].samples
            disturbed = tuple((x, v*2, lo*2, hi*2) if x > 140 else (x,v,lo,hi)
                              for x,v,lo,hi in samples)
            actual = analyze({**tables, year: replace(tables[year], samples=disturbed)})
            self.assertNotEqual(expected["years"][str(year)], actual["years"][str(year)])
            self.assertEqual(typescript(expected), typescript(actual))
        self.assertNotEqual(expected["validation"], actual["validation"])

    def test_one_missing_bracket_allowed_but_never_fill_long_gaps(self):
        samples = [(124,1), (125,2), (126.25,3)]
        self.assertEqual(resample(samples)[:10], [1,1.25,1.5,1.75,2,None,None,None,None,3])
        training = {y: {"normalized": [0.5]*len(GRID)} for y in TRAINING}
        training[2022]["normalized"][5] = None
        training[2023]["normalized"][5] = 1
        median, values = fit(training)
        self.assertEqual(median[5],0.75)
        self.assertAlmostEqual(values[4]/values[5],0.5625/0.625)
        training[2024]["normalized"][5] = None
        with self.assertRaisesRegex(ValueError, "125.25"):
            fit(training)
        with self.assertRaisesRegex(ValueError,"exactly"):
            fit({**training, 2025:training[2023]})

    def test_deterministic_order_and_accessible_figures(self):
        tables = read_sources(SOURCES)
        expected = outputs(analyze(tables))
        self.assertEqual(expected, outputs(analyze(dict(reversed(list(tables.items()))))))
        for path, content in expected.items():
            if path.suffix == ".svg":
                root = ElementTree.fromstring(content)
                self.assertTrue(root.findtext("{*}title"))
                self.assertTrue(root.findtext("{*}desc"))
