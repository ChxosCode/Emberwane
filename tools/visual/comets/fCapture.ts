import assert from 'node:assert/strict'
import { expect, type Page } from '@playwright/test'
import type { Case } from './fScenes'
import type { dustStudy } from './dustStatus'
import type { HistoricalMode } from './bridge'

const screen = { width: 1280, height: 800 }
export const profile = { viewport: screen, deviceScaleFactor: 1, reducedMotion: 'reduce' as const }
const clock = 'time[aria-label="Simulation UTC"]'
const sky = (p: Page) => p.getByLabel('Night sky', { exact: true })

export function watch(p: Page, url: URL, faults: string[]) {
  p.on('pageerror', (e) => faults.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') faults.push(m.text())
  })
  p.on('request', (req) => {
    if (![url.origin, 'null'].includes(new URL(req.url()).origin))
      faults.push('Nonlocal request: ' + req.url())
  })
  p.setDefaultTimeout(20000)
}

export async function openApp(p: Page, url: URL, key: string, file: string) {
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  await p.goto(url.href)
  await expect(p).toHaveURL(url.href)
  await expect(p).toHaveTitle('Emberwane · Meteor Shower Simulator')
  await expect(p.locator('vite-error-overlay,script[src*="/@vite/client"]')).toHaveCount(0)
  await btn('Pause').click()
  await btn('Explore').click()
  await btn('My scenarios').click()
  const picker = p.waitForEvent('filechooser')
  await btn('Open scenario file').click()
  await (await picker).setFiles(file)
  await btn('Open sky').click()
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await expect(p.getByRole('button', { name: / · Observation settings$/ })).toContainText(key)
  await expect(btn('Play')).toBeVisible()
  await expect(sky(p)).toHaveAttribute('data-milky-way', 'ready')
  // The identification card is the public readiness indication for a dust pair.
  await btn('Find').click()
  const input = p.getByRole('searchbox')
  await input.fill(
    ({ N: 'NEOWISE', M: 'McNaught', H: 'Hale-Bopp' } as Record<string, string>)[key[0]!]!,
  )
  await input.press('Enter')
  const card = p.getByRole('region', { name: 'Selected object' })
  await expect(card).toContainText('Estimated coma')
  await expect(card).not.toContainText('Preparing dust')
  await expect(card).not.toContainText('Dust tail unavailable')
  await card.getByRole('button', { name: 'Details' }).click()
  const readings = await card.innerText()
  await btn('Close identification').click()
  await sky(p).press('h')
  await expect(btn('Show controls')).toBeAttached()
  await p.evaluate(async () => {
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
  })
  return readings
}

export async function appFrame(p: Page, utc: number) {
  await expect(p.locator(clock)).toHaveAttribute('datetime', new Date(utc).toISOString())
  await expect(p.locator('vite-error-overlay')).toHaveCount(0)
  return p.screenshot()
}

export async function openStudy(p: Page, url: URL) {
  await p.goto(new URL('?phase=d&scene=N1', url).href)
  await p.waitForFunction(() => window.cometStudy?.ready)
  await expect(p).toHaveTitle('Emberwane · Comet study')
  await expect(p.locator('vite-error-overlay')).toHaveCount(0)
  await sky(p).press('h')
}

export async function setShot(p: Page, scene: Case['scene']) {
  await p.evaluate(async (scene) => {
    const s = window.cometStudy
    s.settings.mode = 'integrated'
    await s.openShot(scene)
    if (s.error) throw Error(s.error)
  }, scene)
  const state = await p.evaluate(() => {
    const s = window.cometStudy
    return {
      view: { ...s.view },
      site: { ...s.scene.site },
      terrain: s.landscape,
      playing: s.playing,
    }
  })
  assert.deepEqual(state, {
    view: scene.view,
    site: scene.site,
    terrain: scene.relocation!.landscapeId,
    playing: false,
  })
}

export async function studyFrame(p: Page, mode: HistoricalMode, utc: number) {
  await p.evaluate(
    async ({ mode, utc }) => {
      const s = window.cometStudy
      if (s.utcMs !== utc) s.seek(utc - s.scene.startUtcMs)
      s.settings.mode = mode
      await s.settle()
      if (s.utcMs !== utc || s.playing || s.error)
        throw Error('Study did not settle at requested UTC')
    },
    { mode, utc },
  )
  if (mode !== 'sky') {
    await p.waitForFunction(() => {
      const d = (window as Window & { dustStudy?: typeof dustStudy }).dustStudy
      if (d?.error) throw Error(d.error)
      return d?.ready
    })
    await p.evaluate(() => window.cometStudy.settle())
  }
  return p.screenshot()
}

// Use Playwright's virtual clock only on the paused application. Advance
// through the real playback path, pause for exact sampling and recover
// the final frame with the normal back/forward shortcuts.
export async function installClock(p: Page) {
  const epoch = new Date('2026-01-01T12:00:00Z')
  await p.clock.install({ time: epoch })
  await p.clock.pauseAt(new Date(+epoch + 1000))
}
export async function move(p: Page, dt: number) {
  await p.keyboard.press('Space')
  await p.clock.fastForward(dt)
  await p.keyboard.press('Space')
  await p.clock.runFor(48)
}
export async function rewind(p: Page, utc: number) {
  await p.keyboard.press('j')
  await p.clock.runFor(48)
  await expect(p.locator(clock)).toHaveAttribute('datetime', new Date(utc - 10000).toISOString())
  await p.keyboard.press('l')
  await p.clock.runFor(48)
  return appFrame(p, utc)
}

// Lossless captures determine all measurements. Focus on pixels where
// Integrated adds light, so a missing source cannot pass on dark area.
export async function compare(p: Page, app: Buffer, integrated: Buffer, empty?: Buffer) {
  const input = [app, integrated]
  if (empty) input.push(empty)
  return p.evaluate(
    async ({ input, screen }) => {
      const images = await Promise.all(
        input.map(async (data) => {
          const image = await createImageBitmap(
            new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/png' }),
          )
          if (image.width !== screen.width || image.height !== screen.height)
            throw Error('Different viewport sizes')
          const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!
          ctx.drawImage(image, 0, 0)
          image.close()
          return ctx.getImageData(0, 0, screen.width, screen.height).data
        }),
      )
      const actual = images[0]!,
        reference = images[1]!,
        sky = images[2]
      let delta = 0,
        peak = 0,
        changed = 0,
        lift = 0,
        visible = 0,
        sourceError = 0
      for (let i = 0; i < actual.length; i += 4) {
        let gap = 0,
          signal = 0
        for (let j = i; j < i + 3; j++) {
          const error = Math.abs(actual[j]! - reference[j]!)
          peak = Math.max(peak, error)
          gap += error
          if (sky) signal += Math.max(0, reference[j]! - sky[j]!)
        }
        delta += gap
        if (gap) changed++
        if (sky) {
          lift += signal
          if (signal >= 15) {
            visible++
            sourceError += gap
          }
        }
      }
      return {
        changed,
        peak,
        mae: delta / (screen.width * screen.height * 3),
        ...(sky && { lift, visible, sourceMae: visible ? sourceError / (visible * 3) : null }),
      }
    },
    { input: input.map((buf) => buf.toString('base64')), screen },
  )
}
