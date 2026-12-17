"""Static report figures, using only the calibration's in-memory diagnostics."""

from math import ceil, log10
from xml.sax.saxutils import escape


WIDTH = 840
INK, MUTED = '#f9f9fb', '#c0cadb'
MINT, AMBER, BLUE = '#89ebdc', '#ffad5a', '#a3caff'
FLUX = 'Meteoroids ≥ 0.022 mg per 1,000 km² per hour'
LONGITUDE = 'Solar longitude (J2000)'


def label(x, y, text, size=15, color=MUTED, align='start', weight=400):
    return (f'<text x="{x:.2f}" y="{y:.2f}" font-size="{size}" fill="{color}" '
            f'text-anchor="{align}" font-weight="{weight}">{escape(text)}</text>')


def line(points, color, width=2, dash='', fill='none'):
    # Never bridge missing observations. Only explicitly closed polygons get a fill.
    parts = []
    move = True
    for x, y in points:
        if y is None:
            move = True
            continue
        parts.append(f'{"M" if move else "L"}{x:.2f},{y:.2f}')
        move = False
    path = ' '.join(parts)
    pattern = f' stroke-dasharray="{dash}"' if dash else ''
    return (f'<path d="{path}" fill="{fill}" stroke="{color}" '
            f'stroke-width="{width}"{pattern}/>')


def dot(x, y, color, radius=3):
    return f'<circle cx="{x:.2f}" cy="{y:.2f}" r="{radius}" fill="{color}"/>'


def scale(lo, hi, start, end):
    return lambda value: start + (value - lo) / (hi - lo) * (end - start)


class Figure:
    """All axis labels and line keys are visible in the exported SVG."""

    def __init__(self, title, subtitle, heading, description, height=480):
        self.height = height
        self.marks = [
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {WIDTH} {height}" '
            f'width="{WIDTH}" height="{height}" role="img" aria-labelledby="title description">',
            f'<title id="title">{escape(title)}</title>',
            f'<desc id="description">{escape(description)}</desc>',
            '<rect width="100%" height="100%" rx="14" fill="#101521"/>',
            '<g font-family="system-ui, sans-serif" stroke-linecap="round" '
            'stroke-linejoin="round" style="font-variant-numeric:tabular-nums">',
            label(30, 39, title, 24, INK, weight=600),
            label(WIDTH - 30, 38, heading, 15, MINT, 'end', 500),
            label(30, 68, subtitle, 16),
        ]

    def svg(self, axis=LONGITUDE):
        return '\n'.join(self.marks + [
            label(WIDTH / 2, self.height - 19, axis, 16, INK, 'middle'),
            '</g>', '</svg>', '',
        ])

    def axes(self, x, y, xs, ys, xlabel, ylabel=str, left=79, right=806, bottom=402,
             show_y=True):
        for v in ys:
            self.marks.append(line([(left, y(v)), (right, y(v))], '#344055', 1))
            if show_y:
                self.marks.append(label(left - 11, y(v) + 5, ylabel(v), align='end'))
        self.marks.append(line([(left, bottom), (right, bottom)], '#8291a9', 1))
        for v in xs:
            self.marks.extend([
                line([(x(v), bottom), (x(v), bottom + 5)], '#8291a9', 1),
                label(x(v), bottom + 25, xlabel(v), align='middle'),
            ])

    def key(self, x, text, color, dash='', width=2.5):
        self.marks.extend([
            line([(x, 100), (x + 30, 100)], color, width, dash),
            label(x + 40, 105, text, color=INK),
        ])


def degrees(number):
    return f'{number}°'


