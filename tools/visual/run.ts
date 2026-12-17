import { createHash } from 'node:crypto'
import { deepStrictEqual } from 'node:assert'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, type Page } from '@playwright/test'
import { build, preview } from 'vite'
import { frames, profiles, scenes, landscapeScenes, type Scene } from './scenes'
import { measurePerformance } from './performance'
import type { CaptureStage } from './stage'
import { compareScene, saveStudy } from './study'
import { captureGrass, grassScenes, saveGrass } from './grassStudy'
import { probePlugin } from './probes'
import { movies, flashMovies, studyShots } from './variants'
import { hasFirstPass } from './firstPass'

declare const window: Window & { baseline: CaptureStage }

const { values } = parseArgs({
  options: {
    scenes: { type: 'string' },
    profile: { type: 'string', default: 'desktop' },
    out: { type: 'string' },
    stills: { type: 'boolean' },
    list: { type: 'boolean' },
    study: { type: 'boolean' },
    grass: { type: 'boolean' },
    landscapes: { type: 'boolean' },
  },
})
if ([values.grass, values.study, values.landscapes].filter(Boolean).length > 1)
  throw Error('Choose one study at a time')
const recipes = values.grass ? grassScenes : values.landscapes ? landscapeScenes : scenes
const selected = values.scenes?.split(',') ?? recipes.map((s) => s.id)
const queue = Array.from(new Set(selected), (id) => {
  const scene = recipes.find((s) => s.id === id)
  if (!scene) throw Error('Unknown scene ' + id + '. Use --list for scene IDs.')
  return scene
})
if (values.list) {
  console.table(
    queue.map((s) => ({
      id: s.id,
      scene: s.name,
      frames: values.grass
        ? 2
        : values.study && (s.id === 'V13' || s.inspection === 'fireball')
          ? studyShots(s, Date.parse(s.epoch) + 1, Date.parse(s.epoch)).length
          : frames(s).length + (values.study && s.inspection ? 1 : 0),
      movies: values.grass
        ? 2 * Number(!!s.movie)
        : values.study
          ? movies(s).length +
            Number(hasFirstPass(s.id)) +
            Number(s.id === 'V13') +
            (s.inspection === 'fireball' ? flashMovies.length : 0)
          : Number(!!s.movie),
    })),
  )
  process.exit(0)
}
if (!Object.hasOwn(profiles, values.profile))
  throw Error('Choose a profile: ' + Object.keys(profiles).join(', '))
const { dpr, ...viewport } = profiles[values.profile as keyof typeof profiles]
const created = new Date().toISOString()
const out = resolve(
  values.out ??
    join(
      'visual-baselines',
      (values.grass ? 'grass-' : values.study ? 'study-' : '') +
        created.replaceAll(':', '-') +
        '-' +
        values.profile,
    ),
)
const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')
const json = (name: string, data: unknown) =>
  writeFile(join(out, name), JSON.stringify(data, null, 2) + '\n')

async function openStage(page: Page, url: string, scene: Scene) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  await page.goto(url)
  if (
    page.url() !== url ||
    (await page.title()) !== 'Emberwane visual baseline' ||
    (await page.locator('vite-error-overlay').count())
  )
    throw Error('Could not open the capture stage')
  const settings = await page.evaluate((recipe) => window.baseline.prepare(recipe), scene)
  const device = await page.evaluate(() => {
    const gl = document.querySelector('canvas')!.getContext('webgl2')!
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    return {
      renderer: String(gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)),
      floatBuffer: !!(
        gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')
      ),
    }
  })
  return { errors, settings, device }
}
async function capture(
  page: Page,
  scene: Scene,
  { settings, device }: Awaited<ReturnType<typeof openStage>>,
) {
  const shots = frames(scene)
  type Shot = (typeof shots)[number]
  async function still(shot: Shot, skyOnly = false) {
    const meta = await page.evaluate(({ shot, skyOnly }) => window.baseline.show(shot, skyOnly), {
      shot,
      skyOnly,
    })
    const file = shot.key + (skyOnly ? '-sky' : '') + '.png'
    const png = await page.screenshot({ path: join(out, file) })
    return { meta, file, sha256: sha256(png) }
  }
  const samples: Awaited<ReturnType<typeof still>>[] = []
  for (const shot of shots) samples.push(await still(shot))
  let clip = null
  if (scene.movie && !values.stills) {
    const { base64, ...timing } = await page.evaluate(
      (movie) => window.baseline.movie(movie),
      scene.movie,
    )
    const file = scene.id + '.webm'
    const bytes = Buffer.from(base64, 'base64')
    await writeFile(join(out, file), bytes)
    clip = { file, ...timing, bytes: bytes.length }
  }
  const images = []
  for (const [i, shot] of shots.entries()) {
    const sample = samples[i]!
    const background = scene.entry ? await still(shot, true) : null
    if (background)
      deepStrictEqual(background.meta, sample.meta, 'Mismatched control for ' + shot.key)
    const png = async (file: string) => (await readFile(join(out, file))).toString('base64')
    // Other seeded meteors can cross the outer field at the same time.
    const measurements = await page.evaluate((args) => window.baseline.measure(args), {
      central: !!scene.entry && !scene.inspection,
      image: await png(sample.file),
      ...(background ? { sky: await png(background.file) } : {}),
    })
    if (shot.key === scene.id && scene.entry && !measurements.difference?.maxDelta)
      throw Error('No visible signal in ' + scene.id)
    images.push({
      ...sample.meta,
      file: sample.file,
      sha256: sample.sha256,
      background: background && { file: background.file, sha256: background.sha256 },
      measurements,
    })
  }
  return { scene, settings, device, images, clip }
}

