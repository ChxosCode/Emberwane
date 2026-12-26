import { access, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Capture } from './gallery.ts'
import { renderingLabel, type LightingView } from './lighting.ts'
import type { measureLighting } from './lightingTiming.ts'

type Row = LightingView & Awaited<ReturnType<typeof measureLighting>>
function escape(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

async function timings(dir: string, level: number, atmosphere = false) {
  const folder = (atmosphere ? 'air' : 'gpu') + level
  const file = join(dir, folder, 'results.json')
  if (!existsSync(file)) return ''
  const report: { results: { id: string; rows: Row[] }[] } = JSON.parse(
    await readFile(file, 'utf8'),
  )
  const ms = (x?: number) => x?.toFixed(2) ?? '—'
  const mib = (x: number) => (x / 2 ** 20).toFixed(2)
  const rows = report.results.flatMap((scene) =>
    scene.rows.map((row) => {
      const data = [
        scene.id,
        renderingLabel(row),
        ms(row.warm?.combined.median),
        ms(row.rebuilt?.combined.median),
        ms(row.live.gpu?.median),
        ms(row.live.gpu?.p95),
        mib(row.resources.bytes),
        mib(row.actions.split.bytes),
      ]
      return '<tr>' + data.map((t) => '<td>' + escape(t) + '</td>').join('') + '</tr>'
    }),
  )
  return `<h3>${atmosphere ? 'Atmosphere with Hybrid' : 'Lighting'} · ${level}× pixel ratio · <a href="${folder}/results.json">Raw timings</a></h3>
  <div class="wrap"><table>
    <thead><tr><th>Scene</th><th>Light · air</th><th>Warm</th><th>Rebuild</th><th>Live</th><th>Live p95</th><th>Solo MiB</th><th>Split MiB</th></tr></thead>
    <tbody>${rows.join('')}</tbody>
  </table></div>`
}

export async function lightingIndex(dir: string) {
  const links = []
  for (const folder of ['stills', 'motion']) {
    await access(join(dir, folder, 'index.html'))
    const { results }: { results: Capture[] } = JSON.parse(
      await readFile(join(dir, folder, 'results.json'), 'utf8'),
    )
    const preview = results[0]?.images[1]?.file
    if (!preview || !/^(frames\/)?[\w-]+\.(png|jpg)$/.test(preview))
      throw Error('Missing local preview')
    await access(join(dir, folder, preview))
    const label = folder === 'stills' ? 'Compare stills' : 'Replay motion'
    links.push(
      `<a class="card" href="${folder}/index.html"><img alt="" src="${folder}/${preview}"><span>${label} ↗</span><small>${results.length} comparisons</small></a>`,
    )
  }
  const tables = (
    await Promise.all([
      timings(dir, 1),
      timings(dir, 2),
      timings(dir, 1, true),
      timings(dir, 2, true),
    ])
  ).join('')
  const content = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cloud light · Emberwane C.5.3</title>
<style>
*{box-sizing:border-box} :root{color-scheme:dark;background:#101113;color:#f3f4f5;font:15px/1.52 system-ui,sans-serif}
body{max-width:1120px;margin:auto;padding:clamp(16px,4vw,50px)}
h1,h2,h3{font-weight:550;line-height:1.2;letter-spacing:-.02em}
small,p{color:#c3c7cd} p{max-width:80ch}
nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr));gap:18px;margin:24px 0}
a{color:inherit;text-underline-offset:4px} .card{background:#202226;text-decoration:none;padding-bottom:15px}
.card:hover{background:#303438} .card span, .card small{display:block;padding:0 16px} .card span{font-size:18px;font-weight:550}
img{width:100%;aspect-ratio:8/5;display:block;margin-bottom:12px}
.wrap{overflow:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
td,th{white-space:nowrap;border-bottom:1px solid #32353a;padding:7px;text-align:right}td:nth-child(-n+2),th:nth-child(-n+2){text-align:left}
</style>
<main><small>EMBERWANE / CLOUD STUDY C.5.3</small><h1>Cloud lighting and atmospheric depth</h1>
<p>Drag the divider to compare the same sky. Select the same light on both sides to isolate the atmosphere, or match the air to inspect shadows. See CL03 for both Sculpted and Specialized. In CL06 and CL22, use the peak buttons to inspect the crossing.</p>
<nav>${links.join('')}</nav>
${
  tables
    ? `<h2>Rendering cost</h2>
<p>GPU milliseconds per draw at Standard quality. Warm and Rebuild show median combined draws at a fixed instant. Rebuild includes generating the shadow field every draw. Live timings cover whole rendering frames during playback. A dash means the measurement was unavailable or inapplicable.</p>
<p>MiB estimates cover cloud targets, the captured sky and cloud textures. Split adds the Hybrid view. See the raw results for component timings, edits, seeks and field updates.</p>${tables}`
    : ''
}
</main></html>`
  await writeFile(join(dir, 'index.html'), content, { flag: 'wx' })
}
