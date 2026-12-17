"""Generate independent IAU 2006/2000A checks with https://github.com/liberfa/erfa.

Optional reproduction in an isolated Python 3.12 environment at the project root
    python -m pip install pyerfa==2.0.1.5
    python docs/reference-astronomy.py > src/astronomy/reference.json
    npx prettier --write src/astronomy/reference.json
"""

from datetime import datetime
import json
from math import degrees, radians, sqrt

import erfa


def reference(utc, latitude, longitude, elevation):
    fields = datetime.strptime(utc, "%Y-%m-%dT%H:%M:%SZ").timetuple()[:6]
    ut = erfa.dtf2d("UTC", *fields)  # UT1 = UTC and zero polar motion.
    tt = erfa.taitt(*erfa.utctai(*ut))
    gast = erfa.gst06a(*ut, *tt)

    # A fixed mean J2000 direction at infinity, without refraction or aberration.
    radiant = erfa.s2c(radians(112), radians(33))
    bias, _, _ = erfa.bp06(*tt)
    ra, dec = erfa.c2s(erfa.pnm06a(*tt) @ bias.T @ radiant)
    az, alt = erfa.hd2ae(gast + radians(longitude) - ra, dec, radians(latitude))

    # Geometric Sun, J2000 axes. epv00 accepts TT as a close proxy for TDB.
    helio, bary = erfa.epv00(*tt)
    solar, _ = erfa.eqec06(erfa.DJ00, 0, *erfa.c2s(-helio["p"]))

    # Apparent Sun of date includes light travel time, aberration and nutation.
    distance = erfa.pm(helio["p"])
    h, b = erfa.epv00(tt[0], tt[1] - distance / erfa.DC)
    _, direction = erfa.pn(b["p"] - h["p"] - bary["p"])
    velocity = bary["v"] / erfa.DC
    apparent = erfa.ab(direction, velocity, distance, sqrt(1 - velocity @ velocity))
    mean_longitude, _ = erfa.eqec06(*tt, *erfa.c2s(apparent))
    dpsi, _ = erfa.nut06a(*tt)

    return {
        "utc": utc,
        "site": {"latitudeDeg": latitude, "longitudeDeg": longitude, "elevationM": elevation},
        "jdUtc": sum(ut),
        "gastDeg": round(degrees(gast), 9),
        "solarLongitudeJ2000Deg": round(degrees(solar), 9),
        "solarLongitudeApparentDeg": round(degrees(mean_longitude + dpsi) % 360, 9),
        "azimuthDeg": round(degrees(az), 9),
        "altitudeDeg": round(degrees(alt), 9),
    }


if __name__ == "__main__":
    print(json.dumps([
        reference("2026-12-14T08:00:00Z", 41.8781, -87.6298, 180),
        reference("2000-01-01T12:00:00Z", 51.4779, 0, 46),
        reference("2024-06-21T00:00:00Z", -33.8688, 151.2093, 58),
        reference("2026-03-20T22:00:00Z", 0, 179.9, 0),
        reference("2026-03-21T00:00:00Z", 0, 179.9, 0),
    ], indent=2))
