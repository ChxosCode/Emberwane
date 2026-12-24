import assert from 'node:assert/strict'
import type { Page } from '@playwright/test'
import { gpuSample } from '../../release/performance/gpu.ts'
import { timing } from '../aurora/metrics.ts'

export async function stress(p: Page) {
  const device = await p.evaluate(() => window.emberProbe.device())
  const sessions = [
    ['Light', 'light', 1, false, 'B'],
    ['Standard', 'standard', 1, false, 'B'],
    ['Fine', 'fine', 1, false, 'B'],
    ['Reference', 'standard', 1, false, 'C'],
    ['Split', 'standard', 1, true, 'B'],
    ['Twilight', 'standard', 60, false, 'B'],
    ['Travel', 'standard', 600, false, 'B'],
  ] as const
  const results = []
  await p.keyboard.press('h')
  for (const [name, quality, rate, split, method] of sessions) {
    const start = async () => {
      await p.evaluate(
        async ({ quality, rate, split, method }) => {
          const s = window.cloudStudy
          if (s.playing) s.toggle()
          s.seek(8000)
          s.setRate(rate)
          Object.assign(s.settings, { quality, method, other: split ? 'C' : 'off', split })
          await s.settle()
          s.toggle()
        },
        { quality, rate, split, method },
      )
      await p.waitForTimeout(600)
    }
    await start()
    const sample = await p.evaluate(async () => {
      const s = window.cloudStudy
      const at = s.elapsedMs
      window.emberProbe.sample()
      await new Promise((r) => setTimeout(r, 2200))
      const raw = window.emberProbe.sample()
      const elapsed = s.elapsedMs - at
      s.toggle()
      return { raw, elapsed, resources: window.cloudResources!() }
    })
    await start()
    const gpu = await gpuSample(p)
    await p.evaluate(() => window.cloudStudy.toggle())
    const metrics = timing(sample.raw, gpu, sample.elapsed / rate)
    console.log(
      name,
      metrics.frames.perSecond,
      metrics.gpuMs,
      metrics.gpuP95Ms,
      sample.resources.bytes,
    )
    results.push({ name, rate, quality, split, ...metrics, resources: sample.resources })
  }
  // Exercise a sustained continuous run through the sunset. Distinguish
  // simulation seconds from wall seconds and look for changes in storage.
  const sustained = await p.evaluate(async () => {
    const s = window.cloudStudy
    s.seek(8000)
    s.setRate(60)
    await s.settle()
    const start = window.cloudResources!()
    window.emberProbe.sample()
    s.toggle()
    await new Promise((r) => setTimeout(r, 60000))
    const raw = window.emberProbe.sample()
    s.toggle()
    return { raw, elapsed: (s.elapsedMs - 8000) / 60, start, end: window.cloudResources!() }
  })
  assert.deepEqual(sustained.end, sustained.start)
  const metrics = timing(sustained.raw, [], sustained.elapsed)
  console.log('60 s sustained', metrics.frames)
  return { device, results, sustained: metrics }
}
