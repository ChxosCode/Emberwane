import type { Field, FieldDrawing } from './geometry'
import { references, type PlateId } from './reference.ts'

type Sheet = { field: FieldDrawing; file: string; uri: string }
const notes: Record<PlateId, [string, string]> = {
  N1: [
    'First light',
    'A small, bright concentration above the northeast horizon. The short pale stroke nearly disappears into the sky.',
  ],
  N2: [
    'A July evening',
    'The pale dust tilts to the right. Look higher and to its left for the subtler ion branch.',
  ],
  N3: ['Early twilight', 'A pale diagonal just emerges out of a luminous northwest sky.'],
  N4: [
    'NEOWISE',
    'A feather of dust, brighter along one edge. Follow it until you can no longer tell where it ends.',
  ],
  H1: [
    'Hale-Bopp',
    'Two tails part near a compact head. A narrow blue branch rises more steeply than the warmer dust fan.',
  ],
  H2: [
    'One week later',
    'The head sits farther left in the fixed view. The stellar pattern behind the two tails has changed.',
  ],
  M1: [
    'The first bend',
    'A curved plume turns across the sunset. The brightest part is close to the horizon.',
  ],
  M2: ['McNaught', 'An uneven fan rises over water. Dark lanes break up the sweep of the dust.'],
  M3: [
    'Before setting',
    'An arc of pale light rises from a bright head low above the western ridge.',
  ],
  M4: [
    'After setting',
    'The head is below the geometric horizon. Bands of dust remain above the ridge.',
  ],
}
const designations = { N: 'C/2020 F3', H: 'C/1995 O1', M: 'C/2006 P1' } as const
const nameOf = (id: PlateId) =>
  id.startsWith('N') ? 'NEOWISE' : id.startsWith('H') ? 'Hale-Bopp' : 'McNaught'
const degrees = (n: number) => n.toFixed(2).replace('-', '−') + '°'
function time(id: PlateId) {
  const [date, utc] = references[id].utc.split('T')
  return date + ' · ' + utc!.slice(0, 5) + ' UTC'
}

