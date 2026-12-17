"""Reduce the GMN archives to matched, diagnostic-only inputs for the numerical survey."""
import argparse
import json
import statistics
from pathlib import Path

from flights import DOCS, read, sources
from holdout import cohort

SUMMARY = DOCS / "physical-observations.json"


def groups(rows):
    """Preserve measured center and spread, independent of the trajectory solvers."""
    for lo in (-4, -2, 0):
        for angle in (15, 30, 45, 60):
            upper = angle + 15 if angle < 60 else 91
            sample = [r for r in rows if lo <= r[0] < lo + 2 and angle <= r[6] < upper
                      and 55.35 <= r[8] <= 62.17 and r[2] < 119.99]
            if not sample:
                continue
            mag, _, heights, _, _, durations, angles, speeds, _ = zip(*(r[:9] for r in sample))
            cuts = (statistics.quantiles(heights, n=10, method="inclusive")
                    if len(sample) > 1 else heights)
            yield {"fromMag": lo, "fromDeg": angle, "n": len(sample),
                   "magnitude": round(statistics.median(mag), 6),
                   "initialKmS": round(statistics.median(speeds), 6),
                   "elevationDeg": round(statistics.median(angles), 6),
                   "peakKm": [round(x, 6) for x in (cuts[0], statistics.median(heights), cuts[-1])],
                   "durationMs": round(statistics.median(durations) * 1000, 3)}


def summary(directory):
    def season(source, rows):
        return {"year": source["year"], "sha256": source["sha256"],
                "accepted": len(rows), "groups": list(groups(rows))}

    seasons = [season(s, read(directory, s)[0]) for s in sources()]
    # 2025 was already evaluated in 8B.3. No model parameters are fitted here.
    last = cohort(directory)
    seasons.append(season(last["source"], last["rows"]))
    return {"credit": "Global Meteor Network, CC BY 4.0, summarized by Emberwane",
            "manifest": "flight-sources.json", "seasons": seasons}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive-dir", type=Path, required=True)
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    try:
        result = summary(args.archive_dir)
        data = (json.dumps(result, indent=2, allow_nan=False) + "\n").encode()
        if args.verify:
            if SUMMARY.read_bytes() != data:
                parser.error("GMN comparison differs from " + str(SUMMARY))
        else:
            SUMMARY.write_bytes(data)
        print("Verified" if args.verify else "Wrote", SUMMARY.name,
              sum(len(s["groups"]) for s in result["seasons"]), "groups")
    except (OSError, ValueError, KeyError, TypeError) as error:
        parser.error(str(error))
