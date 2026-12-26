// Cumulative solo programs on identical frozen inputs. Keep terrain and
// the captured celestial image in each draw. Independent medians are not
// additive. Switching a program changes compiler decisions and GPU load.
import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { parseArgs } from 'node:util'
import type { CompositeStage } from '../../../src/renderer/clouds/profiles.ts'
import { chromiumOptions, openStudy, select } from './playbackTrial.ts'
import { requestTrial } from './profileTiming.ts'
import { withRegions } from './lab.ts'

const {
  values: { out: destination, url: base, dpr },
} = parseArgs({
  options: {
    out: { type: 'string' },
    url: { type: 'string', default: 'http://127.0.0.1:5196/' },
    dpr: { type: 'string', default: '2' },
  },
})
assert(destination && (dpr === '1' || dpr === '2'))
const url = new URL(base)
assert(
  url.protocol === 'http:' &&
    !url.username &&
    !url.password &&
    ['localhost', '127.0.0.1'].includes(url.hostname),
)
url.search = '?phase=c545'
const out = resolve(destination)
await mkdir(out)
const browser = await chromium.launch(chromiumOptions)
try {
  const { p, device, errors, warnings } = await openStudy(browser, url, /C\.5\.4\.5/, Number(dpr))
  assert(device.gpuTimer, 'GPU timing unavailable')
  const results = []
  for (const id of ['CL24', 'CL23', 'CL06', 'CL22', 'CL03', 'CL33']) {
    const shot = await select(p, id)
    const stages: CompositeStage[] = ['copy', 'blend', 'detect', 'beam', 'complete']
    const sample = async (stage: CompositeStage, field = shot.field) =>
      p.evaluate(
        async ({ stage, field, req, at }) => {
          const s = window.cloudStudy
          Object.assign(s.settings, req, { field })
          s.seek(at - s.scene.startUtcMs)
          await s.settle()
          if (s.utcMs !== at || s.settings.split || s.playing || !s.ready)
            throw Error('Wrong diagnostic pose')
          window.cloudProbeStage = stage
          try {
            // A new kernel may need compilation. Keep that first draw separate.
            await window.measureCloudPasses!(s, 1)
            const passes = await window.measureCloudPasses!(s, 5)
            return { stage, passes }
          } finally {
            delete window.cloudProbeStage
            await s.settle()
          }
        },
        { stage, field, req: requestTrial('detail', 'auto'), at: shot.at },
      )
    const draws = []
    for (const stage of stages) draws.push(await sample(stage))
    const edits = []
    if (id === 'CL24')
      for (const count of [1, 8, 0] as const) {
        const field = count === 0 ? shot.field : withRegions(shot.field, shot.view, shot.at, count)
        edits.push({ count, field, ...(await sample('complete', field)) })
      }
    assert.deepEqual(errors, [])
    results.push({ id, shot, draws, edits })
    console.log(id, ...draws.map((row) => row.passes.composite.median.toFixed(3)))
  }
  await writeFile(
    join(out, 'results.json'),
    JSON.stringify({ device, warnings: [...warnings], results }, null, 2),
  )
} finally {
  await browser.close()
}
