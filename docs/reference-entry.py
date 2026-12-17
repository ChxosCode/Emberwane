"""Independent vertical-entry fixtures for the 3A solver (Python 3.8+, offline).

Run python3 docs/reference-entry.py from the project root. Use a radial entry
at the equator, so the decrease in altitude is exactly the distance flown.
Pass --perseids for the 0.022 mg, 60 km/s JSON verification case.
The coefficients use the convention in Borovička et al. (2020), eqs. 6–7,
https://doi.org/10.3847/1538-3881/ab9608. All quantities below use SI.
"""

import json
import sys
from math import exp, expm1, factorial, fsum, log, log1p, pi, sqrt


PERSEIDS = __name__ == "__main__" and sys.argv[1:] == ["--perseids"]
ALTITUDE = 120_000
SPEED, MASS = (60_000, 2.2e-8) if PERSEIDS else (35_600, 1e-6)
BULK_DENSITY = 2_000
GAMMA = 1
SIGMA = 1e-8  # 0.01 s²/km²
SCALE_HEIGHT = 6_000
AIR_AT_ENTRY = 5.6e-7 * exp((100_000 - ALTITUDE) / SCALE_HEIGHT)

# Compute the initial cross section directly from the radius.
RADIUS = (3 * MASS / (4 * pi * BULK_DENSITY)) ** (1 / 3)
B = MASS / (GAMMA * pi * RADIUS**2)
K = SIGMA * SPEED**2 / 6


def column(u):
    # Use u = log(v0/v) as the independent variable. The drag/ablation
    # invariant gives (m/m0)^(1/3) = exp(K (exp(-2u) - 1)). Thus the
    # encountered column C = integral(rho ds) satisfies dC/du = B (m/m0)^(1/3).
    # Integrate the exponential series term by term. The faster PER case
    # has K = 6 and needs more terms than the original GEM case.
    terms = (K**n / factorial(n) * (-expm1(-2 * n * u)) / (2 * n)
             for n in range(1, 49 if PERSEIDS else 33))
    return B * exp(-K) * (u + fsum(terms))


def u_at_height(height):
    target = AIR_AT_ENTRY * SCALE_HEIGHT * expm1((ALTITUDE - height) / SCALE_HEIGHT)
    # B exp(-K) <= dC/du <= B
    lo, hi = target / B, target * exp(K) / B
    for _ in range(56):
        mid = (lo + hi) / 2
        if column(mid) < target:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


def elapsed(u, panels):
    # dt = dC / (rho v). The change of variable resolves the rapid
    # density variation near entry. Integrate time by Simpson quadrature.
    scale = AIR_AT_ENTRY * SCALE_HEIGHT / B
    dx = log1p(u / scale) / panels

    def slope(i):
        w = scale * expm1(i * dx)
        density = AIR_AT_ENTRY + column(w) / SCALE_HEIGHT
        return B * exp(K * expm1(-2 * w) + w) * (scale + w) / (density * SPEED)

    terms = ((4 if i % 2 else 2) * slope(i) for i in range(1, panels))
    return dx / 3 * (slope(0) + fsum(terms) + slope(panels))


def perseid_reference():
    # At 60 km/s the mass floor comes first. The zero of d log(P)/du
    # locates maximum light independently of the time-domain integrator.
    end = log(SPEED / sqrt(SPEED**2 + 2 * log(1e-12 / MASS) / SIGMA))
    lo, hi = 0, end
    for _ in range(60):
        u = (lo + hi) / 2
        x = SIGMA * SPEED**2 * exp(-2*u)
        gradient = B * exp(K * expm1(-2*u)) / (AIR_AT_ENTRY * SCALE_HEIGHT + column(u))
        if gradient - (2/3)*x - 3 - x/(1 + x/2) > 0:
            lo = u
        else:
            hi = u

    def point(u):
        height = ALTITUDE - SCALE_HEIGHT * log1p(column(u) / (AIR_AT_ENTRY * SCALE_HEIGHT))
        speed = SPEED * exp(-u)
        mass = MASS * exp(3 * K * expm1(-2*u))
        area = pi * RADIUS**2 * (mass / MASS)**(2/3)
        density = AIR_AT_ENTRY + column(u) / SCALE_HEIGHT
        watts = 0.007 * GAMMA * area * density * speed**3 * (1 + SIGMA * speed**2 / 2)
        time = elapsed(u, 2048)
        assert abs(elapsed(u, 1024) - time) < 1e-10
        return dict(elapsedS=time, altitudeM=height, speedMS=speed, opticalW=watts,
                    opticalJ=0.0035 * (MASS*SPEED**2 - mass*speed**2))

    return {"peak": point((lo + hi) / 2), "final": point(end)}


if PERSEIDS:
    print(json.dumps(perseid_reference(), allow_nan=False))
elif __name__ == "__main__":
    print("altitude_m         elapsed_s          speed_m_s          mass_kg")
    cases = [u_at_height(h) for h in (100_000, 90_000, 80_000, 70_000)]
    cases.extend(log(SPEED / speed) for speed in (11_000, 3_000, 2_500))
    cases.sort()
    for u in cases:
        height = ALTITUDE - SCALE_HEIGHT * log1p(column(u) / (AIR_AT_ENTRY * SCALE_HEIGHT))
        # Cancel the leading fourth-order error and check convergence.
        a, b, c = (elapsed(u, n) for n in (1024, 2048, 4096))
        time_s = c + (c - b) / 15
        assert abs(time_s - (b + (b - a) / 15)) < 1e-12
        mass = MASS * exp(3 * K * expm1(-2 * u))
        print(f"{height:15.8f} {time_s:17.12f} {SPEED * exp(-u):16.9f} {mass:19.12e}")
