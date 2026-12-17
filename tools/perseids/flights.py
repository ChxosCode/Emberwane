"""Fit PER v1 luminous heights from the three pinned training seasons only."""
import argparse
import json
import math
import runpy
import statistics as stats
from collections import Counter, defaultdict
from pathlib import Path

from calibration import CAP_MG, MIN_MG

ROOT = Path(__file__).resolve().parents[2]
DOCS = ROOT / "docs/perseids"
FIT = DOCS / "flight-fit.json"
PRESET = ROOT / "src/simulation/flights/perseidCalibration.ts"
read_table = runpy.run_path(str(ROOT / "docs/reference-flights.py"))["read_table"]
TRAINING = (2022, 2023, 2024)
EDGES = (-6, -4, -3, -2, -1, 0, 1, 2)
TOP = 119.99
REFERENCE_ANGLE = 50
MIN_ANGLE = 15
# Width of the central 80% for unit standard deviation in each sampler.
GAUSSIAN = 2 * stats.NormalDist().inv_cdf(0.9)
TRIANGLE = 2 * math.sqrt(6) * (1 - math.sqrt(0.2))


def sources():
    manifest = json.loads((DOCS / "flight-sources.json").read_text(encoding="utf-8"))
    if manifest["shower"] != "PER":
        raise ValueError("Expected PER trajectory metadata")
    training = sorted((s for s in manifest["files"] if s["role"] == "training"), key=lambda s: s["year"])
    if tuple(s["year"] for s in training) != TRAINING:
        raise ValueError("Expected the three PER training seasons")
    for s in training:
        if (s["file"] != f'traj_summary_monthly_{s["year"]}08.txt'
                or s["url"] != 'https://globalmeteornetwork.org/data/traj_summary_data/monthly/' + s["file"]):
            raise ValueError("Unexpected training archive name")
    return training


def read(directory, source):
    if source["role"] != "training" or source["year"] not in TRAINING:
        raise ValueError("Refusing to fit a non-training season")
    return read_archive(directory, source)


def read_archive(directory, source):
    """Use the identical base quality cuts and hash check for either cohort."""
    year = str(source["year"])
    seasons = {year: []}
    rejected = Counter()
    identity = read_table(str(directory / source["file"]), "PER", [year], seasons, rejected)
    if identity["sha256"] != source["sha256"]:
        raise ValueError("Source SHA-256 mismatch for " + source["file"])
    if not seasons[year]:
        raise ValueError("No qualifying Perseids for " + year)
    return seasons[year], dict(sorted(rejected.items()))


def representable(row):
    # Preserve the observed peak when a portion of the rising path is missing.
    mag, begin, peak, end, _, _, angle, _, _, residual = row
    if peak >= TOP:
        return None
    begin = min(begin, TOP)
    slant = math.log(math.sin(math.radians(REFERENCE_ANGLE)) /
                     math.sin(math.radians(max(MIN_ANGLE, angle))))
    return mag, slant, begin, end, (begin - peak) / (begin - end), residual


def centered(rows):
    """Remove the local mean within 0.25-mag bins before fitting slant and scatter."""
    groups = defaultdict(list)
    for mag, *values in rows:
        groups[math.floor(mag * 4)].append(values)
    for group in groups.values():
        means = list(map(stats.fmean, zip(*group)))
        for values in group:
            yield tuple(v - mean for v, mean in zip(values, means))


def slopes(rows):
    samples = list(centered(rows))
    xx = math.fsum(x * x for x, *_ in samples)
    if xx <= 0:
        raise ValueError("No entry-angle variation")
    return [math.fsum(r[0] * r[i] for r in samples) / xx for i in (1, 2, 3)]


def normalize(row, rates):
    mag, slant, begin, end, fraction, residual = row
    return (mag, begin - rates[0] * slant, end - rates[1] * slant,
            fraction - rates[2] * slant, residual)


def percentiles(values):
    q = stats.quantiles(values, n=10, method="inclusive")
    return [q[0], q[4], q[8]]


def sigma(values, factor=GAUSSIAN):
    low, _, high = percentiles(values)
    return (high - low) / factor


def scatter(rows):
    begin, end, fraction, residual = zip(*centered(rows))
    cross = math.fsum(x * y for x, y in zip(begin, end))
    norm = math.sqrt(math.fsum(x*x for x in begin) * math.fsum(y*y for y in end))
    return {
        "beginSigmaKm": sigma(begin), "endSigmaKm": sigma(end), "peakSigma": sigma(fraction),
        "endCorrelation": cross / norm if norm else 0.0,
        "magnitudeSigma": sigma(residual, TRIANGLE),
        "spanSigmaKm": sigma([x - y for x, y in zip(begin, end)]),
    }


