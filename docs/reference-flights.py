"""Summarize observed GMN trajectories. Python 3.8+ standard library.

Supply local monthly trajectory files, explicit HTTPS URLs, or - for stdin.
Without flags, repeat the GEM 2020–22 report documented in flight-model.md.
Use --shower PER --years 2022 for the Perseid reference.
"""

import argparse
import hashlib
import json
import math
import re
import statistics
import sys
from collections import Counter, defaultdict
from contextlib import nullcontext
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import urlopen

GMN = "https://globalmeteornetwork.org/data/traj_summary_data/monthly/"
COLUMNS = "https://globalmeteornetwork.org/data/media/GMN_orbit_data_columns.pdf"
METRICS = ("magnitude", "beginKm", "peakKm", "endKm", "heightFraction",
           "durationS", "angleDeg", "initialKmS", "geocentricKmS")
# The second header row distinguishes the two IAU fields. Vavg is the
# ground-fixed *average* velocity. The geocentric measurement is Vgeo.
LABELS = (
    ("IAU", "code"), ("Beg in", "FOV"), ("End in", "FOV"), ("Qc", "deg"),
    ("Mass kg", "tau=0.7%"), ("Peak", "AbsMag"), ("HtBeg", "km"),
    ("Peak Ht", "km"), ("HtEnd", "km"), ("Duration", "sec"),
    ("Elev", "deg"), ("Vinit", "km/s"), ("Vgeo", "km/s"),
)
# Original column positions for headerless extracts in the same format.
POSITIONS = (4, -4, -3, -6, -7, -10, -19, -9, -13, -11, -29, -27, 15)


def source(name):
    if name == "-":
        return nullcontext(sys.stdin.buffer)
    if name.startswith("https://"):
        return urlopen(name, timeout=120)
    return open(name, "rb")


def columns(names, units):
    header = list(zip(names, units))
    for key in LABELS:
        if header.count(key) != 1:
            raise ValueError("Missing or ambiguous GMN column " + " ".join(key))
    return tuple(header.index(key) for key in LABELS)


def read_table(name, code, years, seasons, rejected, *, row_decoder=None):
    """Apply the same flight selection before any optional header-based analysis."""
    digest = hashlib.sha256()
    indices = POSITIONS
    names = None
    decode = None
    with source(name) as data:
        for raw in data:
            digest.update(raw)
            line = raw.decode("utf-8-sig").strip()
            if not line:
                continue
            if line.startswith("#"):
                fields = [part.strip() for part in line[1:].split(";")]
                if fields[0] == "Unique trajectory":
                    names = fields
                elif names and fields[0] == "identifier":
                    indices = columns(names, fields)
                    if row_decoder:
                        decode = row_decoder(names, fields)
                    names = None
                continue
            if names or (row_decoder and decode is None):
                raise ValueError("Incomplete GMN column header in " + name)
            if code not in line:
                continue
            f = [field.strip() for field in line.split(";")]
            year = f[0][:4]
            if len(f) <= indices[0] or f[indices[0]] != code or (years and year not in years):
                continue
            if not year.isdigit() or len(year) != 4 or len(f) < 80:
                rejected["malformed"] += 1
                continue
            try:
                if f[indices[1]] != "True" or f[indices[2]] != "True":
                    rejected["fieldOfView"] += 1
                    continue
                values = [float(f[i]) for i in indices[3:]]
                if not all(map(math.isfinite, values)):
                    raise ValueError("Nonfinite measurement")
            except (IndexError, ValueError):
                rejected["malformed"] += 1
                continue
            qc, kg, mag, begin, peak, end, duration, angle, speed, geo = values
            if qc < 15:
                rejected["convergence"] += 1
                continue
            if not (begin > peak > end > 0 and 0 < angle <= 90 and min(kg, duration, speed, geo) > 0):
                rejected["physical"] += 1
                continue
            if decode:
                seasons[year].append(decode(f, geo, mag))
                continue
            proxy = 11.59 - 8.75 * math.log10(speed) - 2.25 * math.log10(kg * 1000)
            seasons[year].append((mag, begin, peak, end, (begin - peak) / (begin - end),
                                  duration, angle, speed, geo, mag - proxy))
    filename = Path(urlsplit(name).path).name
    info = {"file": filename, "sha256": digest.hexdigest()}
    if name.startswith("https://"):
        info["url"] = name
    elif re.fullmatch(r"traj_summary_monthly_[0-9]{6}\.txt", filename):
        info["url"] = GMN + filename
    return info