export function book(plates: Sheet[], css: string, reader: string) {
  const take = (id: PlateId, d: Field = 32) =>
    plates.find((x) => x.field.id === id && x.field.degrees === d)!
  const figure = (id: PlateId, d: Field = 32) => {
    const { uri, field: f } = take(id, d)
    const ref = references[id]
    const c = f.center
    const [title, note] = notes[id]
    return `<figure class="plate" data-field="${d}" data-id="${id}">
   <button class="open" aria-label="Enlarge ${nameOf(id)} · ${id} · ${d} degrees" aria-haspopup="dialog">
    <img src="${uri}" width="1600" height="1000" alt="${nameOf(id)}. ${note}">
    ${ref.alt > 0 ? `<span class="locator" aria-hidden="true" style="left:${c.u * 100}%;top:${c.v * 100}%"></span>` : ''}
    <span class="tag" aria-hidden="true">${id}  /  ${d}°</span><span class="expand" aria-hidden="true">↗</span>
   </button>
   <figcaption><div class="label"><strong>${title}</strong><span>${ref.site.name}</span></div>
   <time datetime="${ref.utc}">${time(id)}</time>
   <p>${note}</p></figcaption></figure>`
  }
  const all = Object.keys(references) as PlateId[]
  const rows = all
    .map((id) => {
      const v = references[id]
      const p = take(id)
      return `<tr><th scope="row">${id} · ${v.site.name}</th><td>${time(id)}</td><td>${degrees(v.az)}</td><td>${degrees(v.alt)}</td><td>${degrees(p.field.sun.altitudeDeg)}</td><td>${degrees(v.elongation)}</td><td>${v.delta.toFixed(3)}</td><td>${v.r.toFixed(3)}</td><td>${degrees(v.antiSunPA)}</td></tr>`
    })
    .join('')
  const group = (id: PlateId, n: number, headline: string) =>
    `<div class="eyebrow">0${n} &nbsp; / &nbsp; ${designations[id[0] as keyof typeof designations]}</div><h2>${nameOf(id)} <em>· ${headline}</em></h2>`
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Three comets, one scale · Emberwane</title><style>${css}</style></head>
<body id="top">
<header><div class="row"><strong>EMBERWANE <span> / </span> SKY STUDIES</strong>
<nav aria-label="Chapters"><a href="#compare">Compare</a><a href="#neo">NEOWISE</a><a href="#hale">Hale-Bopp</a><a href="#mc">McNaught</a><a href="#data">Field notes</a></nav></div></header>
<main>
<section id="compare">
<div class="eyebrow">14 A &nbsp; / &nbsp; ART DIRECTION &nbsp; / &nbsp; 16 PLATES</div>
<h1>Three comets, <em>one scale</em></h1>
<p class="intro">Compare the faint edge of a plume, the space between two tails and the fan that outlives a sunset. Each illustration uses a dated position from JPL Horizons. Brightness, tails and terrain are artistic interpretations.</p>
<div class="options">
<fieldset><legend>Vertical field</legend>
${([72, 32, 12] as const).map((d, i) => `<label><input type="radio" name="field" value="${d}" ${i === 1 ? 'checked' : ''}><span>${d}° · ${['Wide', 'Study', 'Detail'][i]}</span></label>`).join('')}
</fieldset><label class="mark"><input type="checkbox" id="locate"> Locate heads</label></div>
<div class="three">${([72, 32, 12] as const).map((d) => (['N4', 'H1', 'M2'] as const).map((id) => figure(id, d)).join('')).join('')}</div>
<div class="ruler"><div><i id="bar"></i> 5° at frame center</div><span>16:10 perspective · Choose a plate to enlarge it.</span></div>
<p class="reason"><b>How to look</b> Start at 72°, Emberwane’s usual opening field. At 32° compare the silhouettes. At 12° inspect the inner structure. Each field reframes the same instant. Long tails extend beyond the detail frame.</p>
</section>
<section id="neo">${group('N1', 1, 'How much can you see?')}
<p class="intro">The same observer traced about 1.5° at dawn on July 7 and about 10° at nightfall on July 14, 2020. Viewing geometry and sky conditions also changed. Look for the first estimate in N1 and the second in N4.</p>
<div class="two">${figure('N1') + figure('N2')}</div>
<h3>Forty-five minutes of twilight</h3>
<p>Compare N3 and N4 in the same direction. The head sinks as the sky darkens. Notice how much more of the dust you can follow. This pair illustrates a contrast change using two different instants. It cannot isolate the effect of brightness alone.</p>
<div class="two">${figure('N3') + figure('N4')}</div>
<aside><b>Observer’s notes</b> The date at Duluth is still July 14 in N3 and N4. N2 uses the UTC equivalent of a July 12 photograph. The Duluth coordinates are approximate. The other times are study choices. Keep the second dust band subtle. A faint ion tail is a separate structure.</aside>
<div class="sources"><a href="https://skyandtelescope.org/astronomy-news/comet-neowise-delights-at-dawn/">King · Dawn account</a><a href="https://skyandtelescope.org/astronomy-news/observing-news/comet-neowise-dazzles-at-dusk/">King · Evening account</a><a href="https://science.nasa.gov/image-article/apod-2020-july-16-the-long-tails-of-comet-neowise/">NASA · Deep exposure</a></div>
</section>
<section id="hale">${group('H1', 2, 'Two tails, two materials')}
<p class="intro">Find the dark wedge between reflected sunlight in the dust and the cooler ion branch. In a March 30 visual report both tails reached about 13°, with a 26° separation between their reported directions.</p>
<div class="two">${figure('H1') + figure('H2')}</div>
<aside><b>Evidence boundary</b> The two California times follow Greg Lyzenga’s one-minute and five-minute guided photographs, using approximate sites. The 13° estimates came from a different observer and time. The illustrated angle varies along each tail. The luminous center suggests an unresolved inner coma.</aside>
<div class="sources"><a href="https://www.physics.hmc.edu/faculty/lyzenga/lyzenga_files/halebopp.html">Lyzenga · California sequence</a><a href="https://ntrs.nasa.gov/api/citations/19980018179/downloads/19980018179.pdf#page=49">ICQ · Printed page 93</a><a href="https://science.nasa.gov/image-article/apod-2022-april-8-hale-bopp-the-great-comet-of-1997/">NASA · Ten-minute exposure</a></div>
</section>
<section id="mc">${group('M1', 3, 'Beyond the horizon')}
<p class="intro">David Seargent described a curved tail of roughly 10° and, on the next evening, a band tracing at least 30° along the bend. Follow the bright inner edge before looking for the fine streaks in the fan.</p>
<div class="two">${figure('M1') + figure('M2')}</div>
<h3>The head sets first</h3><p>Same camera at Paranal, thirty minutes apart. The head goes from 3.80° above the geometric horizon to 1.63° below it. A visible section of dust survives. The Chilean evening is January 17 on both plates.</p>
<div class="two">${figure('M3') + figure('M4')}</div>
<aside><b>Keep this comparison</b> The two ESO photographs establish the sequence. The times and the shape of the fan are our choices. An observer can see a tail even when centering the head would aim below the horizon.</aside>
<div class="sources"><a href="https://www.shopplaza.nl/astro/cometobs/06P1OBS.HTM">Field log · SEA</a><a href="https://www.eso.org/public/images/eso0705g/">ESO · Head visible</a><a href="https://www.eso.org/public/images/eso0705f/">ESO · After setting</a></div>
</section>
<section id="data"><div class="eyebrow">04 &nbsp; / &nbsp; SITE AND TIME</div><h2>Field notes</h2>
<p class="intro">Azimuth runs clockwise from north. Altitude is relative to the ideal horizon, with no atmospheric refraction. Elongation is the separation from the Sun. PA gives the projected anti-solar direction east from celestial north. It is a guide to the ion tail.</p>
<div class="scroll" role="region" tabindex="0" aria-label="Ten sightlines, scroll horizontally for more columns"><table><thead><tr><th>Plate · site</th><th>UTC</th><th>Azimuth</th><th>Altitude</th><th>Sun alt.</th><th>Elongation</th><th>Earth · au</th><th>Sun · au</th><th>PA</th></tr></thead><tbody>${rows}</tbody></table></div>
<h3>What would a selected comet tell us?</h3>
<p>At N4, selecting NEOWISE could show “Northwest · 10.65° above the horizon” and explain that the head is low in twilight. Details could give the distance, solar elongation and the source of a brightness estimate. At M4, the useful answer changes to “Head below the horizon · part of the tail may still be visible.” These are proposed readings for the existing star card.</p>
<h3>How to interpret the plates</h3>
<p>Positions are rounded NASA/JPL Horizons calculations for five approximate sites. Emberwane supplies the Sun’s position and transforms the stars. The illustrations interpret twilight color, visibility, texture and the extent of each plume. Photographs and visual estimates serve different purposes. Neither the weather nor the brightness of a particular night has been reconstructed.</p>
<p>Comet total magnitude cannot tell us how far the tail will be visible. For N1, the returned magnitude model gives +6.03 while Bob King estimated approximately +1.4 that dawn. These estimates differ in method and circumstances. No global brightness correction was inferred.</p>
<div class="sources"><a href="https://ssd.jpl.nasa.gov/horizons/manual.html">JPL · Observer quantities</a><a href="https://britastro.org/2018/the-visual-observation-of-comets">BAA · Visual observing</a><a href="https://www.aanda.org/articles/aa/pdf/2025/03/aa53458-24.pdf">Moreno · Dust-tail models</a></div>
<footer><p>Original Emberwane study plates. Star positions projected from the Emberwane subset of <a href="https://github.com/astronexus/HYG-Database/tree/main/hyg/CURRENT">HYG 4.1 by David Nash</a>. The adapted star data retain <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. No reference photographs are embedded. All plates work offline. Opening a source page requires a connection.</p><a href="#top">Back to comparison ↑</a></footer>
</section></main>
<dialog aria-labelledby="caption"><div class="row"><span id="caption"></span><form method="dialog"><button>Close ×</button></form></div><div class="enlargement"><img id="large" alt=""></div><p id="note"></p></dialog>
<script>${reader}</script></body></html>`
}
