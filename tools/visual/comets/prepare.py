"""Bake Phase C.1's numerical samples from cached Horizons responses (Python 3.9+).

    python3 tools/visual/comets/prepare.py --cache release-evidence/horizons --fetch
    python3 tools/visual/comets/prepare.py --cache release-evidence/horizons --write
    python3 tools/visual/comets/prepare.py --cache release-evidence/horizons --compare-strides

Only --fetch can contact NASA/JPL, and only --write can replace tracked output.
Use the same cache to reproduce a release even if a JPL orbital solution changes.
https://ssd-api.jpl.nasa.gov/doc/index.php · https://ssd.jpl.nasa.gov/horizons/manual.html
"""

import argparse
import datetime as dt
import json
import math
from pathlib import Path
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[3]
AU = 149597870.7
HOUR = dt.timedelta(hours=1)
USER_AGENT = 'Emberwane/0.1.0 (comet catalog preparation; +https://github.com/ChxosCode/Emberwane)'
CATALOG = {
    # UTC, with a day of interpolation support outside both limits.
    'neowise': ('C/2020 F3', 'JPL#31', '2020-05-31', '2020-10-02'),
    'hale-bopp': ('C/1995 O1', 'JPL#226', '1996-12-31', '1997-07-02'),
    'mcnaught': ('C/2006 P1', 'JPL#27', '2006-11-30', '2007-04-02'),
}
SITES = {
    # Longitude east, latitude north and WGS 84 elevation in meters.
    'chicago': (-87.6298, 41.8781, 180),
    'cape-town': (18.4241, -33.9249, 25),
    'tromso': (18.9553, 69.6492, 50),
}
PROBES = {
    # Between knots, including both edges, twilight, perihelion, close approach
    # and the July 2020 anti-solar direction crossing north.
    'neowise': ['2020-06-01 00:01', '2020-06-22 02:17', '2020-07-03 16:23',
                '2020-07-07 08:53', '2020-07-14 03:30', '2020-07-14 17:43',
                '2020-07-15 03:30', '2020-07-23 01:12', '2020-08-04 20:18',
                '2020-09-30 23:59'],
    'hale-bopp': ['1997-01-01 00:01', '1997-02-08 05:43', '1997-03-14 10:22',
                  '1997-03-22 16:41', '1997-03-28 01:41', '1997-04-01 03:15',
                  '1997-04-09 19:37', '1997-05-05 20:13', '1997-06-30 23:59'],
    'mcnaught': ['2006-12-01 00:01', '2006-12-22 16:18', '2007-01-09 15:05',
                 '2007-01-12 18:19', '2007-01-13 07:27', '2007-01-14 17:39',
                 '2007-01-18 00:37', '2007-01-19 18:59', '2007-02-01 02:30',
                 '2007-03-31 23:59'],
}


def utc(date):
    return dt.datetime.fromisoformat(date).replace(tzinfo=dt.timezone.utc)


def require(ok, why):
    if not ok:
        raise ValueError(why)


def request(options, key, params, ident, body):
    path = options.cache / (key + '.json')
    url = 'https://ssd.jpl.nasa.gov/api/horizons.api?format=json&' + urlencode(params)
    if path.exists():
        data = json.loads(path.read_text())
    else:
        require(options.fetch, f'Missing {path}. Provide the archived response or use --fetch.')
        # One request at a time. Stop on the first service error or rate limit.
        print('Retrieving', key, flush=True)
        time.sleep(1.5)
        with urlopen(Request(url, headers={'User-Agent': USER_AGENT}), timeout=60) as response:
            data = json.load(response)
        require(not data.get('error') and '$$SOE' in data.get('result', ''),
                data.get('error') or data.get('result', 'No response')[:500])
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data, indent=2) + '\n')
    require(data['signature'] == {'source': 'NASA/JPL Horizons API', 'version': '1.2'},
            'Review Horizons API version before rebaking')
    head, records = data['result'].split('$$SOE')
    designation, solution, _, _ = CATALOG[ident]
    require(f'({designation})' in head and '{source: ' + solution + '}' in head
            and body in head and '{source: DE441}' in head, 'Check target, orbit or center')
    require('$$EOE' in records, 'Incomplete Horizons response')
    return head, records.split('$$EOE')[0].strip().splitlines()


