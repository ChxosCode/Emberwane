import { deepStrictEqual, strictEqual } from 'node:assert'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import type { CaptureStage } from './stage'
import { frames, scenes, type Scene } from './scenes'

declare const window: Window & { baseline: CaptureStage }
const clip = { beforeMs: 3000, afterMs: 3000 }
const reference = (id: string) => scenes.find((s) => s.id === id)!
// V03 keeps the same faint arrival with a lower and wider camera. V07
// bottoms out at -7.56°, so even its lowest visible ray must stay fixed.
export const grassScenes: Scene[] = [
  { ...reference('V11'), name: 'Open Prairie at night', movie: clip },
  {
    ...reference('V11'),
    id: 'V11-day',
    name: 'Daylight across the grass',
    epoch: '2026-12-14T16:00:00Z',
    view: { azimuth: 180, altitude: 0, fov: 72 },
    movie: clip,
  },
  {
    ...reference('V03'),
    name: 'Faint Geminid over the prairie',
    view: { azimuth: 350, altitude: 12, fov: 92 },
    movie: clip,
  },
  reference('V07'),
  reference('V12'),
]

export async function captureGrass(page: Page, scene: Scene, out: string, stillsOnly: boolean) {
  const shot = { ...frames(scene)[0]!, prairie: scene.id !== 'V12' }
  const show = (enabled: boolean, offsetMs = 0, skyOnly = false) =>
    page.evaluate(({ s, enabled, skyOnly }) => window.baseline.grass(s, enabled, skyOnly), {
      s: { ...shot, offsetMs },
      enabled,
      skyOnly,
    })
  const meta = await show(false)
  const digest = (png: Buffer) => createHash('sha256').update(png).digest('hex')
  async function sample(enabled: boolean) {
    deepStrictEqual(await show(enabled), meta)
    const name = scene.id + (enabled ? '-motion' : '-still')
    const file = name + '.png'
    const pixels = await page.screenshot({ path: join(out, file) })
    const hash = digest(pixels)
    const result = { file, hash }
    if (stillsOnly || !scene.movie) return result
    const { base64, ...timing } = await page.evaluate(
      (range) => window.baseline.movie(range),
      scene.movie,
    )
    await writeFile(join(out, name + '.webm'), Buffer.from(base64, 'base64'))
    return { ...result, clip: name + '.webm', timing }
  }
  const still = await sample(false)
  const breeze = await sample(true)
  await show(true, 1000)
  deepStrictEqual(await show(true), meta)
  strictEqual(digest(await page.screenshot()), breeze.hash, 'Reverse seek changed ' + scene.id)
  if (scene.entry) {
    strictEqual(meta.direction?.blocked, false)
    await show(true, 0, true)
    if (digest(await page.screenshot()) === breeze.hash)
      throw Error('Missing meteor in ' + scene.id)
  }
  const png = async (file: string) => (await readFile(join(out, file))).toString('base64')
  const difference = await page.evaluate((pair) => window.baseline.compareGrass(pair), {
    a: await png(still.file),
    b: await png(breeze.file),
    view: scene.view,
  })
  strictEqual(difference.protectedChanges, 0, 'Movement reached the sky or distant ground')
  strictEqual(
    difference.changed > 0,
    shot.prairie && difference.eligible > 0,
    'Unexpected motion in ' + scene.id,
  )
  return { scene, meta, still, breeze, difference }
}

type GrassResult = Awaited<ReturnType<typeof captureGrass>>
export async function saveGrass(out: string, profile: string, results: GrassResult[]) {
  const template = await readFile('tools/visual/grass-review.html', 'utf8')
  const data = JSON.stringify({ profile, results }).replaceAll('<', '\\u003c')
  await writeFile(
    join(out, 'index.html'),
    template.replace('/*GRASS*/', () => data),
  )
  const csv = [
    'profile,scene,utcMs,width,height,tier,eligible,changed,protectedChanges,meanAbsDelta,peakAbsDelta',
  ]
  for (const { scene, meta, difference: d } of results)
    csv.push(
      [
        profile,
        scene.id,
        meta.utcMs,
        meta.width,
        meta.height,
        meta.quality,
        d.eligible,
        d.changed,
        d.protectedChanges,
        d.meanDelta.toFixed(5),
        d.peakDelta.toFixed(4),
      ].join(','),
    )
  await writeFile(join(out, 'measurements.csv'), csv.join('\n') + '\n')
}