def annual(rows):
    eligible = [r for r in rows if EDGES[0] <= r[0] < EDGES[-1] and r[6] >= MIN_ANGLE]
    training = [value for r in eligible if (value := representable(r)) is not None]
    # Keep high-onset censoring in the bright bin out of the common slope fit.
    rates = slopes([r for r in training if r[0] >= -4])
    corrected = [normalize(r, rates) for r in training]
    bins = []
    for low, high in zip(EDGES, EDGES[1:]):
        group = [r for r in corrected if low <= r[0] < high]
        if len(group) < 100:
            raise ValueError("Insufficient data for PER anchor at " + str(low))
        mag, begin, end, fraction, _ = map(stats.median, zip(*group))
        bins.append({"lowerMagnitude": low, "count": len(group),
                     "median": [mag, begin, end, fraction], "scatter": scatter(group)})
    return {"slopes": rates, "pooled": scatter([r for r in corrected if r[0] >= -4]),
            "bins": bins}


def fit(annual_stats):
    """Give each season equal weight, including in small magnitude bins."""
    def blend(rows):
        return [round(stats.fmean(col), 5) for col in zip(*rows)]

    if len(annual_stats) != len(TRAINING):
        raise ValueError("Missing PER training season")
    anchors, scatter_table = [], []
    fields = ("beginSigmaKm", "peakSigma", "endCorrelation")
    for bins in zip(*(year["bins"] for year in annual_stats)):
        anchors.append(blend([b["median"] + [b["scatter"]["endSigmaKm"]] for b in bins]))
        scatter_table.append(blend([[b["scatter"][key] for key in fields] for b in bins]))

    # Continue the two brightest medians to M=-6, with the nearest scatter.
    first, second = anchors[:2]
    weight = (-6 - first[0]) / (second[0] - first[0])
    begin, end, fraction = [round(x + weight * (y - x), 5)
                            for x, y in zip(first[1:4], second[1:4])]
    anchors.insert(0, [-6, min(begin, TOP), max(end, 60), min(fraction, 0.93), first[4]])
    # The few measurements at M >= +2 are diagnostics only.
    _, begin, end, _, width = anchors[-1]
    anchors.append([6.5, begin, round(begin - max(5, 0.6 * (begin - end)), 5), 0.5, width])
    slopes_fit = blend([y["slopes"] for y in annual_stats])
    pooled = {k: round(stats.fmean(y["pooled"][k] for y in annual_stats), 5)
              for k in fields + ("magnitudeSigma",)}
    return {"anchors": anchors, "anchorScatter": [scatter_table[0], *scatter_table, scatter_table[-1]],
            "beginSlopeKm": slopes_fit[0], "endSlopeKm": slopes_fit[1], "peakSlope": slopes_fit[2],
            **pooled}


def typescript(calibration):
    def array(key):
        return "\n".join("    " + json.dumps(row) + "," for row in calibration[key])

    return f"""// Generated by tools/perseids/flights.py from GMN August 2022–24 (CC BY 4.0).
// See docs/perseids/flights.md. The first and last anchors are assumptions.
import type {{ EmpiricalCalibration }} from '../showers/types'

export const perseidCalibration: EmpiricalCalibration = {{
  confidence: 'observational',
  description:
    'Observed Perseid profiles at constant speed. Faint and extreme events extrapolated.',
  massMg: [{MIN_MG}, {CAP_MG:_}],
  geocentricKmS: [55.35, 62.17],
  anchors: [
{array("anchors")}
  ],
  anchorScatter: [
{array("anchorScatter")}
  ],
  minHeightKm: 60,
  minBeginKm: 90,
  maxHeightKm: {TOP},
  onsetRolloffKm: 1,
  maxFlightKm: 1800,
  magnitudeSigma: {calibration["magnitudeSigma"]},
  magnitudeIntercept: 11.59,
  speedCoefficient: 8.75,
  massCoefficient: 2.25,
  slantReferenceDeg: {REFERENCE_ANGLE},
  minAngleDeg: {MIN_ANGLE},
  beginSlopeKm: {calibration["beginSlopeKm"]},
  endSlopeKm: {calibration["endSlopeKm"]},
  peakSlope: {calibration["peakSlope"]},
  beginSigmaKm: {calibration["beginSigmaKm"]},
  peakSigma: {calibration["peakSigma"]},
  endCorrelation: {calibration["endCorrelation"]},
}}
"""


def diagnostics(rows):
    """Report optical endpoints before any slant correction or upper-shell treatment."""
    clipped = [r for r in rows if r[1] > TOP > r[2]]
    return {
        "accepted": len(rows),
        "beginGe120": sum(r[1] >= 120 for r in rows),
        "peakOutside": sum(r[2] >= TOP for r in rows),
        "clipped": len(clipped),
        "medianOmittedKm": stats.median(r[1] - TOP for r in clipped) if clipped else None,
        "medianFShift": stats.median(representable(r)[4] - r[4] for r in clipped) if clipped else None,
        "fOutsideSampler": sum(not 0.1 <= r[4] <= 0.93 for r in rows),
        "p10MedianP90": [percentiles(col) for col in list(zip(*rows))[:8]] if len(rows) > 1 else [],
    }


