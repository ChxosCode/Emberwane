"""Build Sun-centered launch states for the C.2.2 historical dust study (Python 3.9+).

    python3 tools/visual/comets/prepareDust.py --cache release-evidence/dust-orbits --fetch
    python3 tools/visual/comets/prepareDust.py --cache release-evidence/dust-orbits --write

Only --fetch may contact NASA/JPL. Only --write replaces the generated table.
"""

import argparse
import datetime as dt
import json
import math
from pathlib import Path

from prepare import AU, BANNER, CATALOG, ROOT, HOUR, request, require, utc

HISTORY_DAYS = 150
OUTPUT = ROOT / 'src/astronomy/comets/data/dustOrbits.ts'


def vectors(options, ident):
    # C.1 already pads both sides by a day. Extend that interval for releases.
    designation, _, start, stop = CATALOG[ident]
    first = utc(start) - dt.timedelta(days=HISTORY_DAYS)
    last = utc(stop)
    params = dict(COMMAND=f'DES={designation};', OBJ_DATA='NO', MAKE_EPHEM='YES',
                  EPHEM_TYPE='VECTORS', CENTER='500@10', START_TIME=first.date().isoformat(),
                  STOP_TIME=stop, STEP_SIZE='90 m', TIME_TYPE='UT', VEC_TABLE='2',
                  VEC_CORR='NONE', REF_PLANE='FRAME', REF_SYSTEM='ICRF', OUT_UNITS='KM-S',
                  CSV_FORMAT='YES')
    head, records = request(options, ident + '-heliocentric',
                            {k: "'" + v + "'" for k, v in params.items()}, ident, 'Sun (10)')
    return first, last, head, records


HEADER = BANNER.replace('prepare.py', 'prepareDust.py') + """// Geometric ICRF Sun-to-comet states at physical UTC, including launch history.
import type { CometId } from '../catalog'

type State = readonly [
  offsetHours: number,
  xKm: number,
  yKm: number,
  zKm: number,
  vxKmS: number,
  vyKmS: number,
  vzKmS: number,
]

interface Orbit {
  readonly startUtcMs: number
  readonly solution: string
  readonly rows: readonly State[]
}

// prettier-ignore
export const dustOrbits: Record<CometId, Orbit> = {
"""


def parse(first, last, head, records):
    require(all(x in head for x in ('JDUT', 'GEOMETRIC cartesian states', 'Reference frame : ICRF',
            'Output units    : KM-S', 'Output format   : 2 (position and velocity)',
            'Center-site name: BODY CENTER')), 'Check vector units, center, time and frame')
    require(len(records) == (last - first).days * 16 + 1, 'Incomplete orbit')
    states = []
    for i, record in enumerate(records):
        values = record.split(',')
        at = first + i * 1.5 * HOUR
        require(values[1].strip() == at.strftime('A.D. %Y-%b-%d %H:%M:00.0000'), 'Bad UTC')
        state = list(map(float, values[2:8]))
        require(len(state) == 6 and all(map(math.isfinite, state)), 'Invalid vector')
        states.append(state)
    return states


def sample(states):
    # Subdivide each half-day near the Sun where curvature changes fastest.
    def interval(i, n):
        radius = min(math.hypot(*row[:3]) for row in states[i:i+n+1]) / AU
        # McNaught's January passage needs all 90-minute samples. See the
        # independent 15-minute perihelion checks in orbits.test.ts.
        if radius < {8: 0.80, 4: 0.42, 2: 0.25, 1: 0}[n]:
            yield from interval(i, n // 2)
            yield from interval(i + n // 2, n // 2)
        else:
            yield i

    for i in range(0, len(states) - 1, 8):
        yield from interval(i, 8)
    yield len(states) - 1


def check(first, states, knots):
    # The only leap in these three intervals is the final evening of June 1997.
    leap = utc('1997-07-01')

    def seconds(i):
        return i * 5400 + int(first + i * 1.5 * HOUR >= leap)

    distances, speeds = [], []
    for (start, a), (end, b) in zip(knots, knots[1:]):
        span = seconds(end) - seconds(start)
        for i in range(start + 1, end):
            t = (seconds(i) - seconds(start)) / span
            position, velocity = [], []
            for x, y, v, w in zip(a[:3], b[:3], a[3:], b[3:]):
                c = 3 * (y - x) - span * (2 * v + w)
                d = 2 * (x - y) + span * (v + w)
                position.append(x + t * (v * span + t * (c + t * d)))
                velocity.append(v + t * (2 * c + 3 * t * d) / span)
            distances.append(math.dist(position, states[i][:3]))
            speeds.append(math.dist(velocity, states[i][3:]))
    print(f'{len(knots)} knots, {len(distances)} withheld, '
          f'max residuals {max(distances):.6g} km, {max(speeds):.6g} km/s')
    require(max(distances) < 0.10 and max(speeds) < 0.000015,
            'Check orbital sampling and time scale')


def generate(options):
    table = HEADER
    for ident, (_, solution, _, _) in CATALOG.items():
        first, last, head, records = vectors(options, ident)
        states = parse(first, last, head, records)
        knots = [(i, [round(x, 3 if j < 3 else 9) for j, x in enumerate(states[i])])
                 for i in sample(states)]
        print(ident, end=' ')
        check(first, states, knots)
        table += f"""  '{ident}': {{
    startUtcMs: Date.parse('{first.date()}T00:00:00Z'),
    solution: '{solution}',
    rows: [
"""
        for i, row in knots:
            hours = i * 3 // 2 if i % 2 == 0 else i * 1.5
            table += '      ' + json.dumps([hours, *row]) + ',\n'
        table += '    ],\n  },\n'
    return table + '}\n'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=Path, required=True)
    parser.add_argument('--fetch', action='store_true')
    parser.add_argument('--write', action='store_true')
    options = parser.parse_args()
    result = generate(options)
    if options.write:
        OUTPUT.write_text(result)
    elif not options.fetch:
        require(OUTPUT.read_text() == result, 'Baked orbital data differs from the specified cache')
