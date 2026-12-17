import { deepStrictEqual, strictEqual } from 'node:assert'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import type { CaptureStage } from './stage'
import { fireballMovie, type Scene } from './scenes'
import {
  movies,
  flashMovies,
  referenceId,
  studyShots,
  trials,
  variants,
  type Shot,
  type Variant,
} from './variants'
import { lagStudy } from './lag'
import { checkSequence } from './sequence'
import { checkLighting } from './lightingChecks'
import { checkContrast } from './contrast'
import { firstPassTrials, hasFirstPass } from './firstPass'

declare const window: Window & { baseline: CaptureStage }
type Prepared = Awaited<ReturnType<CaptureStage['prepare']>>
type Reading = Awaited<ReturnType<CaptureStage['compare']>>
type Meta = Awaited<ReturnType<CaptureStage['show']>>
type Treatment = ReturnType<CaptureStage['apply']>
type Still = { file: string; hash: string }
type Sample = Still & { variant: Variant; measurements: Reading }
type Comparison = { shot: Shot; meta: Meta; sky: Still; images: Sample[] }
type Clip = {
  variant: Variant | 'empty' | 'night'
  prairie: boolean
  file: string
  elapsedMs: number
  decodedFrames: number
  mimeType: string
}

export async function compareScene(
  page: Page,
  scene: Scene,
  settings: Prepared,
  out: string,
  stillsOnly: boolean,
) {
  const lag = scene.id === 'V09' || scene.id === 'V10' ? lagStudy() : null
  const closeUp = lag?.rows.find((row) => row.scene === (scene.id === 'V09' ? 'split' : 'erosion'))
  if (lag) strictEqual(lag.entryId, settings.event?.id)
  const shots = studyShots(scene, settings.event?.endMs, settings.targetMs, closeUp)
  const primary = shots.find((s) => s.key === scene.id)!
  const treatments: Partial<Record<Variant, Treatment>> = {}
  const clips: Clip[] = []
  const store = new Map<string, string>()
  async function snap(name: string): Promise<Still> {
    const bytes = await page.screenshot()
    const hash = createHash('sha256').update(bytes).digest('hex')
    // Retain identical controls once while keeping all the observations.
    const file = store.get(hash) ?? name + '.png'
    if (!store.has(hash)) {
      await writeFile(join(out, file), bytes, { flag: 'wx' })
      store.set(hash, file)
    }
    return { file, hash }
  }

  async function render(shot: Shot, variant: Variant) {
    const { recipe, meta } = await page.evaluate(
      async ({ shot, variant }) => {
        const recipe = window.baseline.apply(variant)
        const meta = await window.baseline.show(shot)
        return { recipe, meta }
      },
      { shot, variant },
    )
    if (treatments[variant]) deepStrictEqual(recipe, treatments[variant])
    treatments[variant] = recipe
    return meta
  }

  const samples = []
  for (const shot of shots) {
    const meta = await render(shot, 'control')
    if (shot.closeUp) {
      strictEqual(meta.utcMs, closeUp!.utcMs)
      // Node and Chromium can round the numerical solve differently.
      // Keep exact equality between every in-browser treatment below.
      if (meta.opticalW == null || Math.abs(meta.opticalW - closeUp!.opticalW) > 1e-6)
        throw Error('Unexpected close-up power in ' + shot.key)
    }
    const images = []
    for (const variant of trials(scene.id, shot)) {
      if (variant !== 'control')
        deepStrictEqual(await render(shot, variant), meta, 'Unmatched trial ' + shot.key)
      images.push({ variant, ...(await snap(shot.key + '-' + variant)) })
    }
    samples.push({ shot, meta, images })
  }
  async function record(variant: Clip['variant'], prairie = false) {
    const duration =
      scene.inspection === 'fireball'
        ? fireballMovie
        : (scene.movie ?? { beforeMs: 1200, afterMs: 800 })
    const { base64, ...clip } =
      scene.id === 'V13'
        ? await page.evaluate(() => window.baseline.pan())
        : scene.id === 'V10'
          ? await page.evaluate(() =>
              window.baseline.movie({ beforeMs: 30000, afterMs: 60000 }, 10),
            )
          : await page.evaluate((range) => window.baseline.movie(range), duration)
    const file = scene.id + (prairie ? '-prairie-' : '-') + variant + '.webm'
    await writeFile(join(out, file), Buffer.from(base64, 'base64'))
    clips.push({ variant, prairie, file, ...clip })
  }
  if (!stillsOnly) {
    for (const variant of movies(scene)) {
      await render(primary, variant)
      await record(variant)
    }
    if (scene.inspection === 'fireball') {
      const meadow = shots.find((s) => s.prairie && s.offsetMs === 0)!
      for (const variant of flashMovies) {
        await render(meadow, variant)
        await record(variant, true)
      }
    }
    if (scene.id === 'V13') {
      await render(
        shots.find((s) => s.key === 'V13-night')!,
        'control',
      )
      await record('night')
    }
  }
  // Seek away and back, including a camera change. Check the frame after
  // restoring the original settings before tearing down the flight layer.
  const start = samples.find((s) => s.shot.key === scene.id)!
  const away = {
    ...primary,
    offsetMs: primary.offsetMs + 20,
    view: { ...primary.view, azimuth: (primary.view.azimuth + 80) % 360 },
  }
  await render(away, 'glare')
  deepStrictEqual(await render(primary, 'control'), start.meta)
  const replay = await snap(scene.id + '-replay')
  strictEqual(replay.hash, start.images[0]!.hash, 'Control changed on replay: ' + scene.id)

  // Only now is it safe to disable flights. That action also retires the
  // experiment and any compiled train in the real observer.
  await page.evaluate(() => window.baseline.apply('control'))
  const comparisons: Comparison[] = []
  const png = async (file: string) => (await readFile(join(out, file))).toString('base64')
  for (const { shot, meta, images } of samples) {
    deepStrictEqual(
      await page.evaluate((s) => window.baseline.show(s, true), shot),
      meta,
      'Unmatched sky ' + shot.key,
    )
    const sky = await snap(shot.key + '-background')
    const buffer = await png(sky.file)
    const seen = new Map<string, Reading>()
    const rows: Sample[] = []
    for (const image of images) {
      const measurements: Reading =
        seen.get(image.hash) ??
        (await page.evaluate((pair) => window.baseline.compare(pair), {
          // Both close-ups measure direct flight structure in the same way.
          id: shot.closeUp ? 'V09' : scene.id,
          terrain: meta.terrain,
          image: await png(image.file),
          sky: buffer,
        }))
      seen.set(image.hash, measurements)
      rows.push({ ...image, measurements })
    }
    if (shot.key === scene.id && scene.entry && !rows[0]!.measurements.difference.maxDelta)
      throw Error('Missing meteor signal in ' + scene.id)
    if (shot.closeUp && rows.some((r) => !r.measurements.core?.pixels))
      throw Error('Missing direct light in ' + shot.key)
    if (shot.key.endsWith('-after') || shot.key.endsWith('-shutter')) {
      // Other seeded entries can still cross the frame. Disable just the
      // flash to verify extinction without requiring a completely empty sky.
      const hash = (id: Variant) => rows.find((r) => r.variant === id)!.hash
      strictEqual(
        hash('currentSpectral'),
        hash('directSpectral'),
        'Residual Spectral flash in ' + shot.key,
      )
    }
    if (!scene.entry && rows.some((r) => r.hash !== sky.hash))
      throw Error('Sky-only control changed: ' + shot.key)
    comparisons.push({ shot, meta, sky, images: rows })
  }
  if (!stillsOnly && hasFirstPass(scene.id)) {
    // The no-flight trial must have the same stars, view, UTC and clip duration.
    deepStrictEqual(await page.evaluate((s) => window.baseline.show(s, true), primary), start.meta)
    await record('empty')
  }
  checkSequence(scene.id, comparisons)
  checkLighting(scene.id, comparisons)
  checkContrast(scene.id, comparisons)
  return { scene, settings, treatments, clips, comparisons, replay }
}