def distribution(rows, percentiles=False):
    stats = {
        "count": len(rows),
        "beginAtOrAbove120Km": sum(row[1] >= 120 for row in rows),
        "peakAtOrAbove120Km": sum(row[2] >= 120 for row in rows),
    }
    if not rows:
        return stats
    measurements = dict(zip(METRICS, zip(*rows)))
    stats["median"] = {k: round(statistics.median(v), 6) for k, v in measurements.items()}
    if percentiles:
        for key, column in measurements.items():
            cuts = (statistics.quantiles(column, n=10, method="inclusive")
                    if len(column) > 1 else column)
            stats.setdefault("p10", {})[key] = round(cuts[0], 6)
            stats.setdefault("p90", {})[key] = round(cuts[-1], 6)
    return stats


def summary(code, seasons, rejected, sources):
    rows = [row for group in seasons.values() for row in group]
    bins = []
    edges = [-math.inf, -2, 0, 2, 4, math.inf]
    for lo, hi in zip(edges, edges[1:]):
        group = [row for row in rows if lo <= row[0] < hi]
        bins.append({"fromInclusive": lo if math.isfinite(lo) else None,
                     "toExclusive": hi if math.isfinite(hi) else None, **distribution(group)})
    return {
        "shower": code,
        "years": sorted(seasons),
        "sources": sources,
        "columns": COLUMNS,
        "credit": "Global Meteor Network, CC BY 4.0, filtered and summarized by Emberwane",
        "candidates": len(rows) + sum(rejected.values()),
        "accepted": len(rows),
        "rejected": sum(rejected.values()),
        "rejectedByReason": {key: rejected[key] for key in
                             ("malformed", "fieldOfView", "convergence", "physical")},
        "acceptedByYear": {year: len(seasons[year]) for year in sorted(seasons)},
        "overall": distribution(rows, percentiles=True),
        "byMagnitude": bins,
    }


def summarize(label, rows):
    if not rows:
        return
    print(f"{label:12} {len(rows):6}", *(f"{statistics.median(col):8.3f}" for col in zip(*rows)))


def report(label, rows, edges):
    if not rows:
        return
    print(f"\n{label}    count      mag    begin     peak      end        F  seconds    angle residual")
    summarize("All", rows)
    for low, high in zip(edges, edges[1:]):
        group = [row for row in rows if low <= row[0] < high]
        summarize(f"[{low}, {high})", group)
        if low == -2:
            summarize("  <30 deg", [row for row in group if row[6] < 30])
            summarize("  >=60 deg", [row for row in group if row[6] >= 60])
        if low == 0 and len(group) > 1:
            q = statistics.quantiles((r[-1] for r in group), n=10, method="inclusive")
            print(f"  Residual central 80% width {q[-1] - q[0]:.3f} mag")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--shower", type=str.upper, help="Exact IAU shower code (default GEM)")
    parser.add_argument("--years", help="Comma-separated UTC years")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--json", metavar="PATH", help="Write statistics and input hashes, or - for stdout")
    mode.add_argument("--verify", metavar="PATH", help="Compare with a previously generated JSON summary")
    parser.add_argument("files", nargs="+")
    args = parser.parse_args()
    code = args.shower or "GEM"
    if not re.fullmatch("[A-Z0-9]{3}", code):
        parser.error("Expected a three-character shower code")
    legacy = not (args.shower or args.years or args.json or args.verify)
    if args.years is not None and not re.fullmatch(r"[0-9]{4}(,[0-9]{4})*", args.years):
        parser.error("Expected comma-separated four-digit years")
    years = args.years.split(",") if args.years else (["2020", "2021", "2022"] if legacy else [])
    seasons = defaultdict(list, {year: [] for year in years})
    rejected = Counter()
    try:
        sources = [read_table(name, code, years, seasons, rejected) for name in args.files]
        if len({s["sha256"] for s in sources}) != len(sources):
            parser.error("Duplicate input table")
        if not any(seasons.values()):
            parser.error("No qualifying " + code + " observations" + (" from 2020–2022" if legacy else ""))
        if legacy:
            # Keep the original eight output columns and pooled training seasons.
            rows = {y: [r[:7] + (r[-1],) for r in group] for y, group in seasons.items()}
            print("Accepted by year", {year: len(group) for year, group in rows.items()})
            report("2020–21", rows["2020"] + rows["2021"], [-20, -2, 0, 2, 4, math.inf])
            report("2022", rows["2022"], [-10, -2, 0, 2, 4])
            return
        result = summary(code, seasons, rejected, sources)
        if args.verify:
            if json.loads(Path(args.verify).read_text(encoding="utf-8")) != result:
                parser.error("Trajectory source or statistics differ from " + args.verify)
            print("Verified", result["accepted"], code, "trajectories")
        elif args.json and args.json != "-":
            Path(args.json).write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
        else:
            print(json.dumps(result, indent=2))
    except (OSError, ValueError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
