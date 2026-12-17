"""Compare PER v1 with the pinned August 2022 GMN trajectory archive."""
import argparse
import json
import math
import runpy
import statistics
from collections import Counter
from dataclasses import dataclass
from pathlib import Path

from calibration import END, START

DOCS = Path(__file__).resolve().parents[2] / "docs"
REFERENCE = DOCS / "perseids/trajectories.json"
# Use the 8B.1 importer and its exact quality cuts on the same source bytes.
read_table = runpy.run_path(str(DOCS / "reference-flights.py"))["read_table"]
REFERENCE_DEG = 140.1
HALF_WINDOW = 4.5 * 0.986
SIGMA_LIMIT = 4


@dataclass(frozen=True)
class Observation:
    delta_deg: float
    speed_residual: float
    longitude_residual: float
    latitude_residual: float
    speed_sigma: float
    stations: int
    magnitude: float
    high_quality: bool


def wrap(degrees):
    return (degrees + 180) % 360 - 180


def mean_speed(delta_deg):
    return 58.680 - 0.011 * delta_deg


def decoder(names, units):
    """Bind each reported uncertainty to the adjacent measurement, including units."""
    header = list(zip(names, units))

    def index(name, unit, sigma=False):
        if header.count((name, unit)) != 1:
            raise ValueError("Missing or ambiguous GMN column " + name)
        i = header.index((name, unit))
        if sigma and (i + 1 == len(header) or header[i + 1] != ("+/-", "sigma")):
            raise ValueError("Missing adjacent sigma for " + name)
        return i

    solar = index("Sol lon", "deg")
    longitude, latitude = index("LAMgeo", "deg"), index("BETgeo", "deg")
    ra, dec = index("RAgeo", "deg", True), index("DECgeo", "deg", True)
    geo, average = index("Vgeo", "km/s", True), index("Vavg", "km/s", True)
    fit, stations = index("MedianFitErr", "arcsec"), index("Num", "stat")

    def decode(fields, speed, magnitude):
        if len(fields) != len(header):
            raise ValueError("Wrong number of GMN fields")
        sol, lon, lat, declination, sr, sd, sg, sa = (
            float(fields[i]) for i in (solar, longitude, latitude, dec, ra+1, dec+1, geo+1, average+1)
        )
        count = int(fields[stations])
        if (not all(map(math.isfinite, (sol, lon, lat, declination, sr, sd, sg, sa)))
                or min(sr, sd, sg, sa) < 0 or max(abs(declination), abs(lat)) > 90 or count < 2):
            raise ValueError("Invalid GMN kinematics")
        # Four accepted PER trajectories have no finite fit error. Retain
        # them in the reference sample but exclude them from the tighter cut.
        error = float(fields[fit])
        angular_sigma = math.hypot(sr * math.cos(math.radians(declination)), sd)
        quality = 0 <= error <= 60 and sa <= 1 and angular_sigma <= 0.25

        # Moorhead et al., Table 1. Project the wrapped longitude residual
        # onto the local parallel at the drifting ecliptic latitude.
        delta = wrap(sol - REFERENCE_DEG)
        beta = 38.362 - 0.059 * delta
        east = wrap(lon - sol - 283.531 - 0.068 * delta) * math.cos(math.radians(beta))
        return Observation(delta, speed - mean_speed(delta), east, lat - beta, sg,
                           count, magnitude, quality)

    return decode


def dispersion(rows):
    if not rows:
        return {"count": 0}
    residuals = [row.speed_residual for row in rows]
    center = statistics.median(residuals)
    mad = statistics.median(abs(v - center) for v in residuals)
    return {"count": len(rows), "medianResidualKmS": round(center, 6),
            "scaledMadKmS": round(1.4826 * mad, 6)}


def pearson(xs, ys):
    # statistics.correlation requires Python 3.10. Support 3.9 as in 8B.1.
    mx, my = statistics.mean(xs), statistics.mean(ys)
    sx = math.fsum((x - mx)**2 for x in xs)
    sy = math.fsum((y - my)**2 for y in ys)
    if not sx or not sy:
        return None
    cross = math.fsum((x - mx) * (y - my) for x, y in zip(xs, ys))
    return round(cross / math.sqrt(sx * sy), 6)


