// Serial jobs on the same study snapshot. A failed attempt stays available
// for diagnosis, and an incomplete directory never receives a final report.
import { spawnSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { resolve, join, dirname } from 'node:path'
import { parseArgs } from 'node:util'
import assert from 'node:assert/strict'
import { matrix } from './qualificationPlan.ts'

const { values } = parseArgs({
  options: {
    out: { type: 'string' },
    url: { type: 'string', default: 'http://127.0.0.1:5196/' },
    full: { type: 'boolean' },
    quick: { type: 'boolean' },
  },
})
assert(
  values.out && !(values.full && values.quick),
  'Use --out <new directory> [--quick|--full] [--url <local study>]',
)
const url = new URL(values.url)
assert(
  url.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(url.hostname) &&
    !url.username &&
    !url.password,
)
const out = resolve(values.out)
const quick = !values.full
const config = matrix(quick)
const duration = quick ? ['--quick'] : []
const study = ['--url', url.href]
await mkdir(dirname(out), { recursive: true })
await mkdir(out)
const npm = process.env.npm_execpath
assert(npm, 'Run via npm run qualify:clouds')
function job(script: string, dir: string, ...args: string[]) {
  const run = spawnSync(
    process.execPath,
    [npm!, 'run', script, '--', '--out', join(out, dir), ...args],
    { stdio: 'inherit' },
  )
  if (run.error) throw run.error
  if (run.status !== 0) throw Error('Qualification interrupted at ' + script + ' ' + dir)
}
console.log(config.mode, out)
job('qualify:cloud-science', 'science')
for (const dpr of ['1', '2'])
  job(
    'bench:profiles',
    'gpu' + dpr,
    ...study,
    '--qualification',
    '--dpr',
    dpr,
    '--repeats',
    String(config.repeats),
  )
job('qualify:cloud-playback', 'playback', ...study, ...duration)
for (const engine of ['chromium', 'webkit', 'firefox']) {
  job(
    'qualify:cloud-interaction',
    engine,
    ...study,
    '--engine',
    engine,
    '--cycles',
    engine === 'chromium' ? String(config.cycles) : '2',
  )
}
job('qualify:cloud-visual', 'visual', ...study, ...duration)
job('report:cloud-qualification', '.')
