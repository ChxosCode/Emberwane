"""PER v1. Keep fitting and comparisons separate, even for the reference year."""
import bisect
import math
import statistics

# The absolute scale is from Vida et al., not a maximum from the later CSV release.
PEAK = 0.0305
PUBLISHED_LONGITUDE = 140.4
MIN_MG = 0.022
CAP_MG = 1_000_000
INDEX = 1.8
ALT_INDEX = 1.75
SECONDARY = {"massMg": 0.3, "flux": 0.00468}
THRESHOLDS = (0.022, 0.05, 0.1, 0.2, 0.3, 1, 10, 100, 1000)
TRAINING = (2022, 2023, 2024)
GRID = tuple(i / 4 for i in range(124 * 4, 146 * 4 + 1))
# ephemerisAt at 00 UTC, July 17 and August 25, 2026. Checked in Vitest.
START, END = 114.0946254239334, 151.46510985569813


def mass_flux(threshold, index=INDEX, cap=CAP_MG):
    """Integrate the bounded differential power law over remaining mass."""
    if not (MIN_MG <= threshold <= cap and index > 1 and cap > MIN_MG):
        raise ValueError("invalid mass threshold, index or cap")
    q = 1 - index
    return PEAK * ((threshold ** q - cap ** q) / (MIN_MG ** q - cap ** q))


def resample(samples):
    """Interpolate only bracketed centers. Record wide gaps as missing data."""
    centers = [row[0] for row in samples]
    result = []
    for longitude in GRID:
        i = bisect.bisect_left(centers, longitude)
        if i < len(centers) and centers[i] == longitude:
            result.append(samples[i][1])
        elif i == 0 or i == len(centers) or centers[i] - centers[i - 1] > 1:
            result.append(None)
        else:
            x, y = samples[i - 1][:2]
            t = (longitude - x) / (centers[i] - x)
            result.append((1 - t) * y + t * samples[i][1])
    return result


def season(table):
    # Only the small change of *mass threshold* is estimated here. A change
    # of the assumed population index in the original survey would need
    # the station-level analysis. Do not apply another diurnal correction.
    limit_mg = table.mass_limit_kg * 1e6
    factor = (MIN_MG / limit_mg) ** (1 - table.mass_index)
    samples = [(x, y * factor, lo * factor, hi * factor) for x, y, lo, hi in table.samples]
    grid = resample(samples)
    peak = max((f for f in grid if f is not None), default=0)
    if peak <= 0:
        raise ValueError("no positive peak on the common grid")
    return {
        "samples": samples, "limitMg": limit_mg, "factor": factor,
        "maximum": max(samples, key=lambda sample: sample[1]),
        "grid": grid, "normalized": [f / peak if f is not None else None for f in grid],
        "gaps": [(a[0], b[0]) for a, b in zip(samples, samples[1:]) if b[0] - a[0] > 1],
    }


def fit(training):
    """Accept only the three training seasons. Work at full precision."""
    if set(training) != set(TRAINING):
        raise ValueError("annual profile requires exactly 2022–2024")
    medians = []
    for i, x in enumerate(GRID):
        supported = [season["normalized"][i] for season in training.values()
                     if season["normalized"][i] is not None]
        if len(supported) < 2:
            raise ValueError(f"fewer than two seasons support {x} degrees")
        medians.append(statistics.median(supported))
    # Preserve the two measured end values. The synthetic shoulders must
    # not influence the shape or normalization in the measured region.
    smooth = [medians[0]] + [(a + 2*b + c) / 4 for a, b, c in
                            zip(medians, medians[1:], medians[2:])] + [medians[-1]]
    maximum = max(smooth)
    if maximum <= 0:
        raise ValueError("training seasons have no common signal")
    annual = [PEAK * y / maximum for y in smooth]
    return medians, annual


def comparison(annual, other):
    # No fitting, phase shift or renormalization of the prediction here.
    pairs = [(x, y, z) for x, y, z in zip(GRID, annual, other["grid"]) if z is not None]
    observed = max(pairs, key=lambda p: p[2])
    return {
        "nodes": len(pairs), "peak": [observed[0], observed[2]],
        "absoluteMae": statistics.mean(abs(y-z) for _, y, z in pairs),
        "normalizedMae": statistics.mean(abs(y/PEAK-z/observed[2]) for _, y, z in pairs),
        "rmse": math.sqrt(statistics.mean((y-z)**2 for _, y, z in pairs)),
    }


def analyze(tables):
    training = {y: season(tables[y]) for y in TRAINING}
    medians, annual = fit(training)
    # Assess the locked curve, including the 2021 outburst, only after fitting.
    years = {str(y): training[y] if y in training else season(tables[y]) for y in sorted(tables)}
    peak = max(zip(GRID, annual), key=lambda p: p[1])
    nodes = [(START, 0)] + [(x, round(y, 8)) for x, y in zip(GRID, annual)] + [(END, 0)]
    # Separate diagnostic. The alternate mass-law comparison below keeps
    # the absolute scale fixed, isolating the effect of changing only s.
    archive_peak = statistics.median(max(f for f in year["grid"] if f is not None)
                                     for year in training.values())
    mass = [{"thresholdMg": m, "primary": mass_flux(m), "alternate": mass_flux(m, ALT_INDEX)}
            for m in THRESHOLDS]
    return {
        "years": years, "grid": GRID, "median": medians, "nodes": nodes,
        "peak": peak, "peakOffsetDeg": peak[0] - PUBLISHED_LONGITUDE,
        "validation": comparison(annual, years["2025"]),
        "archiveAlternative": {"peak": archive_peak, "index": ALT_INDEX,
                               "fluxAbove0.3Mg": archive_peak * mass_flux(0.3, ALT_INDEX) / PEAK},
        "mass": mass, "secondary": SECONDARY,
        "capSensitivity": {cap: [mass_flux(m, cap=cap) for m in THRESHOLDS]
                           for cap in (100_000, CAP_MG, 10_000_000)},
        "magnitudeScaled": PEAK / (10 ** ((INDEX - 1) / 2.5)) ** (6.5 - 3.95),
    }
