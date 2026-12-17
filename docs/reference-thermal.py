"""Independent thermal entry checkpoints in SI. Python 3.8+, standard library.

Run python3 docs/reference-thermal.py. The integration variable is speed lost,
q = v0 - v. Method, constants and validation scope in reference-thermal.md.
Pass --perseids for the 0.022 mg, 60 km/s JSON verification case.
"""

import json
import sys
from math import exp, log, pi, sqrt

PERSEIDS = __name__ == "__main__" and sys.argv[1:] == ["--perseids"]
M0, V0 = (2.2e-8, 60_000) if PERSEIDS else (1e-6, 35_600)
H0 = 120_000
BULK, SCALE = 2000, 6000
RHO0 = 5.6e-7 * exp((100_000 - H0) / SCALE)
CP, T0, EMISSIVITY, STEFAN = 1000, 280, 0.9, 5.670374419e-8
MU, KB = 36 * 1.66053906660e-27, 1.380649e-23
HEAT, GAMMA, PSI, Q, EFFICIENCY = 0.5, 1, 0.5, 6e6, 0.007


def surface_fluxes(v, density, temp):
    # Each flux is per projected area. The sphere radiates over four times
    # that area. Vapor pressure is zero outside the surface in this example.
    pressure = 101325 * exp(Q * MU / KB * (1 / 1850 - 1 / temp))
    mass = PSI * pressure * sqrt(MU / (2 * pi * KB * temp))
    heat = HEAT * density * v**3 / 2
    radiation = 4 * EMISSIVITY * STEFAN * (temp**4 - T0**4)
    return mass, heat, radiation


def derivative(v, state):
    _, density, log_mass_ratio, temp, _, _ = state
    mass = M0 * exp(log_mass_ratio)
    radius = (3 * mass / (4 * pi * BULK)) ** (1 / 3)
    removal, heat, radiation = surface_fluxes(v, density, temp)
    pressure = GAMMA * density * v**2
    # dq/dt = pressure * S / m, m/S = 4 rho_body r / 3.
    dt = 4 * BULK * radius / (3 * pressure)
    return (dt, density * v * dt / SCALE, -removal / pressure,
            (heat - radiation - Q * removal) / (CP * pressure),
            heat * mass / pressure, radiation * mass / pressure)


def midpoint(v, state, span, n):
    h = span / n
    prev = state
    cur = tuple(a + h * b for a, b in zip(prev, derivative(v, prev)))
    for i in range(1, n):
        slope = derivative(v - i * h, cur)
        prev, cur = cur, tuple(a + 2 * h * b for a, b in zip(prev, slope))
    slope = derivative(v - span, cur)
    return tuple((a + b + h * c) / 2 for a, b, c in zip(prev, cur, slope))


def advance(v, state, span):
    # Extrapolate the modified midpoint method in 1/n² to zero substep size.
    previous = []
    sizes = (2, 4, 6, 8)
    for i, n in enumerate(sizes):
        row = [midpoint(v, state, span, n)]
        for j in range(i):
            factor = (n / sizes[i - j - 1]) ** 2 - 1
            row.append(tuple(a + (a - b) / factor for a, b in zip(row[-1], previous[j])))
        previous = row
    return previous[-1]


def checkpoint(v, state):
    time, density, log_mass_ratio, temp, heat_j, radiation_j = state
    height = H0 - SCALE * log(density / RHO0)
    mass = M0 * exp(log_mass_ratio)
    area = pi * (3 * mass / (4 * pi * BULK)) ** (2 / 3)
    removal, _, _ = surface_fluxes(v, density, temp)
    light_w = EFFICIENCY * area * v**2 * (GAMMA * density * v + removal / 2)
    light_j = EFFICIENCY * (M0 * V0**2 - mass * v**2) / 2
    return time, height, v, mass, temp, heat_j, radiation_j, light_w, light_j


def turning_points(v, state):
    # Derivatives with respect to speed lost, using the chain rule on
    # area, evaporation flux j(T), and optical power ~ S v² (Γ rho v + j/2).
    _, density, _, temp, _, _ = state
    _, d_rho, d_log_m, d_temp, _, _ = derivative(v, state)
    j, _, _ = surface_fluxes(v, density, temp)
    d_log_j = (Q * MU / (KB * temp) - 0.5) * d_temp / temp
    d_log_rate = 2 * d_log_m / 3 + d_log_j
    d_log_light = (2 * d_log_m / 3 - 2 / v +
                   (GAMMA * (v * d_rho - density) + j * d_log_j / 2)
                   / (GAMMA * density * v + j / 2))
    return d_log_light, d_log_rate, d_temp


def solve(step):
    # Continue slightly beyond the cutoff to bracket the first mass crossing.
    states = [(0, RHO0, 0, T0, 0, 0)]
    while M0 * exp(states[-1][2]) > 1e-12:
        v = V0 - step * (len(states) - 1)
        states.append(advance(v, states[-1], step))

    def at(q):
        i = int(q / step)
        v = V0 - i * step
        return V0 - q, advance(v, states[i], q - i * step)

    def crossing(fn, lo, hi):
        # Bracket a positive-to-negative crossing in q.
        assert fn(*at(lo)) > 0 and fn(*at(hi)) < 0
        for _ in range(48):
            mid = (lo + hi) / 2
            if fn(*at(mid)) > 0:
                lo = mid
            else:
                hi = mid
        return (lo + hi) / 2

    end = crossing(lambda v, s: s[2] - log(1e-12 / M0), 0, step * (len(states) - 1))
    targets = () if PERSEIDS else (35_590, 35_500, 35_400, 35_000, 34_500, 33_000, 31_000, 26_000)
    points = {str(v): V0 - v for v in targets}
    for i, name in enumerate(("light peak", "removal peak", "hottest")):
        points[name] = crossing(lambda v, s: turning_points(v, s)[i], 0, end)
    peak = points["light peak"]
    half = checkpoint(*at(peak))[7] / 2
    energy = checkpoint(*at(end))[8]
    points["half rising"] = crossing(lambda v, s: half - checkpoint(v, s)[7], 0, peak)
    points["half falling"] = crossing(lambda v, s: checkpoint(v, s)[7] - half, peak, end)
    for pct in (5, 95):
        points[f"energy {pct}%"] = crossing(lambda v, s: pct * energy / 100 - checkpoint(v, s)[8], 0, end)
    points["mass cutoff"] = end
    return {name: checkpoint(*at(q)) for name, q in sorted(points.items(), key=lambda p: p[1])}


if __name__ == "__main__":
    coarse, fine = solve(1), solve(0.5)
    for name, sample in fine.items():
        assert all(abs(a / b - 1) < 1e-9 for a, b in zip(coarse[name], sample)), name
    if PERSEIDS:
        fields = ("elapsedS", "altitudeM", "speedMS", "massKg", "temperatureK",
                  "heatingJ", "radiationJ", "opticalW", "opticalJ")
        print(json.dumps({
            "peak": dict(zip(fields, fine["light peak"])),
            "final": dict(zip(fields, fine["mass cutoff"])),
            "fwhmS": fine["half falling"][0] - fine["half rising"][0],
        }, allow_nan=False))
    else:
        print("point         elapsed_s height_m speed_m_s mass_kg temperature_K heating_J radiation_J optical_W optical_J")
        for name, sample in fine.items():
            print(f"{name:13}", " ".join(f"{value:.12g}" for value in sample))
