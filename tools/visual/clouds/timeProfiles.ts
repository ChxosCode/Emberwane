// Run one graphics job at a time. All comparisons use complete single views.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from '@playwright/test'
import { chromiumOptions, measureTrial, openStudy, select } from './playbackTrial.ts'
import { benchmarkSettings as profileSettings } from './profiles.ts'
import {
  aggregate,
  candidates,
  mainProfiles,
  panShot,
  primaryScenes,
  requestTrial,
  trialOrder,
  verifyProfileSweep,
  verifyProfiles,
  type Candidate,
  type ProfileTimingResult,
  type Run,
} from './profileTiming.ts'
import { timingReport } from './profileTimingReport.ts'

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5196/' },
    out: { type: 'string' },
    dpr: { type: 'string', default: '1' },
    scenes: { type: 'string' },
    profiles: { type: 'string' },
    repeats: { type: 'string', default: '4' },
    bytes: { type: 'boolean' },
    motion: { type: 'boolean' },
    fixed: { type: 'boolean' },
    qualification: { type: 'boolean' },
    'pace-all': { type: 'boolean' },
  },
})
const url = new URL(values.url)
assert(
  url.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(url.hostname) &&
    !url.password &&
    !url.username,
  'Use a loopback study URL',
)
const qualification = values.qualification ?? false
const edition = qualification ? 'C.5.5' : 'C.5.4.5'
url.search = qualification ? '?phase=c55' : '?phase=c545'
const dpr = Number(values.dpr)
const repeats = Number(values.repeats)
const ids = values.scenes?.split(',') ?? primaryScenes
const profiles =
  (values.profiles?.split(',') as Candidate[] | undefined) ??
  (qualification ? (['balanced', 'linear'] as Candidate[]) : [...mainProfiles])
assert(
  values.out &&
    [1, 2].includes(dpr) &&
    ids.length === new Set(ids).size &&
    ids.every((id) => /^CL(0[1-9]|[12][0-9]|3[0-5])$/.test(id) && id !== 'CL12') &&
    Number.isInteger(repeats) &&
    repeats >= 1 &&
    repeats <= 8 &&
    !(values.fixed && values.motion),
  'Use --out <new folder> [--dpr 1|2] [--scenes CL03,CL24] [--profiles <list>] [--repeats 1…8] [--fixed|--motion] [--pace-all] [--bytes]',
)
assert(
  profiles.length === new Set(profiles).size && profiles.every((t) => candidates.includes(t)),
  'Choose unique profiles from ' +
    candidates.join(', ') +
    '. Clear always runs. The first profile sets the comparison baseline.',
)
const out = resolve(values.out)
const precision = values.bytes ? 'byte' : 'auto'
const paceAll = !!values['pace-all']
// Qualification repeats both fixed and panning runs with the same profiles.
// The default adds two exploratory live pans after the fixed shots. A custom
// experiment is stationary unless explicitly requested. Motion is reported
// separately so a one-round pan never dilutes the primary paired comparison.
const pans = values.motion
  ? ids
  : values.fixed || values.scenes || values.profiles
    ? []
    : ['CL24', 'CL31']
const shots = [
  ...ids.map((id) => ({ id, motion: false })),
  ...pans.map((id) => ({ id, motion: true })),
]
await mkdir(dirname(out), { recursive: true })
await mkdir(out)
const browser = await chromium.launch(chromiumOptions)
try {
  const { p, device, errors, warnings } = await openStudy(
    browser,
    url,
    edition === 'C.5.5' ? /C\.5\.5/i : /C\.5\.4\.5/i,
    dpr,
  )
  const results: ProfileTimingResult[] = []
  let windows = 0
  for (const { id, motion } of shots) {
    const base = await select(p, id)
    const shot = motion ? panShot(base) : base
    const rounds: Run[][] = []
    for (let n = 0; n < (motion && !qualification ? 1 : repeats); n++) {
      const runs: Run[] = []
      for (const trial of trialOrder(profiles, n)) {
        const row = await measureTrial(
          p,
          shot,
          requestTrial(trial, precision),
          !motion && n === 0,
          device.gpuTimer,
          n === 0 || paceAll,
        )
        assert.deepEqual(errors, [])
        runs.push({ trial, ...row })
        console.log(
          id,
          motion ? 'pan' : 'fixed',
          n + 1,
          trial,
          row.timed?.gpu?.median.toFixed(2) ?? 'No GPU timing',
        )
      }
      rounds.push(runs)
    }
    const result: ProfileTimingResult = {
      ...(qualification && { motionRepeats: repeats }),
      ...shot,
      motion,
      profiles,
      precision,
      dpr,
      timer: device.gpuTimer,
      paceAll,
      rounds,
      comparisons: aggregate(rounds, profiles[0]!),
    }
    windows += verifyProfiles(result)
    results.push(result)
    const data = {
      edition,
      device,
      chromium: browser.version(),
      quality: 'standard',
      precision,
      ids,
      pans,
      profiles,
      profileSettings,
      repeats,
      paceAll,
      windows,
      warnings: [...warnings],
      results,
    } as const
    if (results.length === shots.length) verifyProfileSweep(data)
    await writeFile(join(out, 'results.json'), JSON.stringify(data, null, 2))
    await writeFile(join(out, 'index.html'), timingReport(results, edition))
  }
  console.log('Verified', windows, 'playback windows')
} finally {
  await browser.close()
}
