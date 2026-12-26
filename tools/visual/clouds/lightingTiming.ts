import assert from 'node:assert/strict'
import type { Page } from '@playwright/test'
import { gpuSample } from '../../release/performance/gpu.ts'
import { cadence } from '../../release/performance/metrics.ts'
import { withRegions } from './lab.ts'
import { summary } from './passTimer.ts'

// Timings are separated from capture. Force a field rebuild inside each
// repeated GPU draw. Then exercise the real clock, seeks and region edits
// without an active pass timer. Wall intervals include settling and vsync.
export async function measureLighting(page: Page, samples: number, gpuTimer: boolean) {
  const paused = await page.evaluate(
    async ({ samples, gpuTimer }) => {
      const s = window.cloudStudy
      const resources = window.cloudResources!()
      const warm = gpuTimer ? await window.measureCloudPasses!(s, samples) : null
      const rebuilt =
        gpuTimer && resources.atlasBytes > 0
          ? await window.measureCloudPasses!(s, samples, true)
          : null
      await s.settle()
      return {
        resources,
        warm,
        rebuilt,
        utcMs: s.utcMs,
        at: s.elapsedMs,
        field: s.settings.field!,
        view: { ...s.view },
        id: s.scene.id,
      }
    },
    { samples, gpuTimer },
  )
  const edits =
    paused.id === 'CL02'
      ? [
          withRegions(paused.field, paused.view, paused.utcMs, 1),
          withRegions(paused.field, paused.view, paused.utcMs, 8),
        ]
      : []
  const actions = await page.evaluate(
    async ({ at, edits }) => {
      const s = window.cloudStudy,
        field = s.settings.field
      const rows = []
      async function measure(label: string, action: () => void) {
        const before = window.cloudResources!().rebuilds
        const start = performance.now()
        action()
        await s.settle()
        const wallMs = performance.now() - start
        return {
          label,
          wallMs,
          utcMs: s.utcMs,
          regions: s.settings.field!.regions.length,
          rebuilds: window.cloudResources!().rebuilds - before,
        }
      }
      for (const offset of [100000, 0]) rows.push(await measure('seek', () => s.seek(at + offset)))
      if (edits.length)
        for (const w of [...edits, field])
          rows.push(
            await measure('edit', () => {
              s.settings.field = w
            }),
          )
      s.settings.split = true
      await s.settle()
      const split = window.cloudResources!()
      s.settings.split = false
      await s.settle()
      s.setRate(1)
      s.toggle()
      return { rows, split }
    },
    { at: paused.at, edits },
  )
  // Give playback time to leave the paused frame before counting draws.
  await page.waitForTimeout(240)
  const moving = await page.evaluate(async () => {
    const s = window.cloudStudy,
      start = s.utcMs,
      before = window.cloudResources!().rebuilds
    window.emberProbe.sample()
    await new Promise((resolve) => setTimeout(resolve, 1100))
    const raw = window.emberProbe.sample()
    return { raw, elapsed: s.utcMs - start, rebuilds: window.cloudResources!().rebuilds - before }
  })
  const gpu = gpuTimer ? await gpuSample(page) : []
  await page.evaluate(async (at) => {
    const s = window.cloudStudy
    if (!s.playing) throw Error('Expected live playback')
    s.seek(at)
    await s.settle()
  }, paused.at)
  const { raw } = moving
  assert(
    !raw.hidden && !raw.contextLost && raw.catalog.length > 1 && moving.elapsed > 0,
    'Interrupted playback sample',
  )
  return {
    resources: paused.resources,
    warm: paused.warm,
    rebuilt: paused.rebuilt,
    actions,
    live: {
      frames: cadence(raw.catalog, raw.start, raw.end),
      wallMs: raw.end - raw.start,
      simulatedMs: moving.elapsed,
      waits: raw.waits,
      rebuilds: moving.rebuilds,
      gpu: gpu.length ? summary(gpu) : null,
    },
  }
}