def annual(d):
    years = sorted(d['years'])
    peaks = [max(d['years'][year]['samples'], key=lambda p: p[1]) for year in years]
    top = max(50, 10 * ceil(100 * max(p[1] for p in peaks)))
    desc = 'Equal scales. Peak fluxes per 1,000 km² per hour at 0.022 mg. ' + ', '.join(
        f'{year} {p[1] * 1000:.1f}' for year, p in zip(years, peaks))
    fig = Figure('Perseid flux by season', FLUX, 'Global Meteor Network', desc, height=555)
    for i, (year, peak) in enumerate(zip(years, peaks)):
        left = 59 + 255 * (i % 3)
        right = left + 231
        bottom = 266 + 213 * (i // 3)
        x = scale(122, 148, left, right)
        y = scale(0, top, bottom, bottom - 170)
        fig.axes(x, y, [124, 132, 140, 146], range(0, top + 1, 10), degrees,
                 left=left, right=right, bottom=bottom, show_y=i % 3 == 0)
        color = {'2020': BLUE, '2021': AMBER, '2025': BLUE}.get(year, MINT)
        role = {'2020': 'Reference', '2021': 'Outburst', '2025': 'Held out'}.get(year, 'Fit')
        samples = d['years'][year]['samples']
        fig.marks.extend([
            label(left + 6, bottom - 143, year, 19, INK, weight=600),
            label(left + 66, bottom - 143, role, 14, color),
            label(left + 6, bottom - 109, f'Peak {1000 * peak[1]:.1f}'),
            line(((x(p[0]), y(1000 * p[1])) for p in samples), color, 1.6),
            dot(x(peak[0]), y(1000 * peak[1]), color, 3.8),
        ])
    return fig.svg()


def shape(d):
    location, peak = d['peak']
    fig = Figure('How the seasonal profile fits', 'Each season is relative to its own peak on the 0.25° grid.',
                 '2022–2024', f'Three normalized training seasons and their smoothed median, '
                 f'which peaks at solar longitude {location:.2f}°.')
    x, y = scale(124, 146, 79, 806), scale(0, 100, 402, 134)
    fig.axes(x, y, [124, 128, 132, 136, 140, 144, 146],
             [0, 25, 50, 75, 100], degrees, lambda v: f'{v}%')
    for i, (year, color, dash) in enumerate([
        ('2022', BLUE, '7 4'), ('2023', '#e5adf1', '1 4'), ('2024', MINT, '12 4 2 4')
    ]):
        fig.key(30 + i * 121, year, color, dash)
        data = zip(d['grid'], d['years'][year]['normalized'])
        fig.marks.append(line(((x(lon), y(100 * v) if v is not None else None)
                               for lon, v in data), color, 1.9, dash))
    fig.key(405, 'Smoothed median', AMBER, width=3.5)
    fig.marks.extend([
        line(((x(lon), y(100 * flux / peak)) for lon, flux in d['nodes'][1:-1]), AMBER, 3.5),
        dot(x(location), y(100), AMBER, 4.5),
        label(94, 176, f'Fitted peak at {location:.2f}°', 18, AMBER, weight=500),
    ])
    return fig.svg()


def validation(d):
    samples = d['years']['2025']['samples']
    model_peak = 1000 * d['peak'][1]
    raw_peak = 1000 * max(p[1] for p in samples)
    fig = Figure('Independent season check', FLUX, '2025',
                 f'Fixed profile peak {model_peak:.1f}, observed bin peak {raw_peak:.1f} '
                 'per 1,000 km² per hour. Dashed ends are assumed seasonal tapers.')
    nodes = d['nodes']
    top = 10 * ceil(max(model_peak, max(p[3] for p in samples) * 1000) / 10)
    x, y = scale(114, 152, 79, 806), scale(0, top, 402, 134)
    fig.axes(x, y, range(115, 152, 5), range(0, top + 1, 10), degrees)
    fig.marks.extend([
        dot(40, 100, MINT, 4),
        label(55, 105, '2025 bins', color=INK),
        line([(175, 93), (175, 107)], MINT, 1.5),
        label(188, 105, '95% interval per bin', color=INK),
    ])
    fig.key(384, 'Fixed profile', AMBER, width=3)
    fig.key(575, 'Assumed tapers', AMBER, '7 5')
    for lon, flux, low, high in samples:
        fig.marks.extend([
            line([(x(lon), y(1000 * low)), (x(lon), y(1000 * high))], '#579f9d', 1.3),
            dot(x(lon), y(1000 * flux), MINT, 2.1),
        ])
    curve = [(x(lon), y(1000 * flux)) for lon, flux in nodes]
    fig.marks.extend([
        line(curve[1:-1], AMBER, 3),
        line(curve[:2], AMBER, 2.5, '7 5'),
        line(curve[-2:], AMBER, 2.5, '7 5'),
        label(91, 177, f'Fixed peak   {model_peak:.1f}', 17, AMBER, weight=500),
        label(91, 243, f'2025 bin peak   {raw_peak:.1f}', 17, MINT, weight=500),
    ])
    return fig.svg()


def mass(d):
    point = d['secondary']
    limit, published = point['massMg'], point['flux'] * 1000
    values = d['mass']
    model = next(r['primary'] * 1000 for r in values if r['thresholdMg'] == limit)
    fig = Figure('Flux above each mass threshold', 'Meteoroids per 1,000 km² per hour at maximum activity',
                 'Log scales', f'At {limit:g} mg the published reference is {published:.2f} '
                 f'and the adopted mass law gives {model:.2f} per 1,000 km² per hour.')
    sx, sy = scale(log10(0.022), 3, 79, 806), scale(-3, 2, 402, 134)
    def x(mg):
        return sx(log10(mg))

    def y(rate):
        return sy(log10(rate))

    fig.axes(x, y, [0.022, 0.1, 0.3, 1, 10, 100, 1000],
             [0.001, 0.01, 0.1, 1, 10, 100], str)
    fig.key(30, 's = 1.80', AMBER, width=3)
    fig.key(191, 's = 1.75', MINT, '7 5')
    fig.marks.append(label(395, 105, 'Published estimate at 0.3 mg', color=INK))
    for key, color, dash in [('primary', AMBER, ''), ('alternate', MINT, '7 5')]:
        fig.marks.append(line(((x(r['thresholdMg']), y(r[key] * 1000)) for r in values),
                              color, 2.8, dash))
    for cx, cy in [(375, 100), (x(limit), y(published))]:
        fig.marks.append(f'<path d="M{cx:.2f},{cy:.2f}m0,-6l6,6 -6,6 -6,-6z" '
                         f'fill="{INK}" stroke="#101521" stroke-width="1.3"/>')
    fig.marks.extend([
        label(471, 167, f'At {limit:g} mg', 18, INK, weight=500),
        label(471, 221, f'Published {published:.2f}   ·   Model {model:.2f}', 16, INK),
    ])
    return fig.svg('Minimum mass (mg)')


def charts(d) -> dict[str, str]:
    return {'annual.svg': annual(d), 'shape.svg': shape(d),
            'validation.svg': validation(d), 'mass.svg': mass(d)}