def analyze(rows):
    window = [r for r in rows if abs(r.delta_deg) < HALF_WINDOW]
    quality = [r for r in window if r.high_quality]
    if not quality:
        raise ValueError("No high-quality Perseids in the nine-day window")
    speeds = [r.speed_residual for r in quality]
    low, high = sorted(mean_speed(x - REFERENCE_DEG) for x in (START, END))
    return {
        "all": dispersion(rows),
        "nineDayWindow": dispersion(window),
        "quality": dispersion(quality),
        # Rounded zeros cannot establish exceptional precision.
        "qualityWithZeroVgeoSigma": sum(r.speed_sigma == 0 for r in quality),
        "qualityByPositiveVgeoSigma": [
            {"maximumKmS": limit, **dispersion([r for r in quality if 0 < r.speed_sigma <= limit])}
            for limit in (1, 0.5, 0.2, 0.1, 0.05)
        ],
        "qualityByStations": [
            {"minimum": n, **dispersion([r for r in quality if r.stations >= n])}
            for n in (2, 3, 4)
        ],
        "qualityByAbsoluteMagnitude": [
            {"fromInclusive": lo, "toExclusive": hi,
             **dispersion([r for r in quality if (lo is None or lo <= r.magnitude)
                           and (hi is None or r.magnitude < hi)])}
            for lo, hi in ((None, -2), (-2, 0), (0, 2), (2, None))
        ],
        "qualitySpeedResidualPearson": {
            "localLongitudeResidual": pearson(speeds, [r.longitude_residual for r in quality]),
            "latitudeResidual": pearson(speeds, [r.latitude_residual for r in quality]),
            "absoluteMagnitude": pearson(speeds, [r.magnitude for r in quality]),
        },
        # Evaluate deviations about the published mean, without recentering
        # on the 2022 sample or discarding outlying measurements.
        "adoptedSigmaKmS": 0.8,
        "sigmaLimit": SIGMA_LIMIT,
        "sensitivity": [
            {"sigmaKmS": sigma,
             "seasonalMinKmS": round(low - SIGMA_LIMIT * sigma, 6),
             "seasonalMaxKmS": round(high + SIGMA_LIMIT * sigma, 6),
             "qualityWithinOneSigma": sum(abs(v) <= sigma for v in speeds),
             "qualityOutsideLimit": sum(abs(v) > SIGMA_LIMIT * sigma for v in speeds)}
            for sigma in (0.6, 0.8, 1)
        ],
    }


def report(name, reference):
    seasons = {"2022": []}
    rejected = Counter(dict.fromkeys(reference["rejectedByReason"], 0))
    source = read_table(name, "PER", ["2022"], seasons, rejected, row_decoder=decoder)
    if source["sha256"] != reference["sources"][0]["sha256"]:
        raise ValueError("GMN archive SHA-256 differs from the 8B.1 reference")
    if len(seasons["2022"]) != reference["accepted"] or rejected != reference["rejectedByReason"]:
        raise ValueError("GMN selection differs from the 8B.1 reference")
    return {
        "shower": "PER",
        "source": reference["sources"][0],
        "credit": reference["credit"],
        "columns": reference["columns"],
        "driftReference": "https://arxiv.org/pdf/2205.15423#page=8",
        "referenceLongitudeDeg": REFERENCE_DEG,
        "exclusiveHalfWindowDeg": round(HALF_WINDOW, 3),
        **analyze(seasons["2022"]),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--json", type=Path, help="Write JSON here instead of stdout")
    mode.add_argument("--verify", type=Path, help="Check an archived report without rewriting it")
    parser.add_argument("archive", help="Local path to traj_summary_monthly_202208.txt")
    args = parser.parse_args()
    try:
        result = report(args.archive, json.loads(REFERENCE.read_text(encoding="utf-8")))
        if args.verify:
            if json.loads(args.verify.read_text(encoding="utf-8")) != result:
                parser.error("Perseid kinematics differ from " + str(args.verify))
            print("Verified", result["all"]["count"], "Perseids and",
                  result["quality"]["count"], "high-quality measurements")
        elif args.json:
            args.json.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n", encoding="utf-8")
        else:
            print(json.dumps(result, indent=2, allow_nan=False))
    except (OSError, ValueError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
