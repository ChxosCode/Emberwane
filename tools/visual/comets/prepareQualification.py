"""Reproduce the supplemental, offline-only observer fixtures for Comets F.

    python3 -B tools/visual/comets/prepareQualification.py --cache /path/to/archive --eop /path/to/finals2000A.all

Only --fetch contacts JPL. --write is separate and only touches the F fixture.
"""

import argparse
import math
from pathlib import Path

import prepare

# Seven virtual sites per comet. The high-latitude longitude deliberately
# wraps across 180°. Brazilian points approximate each observer's city.
SOUTH = {
    'hale-bopp': (-46.63, -23.55, 750),
    'mcnaught': (-48.55, -27.60, 10),
    'neowise': (-47.06, -22.90, 680),
}

# Minute probes near the dated reports, plus two additional geometry checks.
# The comparison of magnitudes uses the original fractional days separately.
TIMES = {
    'hale-bopp': ['1997-03-22 12:27', '1997-04-01 02:31', '1997-05-01 20:53',
                  '1997-06-01 21:22', '1997-06-13 21:07'],
    'mcnaught': ['2007-01-11 01:18', '2007-01-12 18:45', '2007-01-29 23:02',
                 '2007-02-01 22:48', '2007-02-06 23:46'],
    'neowise': ['2020-07-15 02:22', '2020-07-23 04:41', '2020-08-01 21:36',
                '2020-08-23 21:50', '2020-09-06 22:19'],
}


def pole_xy(path):
    """IERS Bulletin A daily polar motion in arcseconds (finals2000A.all).

    https://maia.usno.navy.mil/ser7/readme.finals2000A columns 18-27 and 38-46.
    """
    rows = {int(float(line[7:15])): line for line in path.read_text().splitlines() if line.strip()}

    def interpolate(stamp):
        mjd = prepare.utc(stamp).timestamp() / 86400 + 40587
        d = math.floor(mjd)
        pair = rows[d], rows[d + 1]
        prepare.require(all(row[16] == 'I' for row in pair), 'Expected measured pole coordinates')

        def at(start, end):
            a, b = (float(row[start:end]) for row in pair)
            return round(a + (mjd - d) * (b - a), 9)

        return at(18, 27), at(37, 46)

    return interpolate


def generate(options):
    # Reuse the C.1 checked response parser and its sequential cache policy.
    # Local, isolated invocation. The C.1 files remain unchanged.
    prepare.PROBES = TIMES
    at = pole_xy(options.eop)
    output = prepare.BANNER.replace('prepare.py', 'prepareQualification.py') + """// Airless apparent ICRF RA, Dec, azimuth, altitude and projected anti-solar PA in degrees.
// Additional polar probes use interpolated Bulletin A pole coordinates (arcseconds).
// https://maia.usno.navy.mil/ser7/finals2000A.all · For science verification only.
// prettier-ignore
export const extraObservers = [
"""
    for key, dates in TIMES.items():
        # Repeat the same five times and longitude at ±85° and ±89° to
        # bracket a bearing discrepancy discovered at the −89.98° site.
        sites = [('south', SOUTH[key]), ('equator', (37.7, 0, 1000))]
        sites.extend((str(lat), (-179.99, lat, 2800)) for lat in [85, -85, 89, -89])
        sites.append(('polar', (-179.99, -89.98, 2800)))
        for label, site in sites:
            lon, lat, height = site
            rows = prepare.observe(options, f'f-{key}-{label}', key, site)
            for stamp, row in zip(dates, rows):
                ra, dec = row[:2]
                pa, _, az, alt = row[-4:]
                diagnostic = ''
                if label == 'polar':
                    xp, yp = at(stamp)
                    diagnostic = f' xp: {xp}, yp: {yp},'
                output += f"""  {{
    id: '{key}', utcMs: Date.parse('{stamp.replace(' ', 'T')}:00Z'),
    site: {{ latitudeDeg: {lat}, longitudeDeg: {lon}, elevationM: {height} }},{diagnostic}
    ra: {ra}, dec: {dec}, az: {az}, alt: {alt}, antiSunPA: {pa},
  }},
"""
    return output + '] as const\n'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', required=True, type=Path)
    parser.add_argument('--eop', required=True, type=Path)
    parser.add_argument('--fetch', action='store_true')
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    path = Path(__file__).with_name('fixtures') / 'extraObservers.ts'
    generated = generate(args).encode()
    if args.write:
        path.write_bytes(generated)
    prepare.require(path.read_bytes() == generated, 'Review changed F observer data')
    print('Verified', path)