def distributions(rows):
    def bins(index, edges):
        result = []
        for low, high in zip(edges, edges[1:]):
            selected = [r for r in rows if (low is None or low <= r[index])
                        and (high is None or r[index] < high)]
            result.append({"from": low, "toExclusive": high, **diagnostics(selected)})
        return result

    return {"all": diagnostics(rows),
            "byMagnitude": bins(0, (None, -6, -4, -2, 0, 2, 4, None)),
            "byAngle": bins(6, (0, 15, 30, 45, 60, None))}


def compare_scatter(target, others):
    """Mean absolute error over the six primary one-magnitude bins of one omitted season.

    Compare the raw scatter estimates before sampler truncation. Both alternatives
    already have magnitude-dependent end scatter. Test their implied span width too.
    """
    errors = defaultdict(list)
    for i in range(1, len(EDGES) - 1):
        observed = target["bins"][i]["scatter"]
        predicted = [year["bins"][i]["scatter"] for year in others]
        end = stats.fmean(b["endSigmaKm"] for b in predicted)
        for mode, data in (("pooled", [year["pooled"] for year in others]), ("byMagnitude", predicted)):
            begin, peak, corr = [stats.fmean(b[k] for b in data)
                                 for k in ("beginSigmaKm", "peakSigma", "endCorrelation")]
            span = math.sqrt(begin**2 + end**2 - 2 * begin * end * corr)
            for key, estimate in (("beginSigmaKm", begin), ("peakSigma", peak),
                                  ("endCorrelation", corr), ("spanSigmaKm", span)):
                errors[mode, key].append(abs(estimate - observed[key]))
    return {mode: {key: round(stats.fmean(values), 6) for (m, key), values in errors.items() if m == mode}
            for mode in ("pooled", "byMagnitude")}


def rounded(value):
    if isinstance(value, float):
        return round(value, 9)
    if isinstance(value, list):
        return [rounded(v) for v in value]
    if isinstance(value, dict):
        return {k: rounded(v) for k, v in value.items()}
    return value


def summarize(directory, training):
    seasons, combined = [], []
    for source in training:
        rows, rejected = read(directory, source)
        seasons.append({"source": source, "rejected": rejected, "observed": distributions(rows),
                        "normalized": annual(rows)})
        combined.extend(rows)
    return rounded(seasons), rounded(distributions(combined))


def report(seasons, combined, training):
    if [item["source"] for item in seasons] != training:
        raise ValueError("Training sources differ from manifest")
    measurements = [item["normalized"] for item in seasons]
    accepted = sum(item["observed"]["all"]["accepted"] for item in seasons)
    if combined["all"]["accepted"] != accepted:
        raise ValueError("Inconsistent accepted counts")
    for item in measurements:
        if [b["lowerMagnitude"] for b in item["bins"]] != list(EDGES[:-1]):
            raise ValueError("Incorrect fit bins")
    return {
        "shower": "PER",
        "calibrationVersion": 1,
        "credit": "Global Meteor Network, CC BY 4.0, filtered and summarized by Emberwane",
        "accepted": accepted,
        "ceilingKm": TOP,
        "slantReferenceDeg": REFERENCE_ANGLE,
        "minimumFitAngleDeg": MIN_ANGLE,
        "observedColumns": ["absoluteMagnitude", "beginKm", "peakKm", "endKm", "heightFraction",
                            "durationS", "angleDeg", "initialKmS"],
        "normalizedMedianColumns": ["absoluteMagnitude", "beginKm", "endKm", "heightFraction"],
        "slopeColumns": ["beginKm", "endKm", "heightFraction"],
        "seasons": seasons,
        "combinedObserved": combined,
        "scatterMeanAbsoluteErrorByOmittedSeason": {
            str(year): compare_scatter(measurements[i], measurements[:i] + measurements[i+1:])
            for i, year in enumerate(TRAINING)
        },
        "calibration": fit(measurements),
    }


def build(directory, verify):
    training = sources()
    if directory is None:
        if not verify:
            raise ValueError("Provide --archive-dir to regenerate the flight model")
        archive = json.loads(FIT.read_text(encoding="utf-8"))
        seasons, combined = archive["seasons"], archive["combinedObserved"]
    else:
        seasons, combined = summarize(directory, training)
    result = report(seasons, combined, training)
    outputs = {
        FIT: json.dumps(result, indent=2, allow_nan=False) + "\n",
        PRESET: typescript(result["calibration"]),
    }
    for path, content in outputs.items():
        if verify:
            if content.encode("utf-8") != path.read_bytes():
                raise ValueError("Stale output: " + path.name)
        elif not path.exists() or path.read_bytes() != content.encode("utf-8"):
            path.write_bytes(content.encode("utf-8"))
    return result["accepted"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive-dir", type=Path, help="Directory of pinned August training archives")
    parser.add_argument("--verify", action="store_true",
                        help="Check outputs without writing. Omit --archive-dir to use compact annual summaries.")
    args = parser.parse_args()
    try:
        total = build(args.archive_dir, args.verify)
    except (OSError, ValueError, KeyError, TypeError) as error:
        parser.error(str(error))
    print("Verified" if args.verify else "Generated", "PER empirical calibration from", total, "trajectories")


if __name__ == "__main__":
    main()
