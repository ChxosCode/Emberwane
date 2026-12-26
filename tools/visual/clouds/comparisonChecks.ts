// Run this separately from the GPU timing sweep. Captures never advance the study clock.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium, webkit, expect, type Page } from '@playwright/test'
import { sha256 } from '../../release/artifact.ts'

import type { Settings } from './weather.ts'

export const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
export const select = (p: Page, name: string) => p.getByLabel(name, { exact: true })
export const settle = (p: Page) => p.evaluate(() => window.cloudStudy.settle())
export const hash = async (p: Page) => sha256(await p.screenshot())
export async function scene(p: Page, id: string) {
  await p.evaluate(async (id) => {
    const s = window.cloudStudy
    await s.select(id)
    if (!s.ready || s.scene.id !== id) throw Error(s.error || id)
    s.resetView()
    s.seek(s.scene.peakMs)
    await s.settle()
  }, id)
}
export async function change(p: Page, settings: Partial<Settings>) {
  return p.evaluate(async (settings) => {
    const study = window.cloudStudy
    Object.assign(study.settings, settings)
    await study.settle()
    return {
      utc: study.utcMs,
      view: { ...study.view },
      weather: study.settings.field,
      field: study.settings.left,
    }
  }, settings)
}

export async function crossingsAndTouch(
  p: Page,
  snap: (p: Page, file: string) => Promise<unknown>,
  spatial: boolean | 'temporal',
) {
  const b = (name: string) => button(p, name),
    field = (name: string) => select(p, name)
  const resources = async () => {
    await settle(p)
    return p.evaluate(() => window.cloudResources!())
  }
  const peaks = []
  for (const id of ['CL06', 'CL22']) {
    await scene(p, id)
    await b('Adjust clouds').click()
    await b('Readings').click()
    await b('Measure meteor').click()
    await expect(b('Cloudy peak')).toBeEnabled()
    const times = []
    for (const name of ['Emission peak', 'Clear peak', 'Cloudy peak']) {
      const utc = Number(await b(name).getAttribute('data-utc'))
      await b(name).click()
      await settle(p)
      assert.deepEqual(
        await p.evaluate(() => [window.cloudStudy.utcMs, window.cloudStudy.playing]),
        [utc, false],
      )
      times.push(utc)
    }
    assert.equal(times[2]! - times[1]!, id === 'CL06' ? -3.25 : -78.15625)
    peaks.push({ id, times })
    await b('Swap sides').click()
    await b('Compare').click()
    if (spatial === 'temporal') await field('Left profile').selectOption('wind')
    else await field(spatial ? 'Left pattern' : 'Left placement').selectOption('midpoint')
    await b('Readings').click()
    await expect(b('Cloudy peak')).toHaveAttribute('data-utc', String(times[2]))
    await b('Step forward').tap()
    assert.equal(await p.evaluate(() => window.cloudStudy.utcMs), times[2]! + 10)
    await p.keyboard.press('[')
    assert.equal(await p.evaluate(() => window.cloudStudy.utcMs), times[2])
    await snap(p, id + '-peak')
    await b('Close panel').click()
  }
  await scene(p, 'CL32')
  if (spatial === 'temporal') await change(p, { temporalLeft: 'linear', temporalRight: 'wind' })
  for (const [width, height] of [
    [390, 844],
    [568, 320],
    [320, 568],
  ] as const) {
    await p.setViewportSize({ width, height })
    await settle(p)
    const before = await field('Left rendering').inputValue()
    await b('Swap sides').tap()
    await expect(field('Right rendering')).toHaveValue(before)
    await snap(p, 'view-' + width)
    await b('Adjust clouds').tap()
    await b('Compare').tap()
    const map = spatial === 'temporal' ? 'rendered' : 'saturation'
    await field('Diagnostic view').selectOption(map)
    await expect(field('Diagnostic view')).toHaveValue(map)
    await snap(p, 'panel-' + width)
    assert(await p.locator('aside').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await field('Cloud precision').selectOption('byte')
    assert.equal((await resources()).diffuseFormat, 'RGBA8')
    await b('Close panel').tap()
  }

  return peaks
}
export async function comparisonChecks(phase: 'c543' | 'c544a' | 'c544b' | 'c545') {
  const { values } = parseArgs({
    options: {
      url: { type: 'string', default: 'http://127.0.0.1:5196/' },
      out: { type: 'string' },
      engine: { type: 'string', default: 'chromium' },
    },
  })
  const url = new URL(values.url)
  assert(
    url.protocol === 'http:' &&
      ['127.0.0.1', 'localhost'].includes(url.hostname) &&
      !url.username &&
      !url.password,
  )
  url.search = '?phase=' + phase
  assert(
    values.out && ['chromium', 'webkit'].includes(values.engine),
    'Use --out <fresh directory> [--engine chromium|webkit]',
  )
  const out = resolve(values.out)
  await mkdir(dirname(out), { recursive: true })
  await mkdir(out)
  const viewport = { width: 1280, height: 800 }
  const browser =
    values.engine === 'webkit'
      ? await webkit.launch()
      : await chromium.launch({
          args: [
            '--enable-gpu',
            ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
          ],
        })
  const warnings = new Set<string>()
  const errors: string[] = []

  const snap = (p: Page, file: string) => p.screenshot({ path: join(out, file + '.png') })

  async function open(dpr: number) {
    const p = await browser.newPage({
      viewport,
      deviceScaleFactor: dpr,
      hasTouch: true,
      reducedMotion: 'reduce',
    })
    p.setDefaultTimeout(30000)
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (msg) => {
      if (msg.type() === 'warning') warnings.add(msg.text())
      if (msg.type() === 'error') errors.push(msg.text())
    })
    p.on('response', (response) => {
      if (response.status() >= 400) errors.push(response.status() + ' ' + response.url())
    })
    await p.goto(url.href)
    await expect(p).toHaveURL(url.href)
    await expect(p).toHaveTitle(/Cloud study/)
    await expect(p.locator('vite-error-overlay')).toHaveCount(0)
    await expect(
      p.getByRole('main', {
        name:
          phase === 'c545'
            ? /C\.5\.4\.5/
            : phase === 'c544b'
              ? 'Temporal cloud reconstruction and motion compensation study'
              : phase === 'c544a'
                ? 'Deterministic cloud sampling and spatial reconstruction study'
                : 'Cloud illumination and atmospheric optimization study',
      }),
    ).toBeVisible()
    await p.waitForFunction(() => window.cloudStudy?.ready || window.cloudStudy?.error)
    await button(p, 'Pause at key moment').click()
    await settle(p)
    await expect(select(p, 'Scene')).toHaveValue('CL02')
    await expect(select(p, 'Scene').locator('option')).toHaveCount(35)
    if (phase === 'c545') {
      await expect(select(p, 'Rendering')).toHaveValue('detail')
      await expect(button(p, 'Split view')).toBeVisible()
    } else {
      await expect(select(p, 'Left rendering')).toHaveValue(
        phase === 'c544b' ? 'linear' : 'control',
      )
      await expect(select(p, 'Right rendering')).toHaveValue(
        phase === 'c544b' ? 'camera' : 'candidate',
      )
      if (phase !== 'c544b') await expect(select(p, 'Comparison mode')).toHaveValue('combined')
    }
    assert.deepEqual(errors, [])
    return p
  }

  async function finish(data: Record<string, unknown>) {
    assert.deepEqual(errors, [])
    await writeFile(
      join(out, 'checks.json'),
      JSON.stringify(
        { engine: values.engine, version: browser.version(), ...data, warnings: [...warnings] },
        null,
        2,
      ),
    )
  }
  return { browser, open, finish, viewport, snap, warnings }
}