type Result = Awaited<ReturnType<typeof compareScene>>

export function measurements(results: Result[]) {
  const lines = [
    'frame,utcMs,variant,parent,width,height,pixels10,pixels50,glow,white10,clipped10,coreThreshold,corePixels,coreAspect,coreChroma,sky,ridge,foreground,equalsControl,equalsSky,opticalW,singleChannel10,coreXPx,coreYPx,upperXPx,upperWidthPx,upperPeak,lowerXPx,lowerWidthPx,lowerPeak,terrain,skyMedian,stellarPeakP90,laneDelta,peakDelta',
  ]
  for (const { comparisons } of results)
    for (const { shot, meta, images, sky } of comparisons) {
      for (const { variant, measurements: m, hash } of images) {
        const { core, patches, difference: d } = m
        lines.push(
          [
            shot.key,
            meta.utcMs,
            variant,
            variants[variant][1],
            meta.width,
            meta.height,
            d.pixels10,
            d.pixels50,
            m.glowPixels,
            d.whitePixels,
            d.clippedPixels,
            core?.threshold,
            core?.pixels,
            core?.aspect?.toFixed(3),
            core?.meanChroma?.toFixed(2),
            patches?.sky.toFixed(2),
            patches?.ridge?.toFixed(2),
            patches?.foreground?.toFixed(2),
            hash === images[0]!.hash,
            hash === sky.hash,
            meta.opticalW,
            m.fireball?.singleChannelPixels,
            m.fireball?.centerXPx?.toFixed(2),
            m.fireball?.centerYPx?.toFixed(2),
            ...[m.train?.upper, m.train?.lower].flatMap((strip) => [
              strip?.centroidXPx.toFixed(2),
              strip?.widthPx.toFixed(2),
              strip?.peakDelta.toFixed(2),
            ]),
            meta.terrain,
            m.contrast?.background.toFixed(2),
            m.contrast?.starDelta?.toFixed(2),
            m.contrast?.laneDelta?.toFixed(2),
            d.maxDelta.toFixed(2),
          ].join(','),
        )
      }
    }
  return lines.join('\n') + '\n'
}