def observe(options, key, ident, site=None):
    designation, _, start, stop = CATALOG[ident]
    if site is None:
        setup = dict(CENTER='500@399', START_TIME=start, STOP_TIME=stop, STEP_SIZE='3 h')
        count = (utc(stop) - utc(start)).days * 8 + 1
        stamps = [utc(start) + 3 * HOUR * n for n in range(count)]
    else:
        lon, lat, height = site
        setup = dict(CENTER='coord@399', COORD_TYPE='GEODETIC', SITE_COORD=f'{lon},{lat},{height/1000}')
        stamps = [utc(d) for d in PROBES[ident]]
    params = dict(COMMAND=f'DES={designation};', OBJ_DATA='NO', MAKE_EPHEM='YES',
                  EPHEM_TYPE='OBSERVER', **setup, QUANTITIES='45,19,20,23,24,27' + (',4' if site else ''),
                  CAL_FORMAT='CAL', ANG_FORMAT='DEG', APPARENT='AIRLESS', CSV_FORMAT='YES',
                  EXTRA_PREC='YES')
    params = {k: "'" + v + "'" for k, v in params.items()}
    if site:
        params['TLIST'] = ' '.join("'" + date + "'" for date in PROBES[ident])
    head, records = request(options, key, params, ident, 'Earth (399)')
    if site is None:
        require('Center-site name: GEOCENTRIC' in head, 'Expected geocenter')
    else:
        coords = head.split('Center geodetic :')[1].split('{')[0].split(',')
        actual = [float(x) for x in coords]
        require(abs((actual[0] - lon + 180) % 360 - 180) < 1e-5 and
                abs(actual[1] - lat) < 1e-5 and abs(actual[2] - height/1000) < 1e-5, 'Check site')
    columns = [v.strip() for v in head.splitlines()[-2].split(',')]
    require(columns[0].startswith('Date__(UT)') and len(records) == len(stamps),
            'Check UTC coverage')
    fields = ['RA_(ICRF-a-app)', 'DEC_(ICRF-a-app)', 'r', 'rdot', 'delta', 'deldot',
              'S-O-T', 'S-T-O', 'PsAng', 'PsAMV']
    if site:
        fields.extend(['Azimuth_(a-app)', 'Elevation_(a-app)'])
    indices = [columns.index(f) for f in fields]
    rows = []
    for record, expected in zip(records, stamps):
        values = record.strip().split(',')
        require(values[0].removesuffix(':00.000') == expected.strftime('%Y-%b-%d %H:%M'),
                'Unexpected time or order')
        row = [float(values[i]) for i in indices]
        require(all(math.isfinite(v) for v in row) and row[2] > 0 and row[4] > 0,
                'Expected numerical comet data')
        rows.append(row)
    return rows


def landmark(options, ident, rows, sun):
    # The observed minimum includes light travel time. Use it only to select
    # a narrow geometric bracket around the physical encounter.
    designation, _, start, _ = CATALOG[ident]
    n = min(range(len(rows)), key=lambda i: rows[i][2 if sun else 4])
    center = utc(start) + 3 * n * HOUR

    def when(offset):
        return (center + offset * HOUR).strftime('%Y-%m-%d %H:%M')

    params = dict(COMMAND=f'DES={designation};', OBJ_DATA='NO', MAKE_EPHEM='YES',
                  EPHEM_TYPE='VECTORS', CENTER='500@10' if sun else '500@399',
                  START_TIME=when(-6), STOP_TIME=when(6), STEP_SIZE='15 m', TIME_TYPE='UT',
                  VEC_TABLE='2', VEC_CORR='NONE', OUT_UNITS='KM-S', CSV_FORMAT='YES')
    head, records = request(options, ident + ('-perihelion' if sun else '-earth'),
                            {k: "'" + v + "'" for k, v in params.items()}, ident,
                            'Sun (10)' if sun else 'Earth (399)')
    require('JDUT' in head and 'GEOMETRIC cartesian states' in head
            and 'Output units    : KM-S' in head, 'Check geometric series')
    # The derivative of squared range is twice the dot product of position
    # and velocity. Interpolate its negative-to-positive crossing to a minute.
    rates = []
    for i, record in enumerate(records):
        values = record.split(',')
        at = center + HOUR * (i / 4 - 6)
        require(values[1].strip() == at.strftime('A.D. %Y-%b-%d %H:%M:00.0000'), 'Bad UTC')
        x, y, z, vx, vy, vz = map(float, values[2:8])
        rates.append(x * vx + y * vy + z * vz)
    require(len(rates) == 49 and all(math.isfinite(x) for x in rates)
            and rates[0] < 0 < rates[-1], 'Failed to bracket encounter')
    j = next(i for i, slope in enumerate(rates) if slope >= 0)
    t = j - rates[j] / (rates[j] - rates[j - 1])
    instant = center + HOUR * (t / 4 - 6)
    return round(instant.timestamp() / 60) * 60000


def state(row):
    # Convert apparent geocentric direction and range to ICRF xyz.
    ra, dec, r, _, delta, _, _, phase, pa, velocity = row
    x, y = math.radians(ra), math.radians(dec)
    radius = delta * AU
    return [math.cos(x) * math.cos(y) * radius, math.sin(x) * math.cos(y) * radius,
            math.sin(y) * radius, r, phase, pa, velocity]


def knot(row):
    # Round only at export. A km is <0.003 arcsec even at 0.5 au.
    x, y, z, r, phase, pa, velocity = state(row)
    return [round(x), round(y), round(z), round(r, 9), phase, pa, velocity]


