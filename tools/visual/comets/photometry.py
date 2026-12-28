"""Re-create a compact set of out-of-model visual checks. No runtime network.
See docs/comet-photometry.md. Supply the two original observing logs as
neowise.html and mcnaught.html. The 1997 ICQ reductions were read manually.
"""
from collections import defaultdict
from datetime import datetime, timedelta
from html import unescape
from pathlib import Path
from statistics import median
import argparse
import re

# ICQ April 1997, printed page, month, median UT day, median magnitude,
# distinct observer count, instrument codes and magnitude method codes.
# On each page use the first three numeric total magnitude estimates
# in 1997, omitting blanks, limits, colon-marked values and method N.
# On pages with repeated observers all their estimates fall on one UT day.
HALE_BOPP = [
    (103, 1, 7.14, 3.5, 3, 'B', 'BMS'),
    (104, 1, 26.14, 3.2, 3, 'BE', 'BS'),
    (105, 1, 31.17, 1.8, 3, 'B', 'B'),
    (107, 2, 4.29, 2.0, 2, 'BE', 'BM'),
    (109, 2, 9.21, 1.5, 3, 'BE', 'BM'),
    (111, 2, 13.81, 1.5, 3, 'E', 'BIM'),
    (113, 2, 18.77, 0.9, 3, 'BE', 'BMS'),
    (115, 2, 23.86, 0.9, 3, 'BR', 'BMS'),
    (117, 3, 1.72, 0.3, 2, 'E', 'BG'),
    (119, 3, 6.10, -0.2, 3, 'BE', 'BI'),
    (121, 3, 9.78, -0.3, 2, 'BER', 'BS'),
    (123, 3, 12.77, -0.5, 3, 'ER', 'BM'),
    (125, 3, 18.22, -0.2, 1, 'ER', 'BGI'),
    (127, 3, 26.81, -0.8, 3, 'E', 'BMS'),
    (129, 3, 30.83, -0.8, 3, 'E', 'BGM'),
    (130, 4, 1.87, -0.6, 3, 'E', 'BS'),
    (131, 4, 5.82, -0.7, 3, 'ER', 'B'),
    (132, 4, 9.83, -0.4, 3, 'BR', 'BS'),
    (133, 4, 15.84, -0.2, 3, 'ABE', 'MSV'),
    (134, 4, 23.83, 0.1, 3, 'E', 'BO'),
]


def stamp(year, month, day):
    return datetime(year, month, 1) + timedelta(days=day-1)


def middle_time(times):
    initial = min(times)
    return initial + timedelta(seconds=median((t-initial).total_seconds() for t in times))


def summarize(path, ident, windows):
    # One contribution per observer per UT day before pooling observations.
    reports = defaultdict(list)
    for line in path.read_text('cp1252', errors='replace').splitlines():
        row = unescape(line)
        if not re.match(r'^20\d\d ', row) or row[16] == 'N' or row[22] == ':':
            continue
        field = row[17:22].strip()
        if not re.fullmatch(r'[+-]?\d+(?:\.\d+)?', field):
            continue
        if not re.fullmatch(r'[A-Z]{3}', row[56:59]):
            raise ValueError('Review the fixed-column observer codes')
        instant = stamp(int(row[:4]), int(row[4:7]), float(row[7:14]))
        reports[instant.date(), row[56:59]].append((instant, float(field), row[31], row[16]))
    if not reports:
        raise ValueError(f'No usable observations in {path}')
    bins = defaultdict(list)
    for (_, observer), group in reports.items():
        times, values, scopes, methods = zip(*group)
        epoch = middle_time(times)
        for first, last, width in windows:
            if first <= epoch < last:
                bins[first, (epoch-first).days // width, width].append(
                    (epoch, median(values), observer, scopes, methods))
    for (_, _, width), groups in sorted(bins.items()):
        # Preserve even single-day values at the poorly sampled rapid peak.
        if len(groups) < 2 and width != 1:
            continue
        times, values, observers, scopes, methods = zip(*groups)
        yield (ident, middle_time(times), median(values), None,
               sum(map(len, scopes)), len(set(observers)), len(groups),
               codes(scopes), codes(methods))


def codes(groups):
    return ''.join(sorted({code for group in groups for code in group if code != ' '}))


def build(raw):
    samples = [('hale-bopp', stamp(1997, month, day), mag, page, 3, count, count, scopes, methods)
               for page, month, day, mag, count, scopes, methods in HALE_BOPP]
    samples.extend(summarize(raw/'neowise.html', 'neowise', [
        (datetime(2020,6,1), datetime(2020,7,6), 7),
        (datetime(2020,7,6), datetime(2020,8,3), 2),
        (datetime(2020,8,3), datetime(2020,10,1), 7)]))
    samples.extend(summarize(raw/'mcnaught.html', 'mcnaught', [
        (datetime(2006,12,1), datetime(2007,1,5), 7),
        (datetime(2007,1,5), datetime(2007,1,21), 1),
        (datetime(2007,1,21), datetime(2007,2,1), 3),
        (datetime(2007,2,1), datetime(2007,4,1), 7)]))
    out = """// Derived medians for comparison, never applied as correction knots.
// ICQ April 1997 and the archived Comet Observations logs. Reproduction
// details in docs/comet-photometry.md. Fields after magnitude are ICQ printed
// page, estimates, observers, observer-days, instrument and method codes.
// prettier-ignore
export const checkSamples = [
"""
    for comet, date, mag, page, count, observers, days, scopes, methods in samples:
        out += (f"  ['{comet}', '{date:%Y-%m-%dT%H:%M:%S}Z', {round(mag, 2)}, "
                f"{page or 'null'}, {count}, {observers}, {days}, '{scopes}', '{methods}'],\n")
    return out + '] as const\n'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', required=True, type=Path)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    target = Path(__file__).resolve().parents[3] / 'src/astronomy/comets/data/photometryChecks.ts'
    computed = build(args.cache)
    if args.write:
        target.write_text(computed)
    if target.read_text() != computed:
        raise ValueError('Observation sample changed. Review the source before updating.')
    print('Verified', target)