async function checkHashes(
  path: string,
  results: Result[],
  profile: string,
  variant: Variant = 'control',
) {
  const csv = await readFile(path, 'utf8')
  const reference = new Map(
    csv
      .trim()
      .split('\n')
      .slice(1)
      .map((line) => {
        const columns = line.split(',')
        return [columns[0]!.replace('.png', ''), { sample: columns[24]!, sky: columns[25] }]
      }),
  )
  const compared = results
    .flatMap((r) => r.comparisons)
    .filter((r) => profile === 'desktop' && reference.has(r.shot.key))
  const changed = compared
    .filter((c) => {
      const expected = reference.get(c.shot.key)!
      return (
        c.images.find((i) => i.variant === variant)?.hash !== expected.sample ||
        (!!expected.sky && c.sky.hash !== expected.sky)
      )
    })
    .map((c) => c.shot.key)
  return { compared: compared.length, changed }
}

export async function saveStudy(out: string, results: Result[], profile: string) {
  const fireballs = results.filter((r) => r.scene.inspection === 'fireball')
  if (fireballs.length === 2) {
    const timeline = (r: Result) =>
      r.comparisons.map(({ meta }) => [meta.utcMs, meta.opticalW, meta.terrain, meta.enhanced])
    deepStrictEqual(
      fireballs[0]!.settings.event,
      fireballs[1]!.settings.event,
      'Different fireball solution',
    )
    deepStrictEqual(timeline(fireballs[0]!), timeline(fireballs[1]!), 'Unmatched fireball views')
  }
  const baseline = await checkHashes('docs/visual-7a1.csv', results, profile)
  const corrected = await checkHashes('docs/visual-7b1.csv', results, profile)
  const split = await checkHashes('docs/visual-7b2.csv', results, profile, 'glare')
  const landscapes = await checkHashes('docs/visual-7d.csv', results, profile, 'glare')
  const painted = await checkHashes('docs/visual-7g2.csv', results, profile, 'glare')
  const lag = lagStudy()
  const breakup = results.find((r) => r.scene.id === 'V09')
  if (breakup) strictEqual(lag.rows[0]!.utcMs, breakup.settings.targetMs)
  await writeFile(join(out, 'measurements.csv'), measurements(results))
  const template = await readFile('tools/visual/review.html', 'utf8')
  const trials = firstPassTrials(results)
  if (trials.length) {
    const page = await readFile('tools/visual/first-pass.html', 'utf8')
    const session = JSON.stringify({ trials }).replaceAll('<', '\\u003c')
    await writeFile(
      join(out, 'first-pass.html'),
      page.replace('/*SESSION*/', () => session),
    )
    console.log('First pass', join(out, 'first-pass.html'))
  }
  const study = {
    referenceId,
    baseline,
    corrected,
    split,
    landscapes,
    painted,
    lag,
    variants,
    firstPass: trials,
  }
  const data = JSON.stringify({ profile, results, ...study }).replaceAll('<', '\\u003c')
  await writeFile(
    join(out, 'index.html'),
    template.replace('/*STUDY*/', () => data),
  )
  console.log('Control comparison against 7A.1', baseline)
  console.log('Control comparison against 7B.1', corrected)
  console.log('Head glare comparison against 7B.2', split)
  console.log('Landscape comparison against 7D', landscapes)
  console.log('Painted landscape comparison against 7G.2', painted)
  return study
}