def stride_errors(rows, stride):
    """Compare centered cubic interpolation with unused three-hour observer rows."""
    def diff(x, cyclic):
        return (x + 180) % 360 - 180 if cyclic else x

    samples = [knot(row) for row in rows[::stride]]
    residuals = []
    # Exclude the guard days and all positions already included in the table.
    for idx in range(8, len(rows) - 8):
        i, offset = divmod(idx, stride)
        if offset == 0:
            continue
        t = offset / stride
        estimate = []
        for j, (a, b, c, d) in enumerate(zip(*samples[i-1:i+3])):
            change = diff(c - b, j >= 5)
            m = (diff(b - a, j >= 5) + change) / 2
            n = (diff(d - c, j >= 5) + change) / 2
            estimate.append(b + t * (m + t * (3*change - 2*m - n + t * (m + n - 2*change))))
        actual = state(rows[idx])
        distance = math.hypot(*estimate[:3])
        earth_km = rows[idx][4] * AU
        chord = math.dist([v / distance for v in estimate[:3]], [v / earth_km for v in actual[:3]])
        residuals.append([7200 * math.degrees(math.asin(chord / 2)), abs(distance - earth_km),
                          abs(estimate[4] - actual[4]), abs(diff(estimate[5] - actual[5], True)),
                          abs(diff(estimate[6] - actual[6], True))])
    labels = ['headArcsec', 'rangeKm', 'phaseDeg', 'psAngDeg', 'psAmvDeg']
    return {'withheld': len(residuals),
            'max': {k: float(f'{max(v):.6g}') for k, v in zip(labels, zip(*residuals))}}


BANNER = """// Generated by tools/visual/comets/prepare.py from NASA/JPL Horizons (DE441).
// https://ssd.jpl.nasa.gov/horizons/ · https://ssd-api.jpl.nasa.gov/doc/horizons.html
"""
HEADER = BANNER + """// Airless, apparent ICRF position from Earth's center. Distances use km (xyz)
// and au (heliocentric r). S-T-O, PsAng and PsAMV use degrees. Encounter
// times are geometric, rounded to the nearest UTC minute.
export type Knot = readonly [
  xKm: number,
  yKm: number,
  zKm: number,
  rAu: number,
  phaseDeg: number,
  antiSunPA: number,
  negativeVelocityPA: number,
]

interface Track {
  readonly startUtcMs: number
  readonly stepHours: number
  readonly solution: string
  readonly perihelionUtcMs: number
  readonly closestUtcMs: number
  readonly rows: readonly Knot[]
}

// prettier-ignore
export const tracks = {
"""
OBSERVERS = BANNER + """// Withheld site-based observer rows. Apparent ICRF RA/Dec, airless local
// angles and position angles in degrees, r and delta in au. UTC milliseconds.
// prettier-ignore
export const observers = [
"""


def generate(options):
    tracks, fixtures = HEADER, OBSERVERS
    for key, (_, solution, start, _) in CATALOG.items():
        rows = observe(options, key, key)
        if options.compare_strides:
            for stride in (4, 2):
                print(key, f'{3*stride}h', json.dumps(stride_errors(rows, stride)))
        peri = landmark(options, key, rows, True)
        closest = landmark(options, key, rows, False)
        tracks += f"""  '{key}': {{
    startUtcMs: Date.parse('{start}T00:00:00Z'),
    stepHours: 6,
    solution: '{solution}',
    perihelionUtcMs: {peri},
    closestUtcMs: {closest},
    rows: [
"""
        for row in rows[::2]:
            tracks += '      ' + json.dumps(knot(row)) + ',\n'
        tracks += '    ],\n  },\n'
        for name, site in SITES.items():
            lon, lat, height = site
            samples = observe(options, key + '-' + name, key, site)
            for stamp, row in zip(PROBES[key], samples):
                ra, dec, r, _, delta, _, elongation, phase, pa, motion, az, alt = row
                fixtures += f"""  {{
    id: '{key}', utcMs: Date.parse('{stamp.replace(' ', 'T')}:00Z'),
    site: {{ latitudeDeg: {lat}, longitudeDeg: {lon}, elevationM: {height} }},
    ra: {ra}, dec: {dec}, az: {az}, alt: {alt},
    r: {r}, delta: {delta}, elongation: {elongation}, phaseDeg: {phase},
    antiSunPA: {pa}, negativeVelocityPA: {motion},
  }},
"""
    return {
        'src/astronomy/comets/data/tracks.ts': tracks + '} satisfies Record<string, Track>\n',
        'tools/visual/comets/fixtures/observers.ts': fixtures + '] as const\n',
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', required=True, type=Path)
    parser.add_argument('--fetch', action='store_true', help='Allow retrieval of missing source tables')
    parser.add_argument('--write', action='store_true', help='Replace the two generated TS files')
    parser.add_argument('--compare-strides', action='store_true',
                        help='Compare twelve- and six-hour samples with the source series')
    options = parser.parse_args()
    for file, data in generate(options).items():
        path = ROOT / file
        if options.write:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data.encode())
        require(path.read_bytes() == data.encode(), f'Review changed source data for {file}')
        print('Verified', file)


if __name__ == '__main__':
    main()
