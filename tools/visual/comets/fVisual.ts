import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, type Page } from '@playwright/test'
import { runnerImport } from 'vite'
import {
  appFrame,
  compare,
  installClock,
  move,
  openApp,
  openStudy,
  profile,
  rewind,
  setShot,
  studyFrame,
  watch,
} from './fCapture.ts'
import { references, type PlateId } from './reference.ts'
import type { Case } from './fScenes'
import { writeBook } from './fBook.ts'
import { recordPair } from './fMovies.ts'

const { values } = parseArgs({
  options: { url: { type: 'string' }, study: { type: 'string' }, out: { type: 'string' } },
})
function local(value?: string) {
  assert(value, 'Provide --url and --study')
  const u = new URL(value)
  assert(
    u.protocol === 'http:' &&
      u.hostname === '127.0.0.1' &&
      !u.username &&
      !u.password &&
      !u.search &&
      !u.hash &&
      u.pathname.endsWith('/'),
    'Use local build roots',
  )
  return u
}
const url = local(values.url),
  study = local(values.study)
assert(values.out, 'Specify a fresh output directory')
const folder = resolve(values.out)
await mkdir(resolve(folder, '..'), { recursive: true })
await mkdir(folder)
const raw = join(folder, 'frames'),
  skies = join(folder, 'skies'),
  plates = join(folder, 'plates')
await mkdir(raw)
await mkdir(skies)
execFileSync(process.execPath, ['tools/visual/comets/build.ts', '--out', plates], {
  stdio: 'inherit',
})
const { module: config } = await runnerImport<typeof import('./fScenes')>(
  './tools/visual/comets/fScenes.ts',
  { configFile: false },
)
const cases = config.cases()
type Difference = Awaited<ReturnType<typeof compare>>
export interface VisualRecord {
  key: string
  id: PlateId
  treatment: Case['treatment']
  fov: number
  utc: number
  view: Case['scene']['view']
  readings: string
  difference: Difference
}
export interface Sequence {
  from: PlateId
  to: PlateId
  frames: { key: string; utc: number; difference: Difference }[]
}
const records: VisualRecord[] = []
const sequences: Sequence[] = []
const faults: string[] = []
const browser = await chromium.launch({
  args: [
    '--enable-gpu',
    process.platform === 'darwin' ? '--use-angle=metal' : '--enable-unsafe-swiftshader',
  ],
})
const report = {
  version: browser.version(),
  viewport: profile.viewport,
  url: url.href,
  study: study.href,
  records,
  sequences,
  movies: [] as Awaited<ReturnType<typeof recordPair>>[],
  faults,
  completed: false,
}
const save = async (key: string, buf: Buffer) => writeFile(join(raw, key + '.png'), buf)
const read = (key: string) => readFile(join(raw, key + '.png'))
const persist = () => writeFile(join(folder, 'visual.json'), JSON.stringify(report, null, 2) + '\n')
async function agree(p: Page, a: Buffer, b: Buffer, label: string) {
  if (a.equals(b)) return { changed: 0, peak: 0, mae: 0 }
  const diff = await compare(p, a, b)
  assert.equal(diff.changed, 0, label + ' · ' + JSON.stringify(diff))
  return diff
}
async function production(p: Page, spec: Case) {
  const file = join(skies, spec.key + '.emberwane.json')
  await writeFile(file, JSON.stringify(spec.sky))
  watch(p, url, faults)
  return openApp(p, url, spec.key, file)
}
async function still(s: Page, spec: Case) {
  const { key, id, fov, treatment, scene } = spec
  const p = await browser.newPage(profile)
  try {
    const [readings] = await Promise.all([production(p, spec), setShot(s, scene)])
    const utc = scene.anchorUtcMs
    const [app, integrated] = await Promise.all([
      appFrame(p, utc),
      studyFrame(s, 'integrated', utc),
    ])
    const previous = await studyFrame(s, 'refined2', utc)
    const dark = await studyFrame(s, 'sky', utc)
    await Promise.all([
      save(key + '-app', app),
      save(key + '-integrated', integrated),
      save(key + '-ii', previous),
      save(key + '-sky', dark),
    ])
    const difference = await compare(s, app, integrated, dark)
    records.push({ key, id, treatment, fov, utc, view: scene.view, readings, difference })
    console.log(key, difference)
    await persist()
    assert.equal(difference.changed, 0, key + ' · main sky differs from Integrated')
  } finally {
    await p.close()
  }
}

async function sequence(s: Page, from: PlateId, to: PlateId) {
  const p = await browser.newPage(profile)
  const spec = cases.find((c) => c.key === from + '-32')!
  const steps = 30,
    start = spec.scene.anchorUtcMs,
    dt = (Date.parse(references[to].utc) - start) / steps
  const turn: Sequence = { from, to, frames: [] }
  sequences.push(turn)
  try {
    await Promise.all([production(p, spec), setShot(s, spec.scene)])
    await installClock(p)
    for (let i = 0; i <= steps; i++) {
      const utc = start + dt * i,
        key = from + '-t' + i
      if (i > 0) await move(p, dt)
      const [app, check] = await Promise.all([appFrame(p, utc), studyFrame(s, 'integrated', utc)])
      await save(key + '-app', app)
      await save(key + '-ii', await studyFrame(s, 'refined2', utc))
      if (!app.equals(check)) await save(key + '-integrated', check)
      const difference = await agree(s, app, check, key)
      turn.frames.push({ key, utc, difference })
      if (i === steps) {
        await agree(s, app, await read(to + '-32-app'), key + ' direct opening')
        await agree(s, app, await rewind(p, utc), key + ' rewind')
      }
    }
    console.log(from + ' → ' + to, turn.frames.length, 'matched samples, direct opening and rewind')
    await persist()
  } finally {
    await p.close()
  }
}
try {
  const s = await browser.newPage(profile)
  watch(s, study, faults)
  await openStudy(s, study)
  for (const c of cases) await still(s, c)
  const source = (key: string) => records.find((r) => r.key === key)!.difference.lift!
  for (const k of ['H1-32', 'N4-32', 'M2-32', 'M4-32'])
    assert(records.find((r) => r.key === k)!.difference.visible! > 0, k + ' missing comet signal')
  assert(source('N3-32') < source('N4-32'), 'Twilight')
  assert(source('H1-32-urban') < source('H1-32'), 'City')
  assert(source('M2-32-valley') > 0 && source('M2-32-valley') < source('M2-32'), 'Ridge')
  assert(
    source('N4-32-cloud') > 0 &&
      source('N4-32-cloud') < source('N4-32') &&
      source('N4-32-cloud') < source('N4-32-gap'),
    'Cloud and gap',
  )
  await sequence(s, 'N3', 'N4')
  await sequence(s, 'M3', 'M4')
  assert.deepEqual(faults, [])
  await s.close()
  await writeBook(folder, records, sequences, browser)
  for (const turn of sequences) report.movies.push(await recordPair(browser, folder, turn))
  report.completed = true
  console.log('Verified visual comparison · ' + join(folder, 'Comets.html'))
} finally {
  await persist()
  await browser.close()
}