// Flat, stable comparison data. Leave the environment and noisy wall-clock
// results in the manifest so repeated stills can be compared with diff.
function summary(results: Awaited<ReturnType<typeof capture>>[]) {
  const header =
    'file,utcMs,width,height,azimuth,altitude,fov,terrain,quality,moonlight,blocked,x,y,roiWidth,roiHeight,meanLuma,clipped,white,maxDelta,pixels10,pixels50,white10,spanX,spanY,sha256,skySha256,appearanceVersion,glare,appearanceRevision,obstructionRevision,trainGlare'
  const rows = results.flatMap((r) =>
    r.images.map((f) => {
      const { region, meanLuma, clippedPixels, whitePixels, difference: d } = f.measurements
      return [
        f.file,
        f.utcMs,
        f.width,
        f.height,
        f.view.azimuth,
        f.view.altitude,
        f.view.fov,
        f.terrain,
        f.quality,
        f.moonlight,
        f.direction?.blocked,
        region.x,
        region.y,
        region.width,
        region.height,
        meanLuma.toFixed(6),
        clippedPixels,
        whitePixels,
        d?.maxDelta,
        d?.pixels10,
        d?.pixels50,
        d?.whitePixels,
        d?.bounds?.width,
        d?.bounds?.height,
        f.sha256,
        f.background?.sha256,
        r.settings.appearanceVersion,
        r.settings.lens.glare,
        f.appearanceRevision,
        f.obstructionRevision,
        r.settings.trainOptics.glare,
      ].join(',')
    }),
  )
  return [header, ...rows, ''].join('\n')
}

async function run() {
  // A fresh directory and a manifest written last distinguish completed
  // sets from interrupted captures. Never clear an earlier reference.
  await mkdir(dirname(out), { recursive: true })
  await mkdir(out)
  console.log('Capturing in ' + out)
  const temp = await mkdtemp(join(tmpdir(), 'emberwane-visual-'))
  try {
    await build({
      logLevel: 'error',
      plugins: values.study ? [probePlugin()] : [],
      build: {
        outDir: temp,
        emptyOutDir: false,
        rolldownOptions: { input: ['index.html', 'tools/visual/index.html'] },
      },
    })
    const server = await preview({
      logLevel: 'error',
      build: { outDir: temp },
      preview: { host: '127.0.0.1', port: 4173 },
    })
    try {
      const root = server.resolvedUrls!.local[0]!
      const browser = await chromium.launch({
        args: [
          '--enable-gpu',
          ...(process.platform === 'darwin'
            ? ['--use-gl=angle', '--use-angle=metal']
            : ['--enable-unsafe-swiftshader']),
        ],
      })
      try {
        const results = []
        const studies = []
        const grass = []
        for (const scene of queue) {
          console.log(scene.id, scene.name)
          const page = await browser.newPage({
            viewport,
            deviceScaleFactor: dpr,
            reducedMotion: 'no-preference',
            hasTouch: values.profile === 'portrait' || values.profile === 'landscape',
          })
          try {
            const stage = await openStage(page, root + 'tools/visual/index.html', scene)
            if (values.grass)
              grass.push({
                ...(await captureGrass(page, scene, out, !!values.stills)),
                device: stage.device,
                settings: stage.settings,
              })
            else if (values.study)
              studies.push({
                ...(await compareScene(page, scene, stage.settings, out, !!values.stills)),
                device: stage.device,
              })
            else results.push(await capture(page, scene, stage))
            if (stage.errors.length) throw Error(stage.errors.join('\n'))
          } finally {
            await page.close()
          }
        }
        const performance =
          values.stills || values.grass
            ? null
            : await measurePerformance(browser, root, viewport, dpr)
        const manifest = {
          schema: 3,
          visibility: 'terrain-history-v1',
          created,
          profile: values.profile,
          viewport,
          dpr,
          browser: browser.version(),
          platform: process.platform,
          arch: process.arch,
          node: process.version,
          performance,
        }
        if (values.grass) {
          await saveGrass(out, values.profile, grass)
          await json('manifest.json', { ...manifest, kind: '7F', results: grass })
          console.log('Review', join(out, 'index.html'))
          return
        }
        if (values.study) {
          const extra = await saveStudy(out, studies, values.profile)
          // Vite embeds the hashed entry and shared module URLs in this page.
          const stageHash = sha256(await readFile(join(temp, 'tools/visual/index.html')))
          await json('manifest.json', {
            ...manifest,
            kind: '7G.2',
            stageHash,
            ...extra,
            results: studies,
          })
          console.log('Review', join(out, 'index.html'))
          return
        }
        await writeFile(join(out, 'measurements.csv'), summary(results))
        await json('manifest.json', { ...manifest, kind: 'live', results })
        const images = results.flatMap((r) => r.images)
        console.log(
          'Stills',
          images.length,
          '· Sky controls',
          images.filter((f) => f.background).length,
          '· Clips',
          results.filter((r) => r.clip).length,
        )
        if (performance) console.log(performance)
        console.log(join(out, 'manifest.json'))
      } finally {
        await browser.close()
      }
    } finally {
      await server.close()
    }
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
}

await run()
