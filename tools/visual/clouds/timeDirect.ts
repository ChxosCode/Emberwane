// Pair two complete views, preserving the physical shot and the full
// measurement windows. Wall pacing uses a separate run without timer queries.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from '@playwright/test'
import { chromiumOptions, measureTrial, openStudy, select } from './playbackTrial.ts'
import { variation } from './reconstructionTiming.ts'
import { requestTrial } from './profileTiming.ts'

const { values } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5196/' },
    scenes: { type: 'string', default: 'CL22,CL06,CL36,CL23,CL38' },
    repeats: { type: 'string', default: '3' },
    dpr: { type: 'string', default: '1' },
    out: { type: 'string' },
  },
})
const url = new URL(values.url)
assert(
  url.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(url.hostname) &&
    !url.username &&
    !url.password,
  'Use a loopback study URL',
)
url.search = '?phase=d1'
const dpr = Number(values.dpr),
  repeats = Number(values.repeats),
  ids = values.scenes.split(',')
assert(
  values.out &&
    [1, 2].includes(dpr) &&
    Number.isInteger(repeats) &&
    repeats >= 1 &&
    repeats <= 8 &&
    ids.length === new Set(ids).size &&
    ids.every((s) => /^CL(0[1-9]|1[013-9]|2[0-9]|3[0-8])$/.test(s)),
  'Use --out <new folder> [--dpr 1|2] [--scenes CL22,CL06,CL36,CL23,CL38] [--repeats 1…8]',
)
const out = resolve(values.out)
await mkdir(dirname(out), { recursive: true })
await mkdir(out)
type Mode = 'previous' | 'direct'
type Run = Awaited<ReturnType<typeof measureTrial>>
const browser = await chromium.launch(chromiumOptions)
try {
  const { p, device, errors, warnings } = await openStudy(browser, url, /D\.1/, dpr)
  const results = []
  const request = requestTrial('balanced', 'auto')
  for (const id of ids) {
    const shot = await select(p, id)
    const rounds: { reverse: boolean; previous: Run; direct: Run }[] = []
    function run(directMode: Mode) {
      return measureTrial(p, shot, { ...request, directMode }, false, device.gpuTimer, true)
    }
    for (let i = 0; i < repeats; i++) {
      const reverse = i % 4 === 1 || i % 4 === 2
      const first = await run(reverse ? 'direct' : 'previous')
      const next = await run(reverse ? 'previous' : 'direct')
      const [previous, direct] = reverse ? [next, first] : [first, next]
      assert.deepEqual(errors, [])
      for (const item of [previous, direct]) {
        assert.deepEqual(item.solo.widths, [448])
        assert.equal(item.solo.historyBytes, 0)
        assert(item.pacing?.cadence)
      }
      assert.deepEqual({ ...previous.actual, directMode: 'direct' }, direct.actual)
      rounds.push({ reverse, previous, direct })
    }
    function compare(get: (v: Run) => number) {
      const old = rounds.map((r) => get(r.previous)),
        current = rounds.map((r) => get(r.direct))
      return {
        previous: variation(old),
        direct: variation(current),
        paired: variation(current.map((n, i) => n - old[i]!)),
      }
    }
    const gpuMs = device.gpuTimer ? compare((r) => r.timed!.gpu!.median) : null
    const drawsPerSecond = compare((r) => r.pacing!.cadence!.perSecond)
    const intervalP95Ms = compare((r) => r.pacing!.cadence!.p95!)
    const longestGapMs = compare((r) => r.pacing!.cadence!.gapMs)
    const summary = { gpuMs, drawsPerSecond, intervalP95Ms, longestGapMs }
    const delta = gpuMs?.paired
    console.log(
      id,
      'D.1 minus C.5.5',
      delta
        ? delta.median.toFixed(3) + ' ms' + (delta.inconclusive ? ' (inconclusive)' : '')
        : 'GPU timing unavailable',
      '· submissions/s',
      drawsPerSecond.previous!.median.toFixed(2),
      '→',
      drawsPerSecond.direct!.median.toFixed(2),
      '· p95 interval (ms)',
      intervalP95Ms.previous!.median.toFixed(2),
      '→',
      intervalP95Ms.direct!.median.toFixed(2),
    )
    results.push({ ...shot, rounds, summary })
    await writeFile(
      join(out, 'results.json'),
      JSON.stringify(
        {
          edition: 'D.1',
          profile: 'balanced',
          device,
          chromium: browser.version(),
          repeats,
          ids,
          warnings: [...warnings],
          results,
        },
        null,
        2,
      ),
    )
  }
} finally {
  await browser.close()
}
