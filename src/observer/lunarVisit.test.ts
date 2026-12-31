import { nextTick } from 'vue'
import { expect, it, vi } from 'vitest'
import { eventById, secondAfter } from '../astronomy/lunarCatalog'
import { lunarAt } from '../astronomy/lunar'
import { observeAt } from '../astronomy/observation'
import { chicago } from '../exploration/places'
import { atEclipseTime, eclipseOpening } from '../opportunities/eclipseOpening'
import { observingSites } from '../opportunities/sites'
import type { Opportunity } from '../opportunities/types'
import { createScenario, openingAt } from '../scenarios'
import { skyProjection } from './celestialGeometry'
import { astronomyTick } from './astronomyTick'
import {
  eclipseAim,
  eclipseRate,
  eclipseRect,
  lunarWideFov,
  pacedUtc,
  watchDurationMs,
} from './lunarVisit'
import { capture, draw, setView, settle, startExploration } from './observerTestHarness'

const origin = Date.UTC(2026, 0, 25, 8, 0, 0, 731)
const march = eventById('2025-03-14')!
const totality = secondAfter(march.u2!)
const item = eclipseOpening(march, { ...chicago, utcMs: origin }, 'local')!
const hawaii = observingSites.find((s) => s.place.name === 'Honolulu')!
const brief = eclipseOpening(eventById('2015-04-04')!, { ...hawaii, utcMs: origin }, 'world')!
const ny = {
  place: { name: 'New York', zone: 'America/New_York' },
  site: { latitudeDeg: 40.7128, longitudeDeg: -74.006, elevationM: 10 },
  utcMs: origin,
}

it('fits the Moon in the usable viewport and keeps a close-up centered during travel', () => {
  for (const viewport of [
    { width: 390, height: 844, insets: { top: 112, bottom: 369, left: 0, right: 0 } },
    { width: 1440, height: 900, insets: { top: 64, bottom: 142, left: 468, right: 16 } },
  ]) {
    const { width, height, insets } = viewport
    for (const t of [item.startUtcMs, totality, item.utcMs, item.endUtcMs]) {
      for (const close of [true, false]) {
        const view = eclipseAim(item, t, close, viewport)
        const moon = lunarAt(observeAt({ site: item.site, epochUtcMs: t }, 0))
        const p = skyProjection(view, moon, width / height)!
        const x = (width * (1 + p.x)) / 2
        const y = (height * (1 - p.y)) / 2
        const radius =
          ((height / 2) * Math.tan((moon.diameterDeg * Math.PI) / 360)) /
          Math.tan((view.fov * Math.PI) / 360)
        expect(x - radius).toBeGreaterThan(insets.left)
        expect(x + radius).toBeLessThan(width - insets.right)
        expect(y - radius).toBeGreaterThan(insets.top)
        expect(y + radius).toBeLessThan(height - insets.bottom)
        if (close) {
          expect(x).toBeCloseTo((width + insets.left - insets.right) / 2)
          expect(y).toBeCloseTo((height + insets.top - insets.bottom) / 2)
        }
      }
    }
  }
})

it('preserves the portrait skyline and adapts short previews without a zoom jump at square', () => {
  expect(lunarWideFov({ width: 390, height: 844 })).toBe(94)
  expect(lunarWideFov({ width: 1440, height: 900 })).toBe(72)
  expect(
    lunarWideFov({ width: 390, height: 391 }) - lunarWideFov({ width: 390, height: 389 }),
  ).toBeLessThan(0.01)
  const low = eclipseOpening(eventById('2026-03-03')!, ny, 'world')!
  const space = { width: 390, height: 274 }
  const lens = eclipseAim(low, low.utcMs, false, space).fov
  expect(lens).toBeLessThan(72)
  expect(eclipseAim(low, low.startUtcMs, false, space).fov).toBe(lens)
  expect(eclipseAim(low, low.utcMs, true, space).fov).toBe(3)
})

it('allocates extra time only to very short visible totality and conserves time across frames', () => {
  const { u2, u3 } = brief.eclipse!.event
  const first = secondAfter(u2!),
    last = secondAfter(u3!)
  expect(last - first).toBe(292000)
  expect(eclipseRate(brief, first - 1)).toBe(600)
  expect(eclipseRate(brief, first)).toBe(60)
  expect(eclipseRate(brief, last)).toBe(600)
  expect(eclipseRate(item, totality)).toBe(600)
  expect(watchDurationMs(item)).toBe((item.playback!.endUtcMs - item.playback!.startUtcMs!) / 600)
  expect(watchDurationMs(brief)).toBeCloseTo(
    (brief.playback!.endUtcMs - brief.playback!.startUtcMs! - 292000) / 600 + 292000 / 60,
  )
  expect(pacedUtc(brief, first - 600, first + 600)).toBe(first + 60)
  expect(pacedUtc(brief, last - 60, last + 60)).toBe(last + 600)
  expect(pacedUtc(brief, first - 600, first + 2920000 + 600)).toBe(last + 600)
  expect(pacedUtc(item, totality - 600, totality + 600)).toBe(totality + 600)
})

it('parks the original sky, tracks visits independently of their epoch and releases on a manual turn', async () => {
  const app = await startExploration(origin)
  app.playing.value = false
  app.rate.value = 10
  app.view.azimuth = 25
  await nextTick()
  draw()
  const previous = capture(app)
  const source = app.guideSource()!
  const visit = app.lunarVisit
  app.launchOpportunity(item, source, false, () => {})
  await nextTick()
  draw()
  expect(app.travel.utcMs).toBe(item.utcMs)
  expect(app.rate.value).toBe(1)
  expect(app.playing.value).toBe(true)
  expect(visit.following).toBe(true)
  visit.setViewport(390, 844, { top: 112, bottom: 275 })
  visit.zoom()
  expect(app.view.fov).toBe(3)
  visit.seek(totality - 1000)
  expect(app.currentOptics()?.eclipse?.phase).toBe('partial')
  visit.seek(totality)
  expect(app.currentOptics()?.eclipse?.phase).toBe('total')
  const centered = { ...app.view }
  visit.seek(item.utcMs)
  expect(app.view.azimuth).not.toBe(centered.azimuth)
  visit.seek(totality)
  expect(app.view).toEqual(centered)
  app.view.fov = 5
  draw()
  expect(visit.following).toBe(true)
  app.view.azimuth = 88
  expect(visit.following).toBe(false)
  visit.seek(item.utcMs)
  visit.setViewport(844, 390)
  draw()
  expect(app.view.azimuth).toBe(88)
  visit.follow()
  expect(app.view.azimuth).not.toBe(88)
  expect(app.view.fov).toBe(5)
  visit.reset()
  expect(app.view.fov).toBe(72)
  app.leaveExample()
  await nextTick()
  draw()
  expect(visit.following).toBe(false)
  expect(app.opportunity.value).toBeNull()
  expect(app.playing.value).toBe(false)
  expect(capture(app)).toEqual(previous)
})

it('starts replay at the visible opening, survives holds and pause, saves at 1×, and returns to 1× at the exact end', async () => {
  const app = await startExploration(origin)
  const visit = app.lunarVisit
  const close: Opportunity = {
    ...brief,
    view: eclipseAim(brief, brief.utcMs, true, { width: 1280, height: 800 }),
  }
  app.launchOpportunity(close, app.guideSource()!, true, () => {})
  await nextTick()
  draw()
  expect(app.travel.utcMs).toBe(brief.playback!.startUtcMs)
  expect(visit.close).toBe(true)
  expect(app.rate.value).toBe(600)
  const first = secondAfter(brief.eclipse!.event.u2!)
  visit.seek(first - 600)
  await nextTick()
  app.playing.value = true
  await nextTick()
  vi.advanceTimersByTime(2)
  draw()
  await nextTick()
  expect(app.rate.value).toBe(60)
  expect(app.travel.utcMs).toBe(first + 60)
  app.holdExplore(true)
  const preview = app.previewResources()
  const rehearsal = vi.fn()
  preview.setFrame(rehearsal)
  vi.advanceTimersByTime(15000)
  draw()
  expect(rehearsal).toHaveBeenCalledOnce()
  expect(app.travel.utcMs).toBe(first + 60)
  preview.setFrame()
  app.holdExplore(false)
  visit.seek(first + 60000)
  await nextTick()
  expect(app.playing.value).toBe(false)
  expect(visit.guided).toBe(true)
  expect(capture(app).opening).toMatchObject({
    rate: 1,
    time: { kind: 'absolute', utcMs: first + 60000 },
  })
  app.playing.value = true
  await nextTick()
  vi.advanceTimersByTime(100)
  draw()
  expect(app.travel.utcMs).toBe(first + 66000)
  vi.advanceTimersByTime(60000)
  draw()
  await nextTick()
  expect(app.watchState.value).toBe('finished')
  expect(app.rate.value).toBe(1)
  expect(app.travel.utcMs).toBe(brief.playback!.endUtcMs)
  visit.watch()
  visit.manualRate(10)
  await nextTick()
  expect(visit.guided).toBe(false)
  expect(capture(app).opening.rate).toBe(10)
})

it('replays the earlier visible passage after selecting a below-horizon greatest eclipse', async () => {
  const app = await startExploration(origin)
  const event = eventById('2026-03-03')!
  const opportunity = eclipseOpening(event, ny, 'world')!
  const after = atEclipseTime(opportunity, Math.round(event.peak / 1000) * 1000)
  expect(after.visibility).toBe('blocked')
  app.launchOpportunity(after, app.guideSource()!, false, () => {})
  await nextTick()
  draw()
  expect(app.currentOptics()!.moon.altitudeDeg).toBeLessThan(0)
  app.lunarVisit.watch()
  expect(app.travel.utcMs).toBe(after.playback!.startUtcMs)
  expect(app.currentOptics()!.moon.altitudeDeg).toBeGreaterThan(0)
  vi.advanceTimersByTime(40000)
  draw()
  expect(app.travel.utcMs).toBe(after.eclipse!.setUtcMs)
  expect(app.view.altitude).toBe(0)
})

it('keeps a setting Moon clear of an expanded dock without tilting below the horizon', async () => {
  const app = await startExploration(origin)
  const opportunity = eclipseOpening(eventById('2026-03-03')!, ny, 'world')!
  const viewport = { width: 390, height: 844, insets: { top: 105, bottom: 458 } }
  const t = opportunity.eclipse!.setUtcMs! - 1000
  app.launchOpportunity(opportunity, app.guideSource()!, false, () => {})
  app.lunarVisit.setViewport(viewport.width, viewport.height, viewport.insets)
  app.lunarVisit.seek(t)
  await nextTick()
  draw()
  for (const close of [false, true]) {
    if (close) {
      app.lunarVisit.zoom()
      draw()
    }
    const view = eclipseAim(opportunity, t, close, viewport)
    const rect = eclipseRect(opportunity, t, view, viewport)
    expect(view.altitude).toBe(0)
    expect(app.view).toEqual(view)
    expect(setView.mock.lastCall![3]).toEqual(rect)
    const moon = app.currentOptics()!.moon
    const y = skyProjection(view, moon, viewport.width / viewport.height)!.y
    const below = rect.top + (rect.height * (1 - y)) / 2
    expect(below).toBeLessThan(viewport.height - viewport.insets.bottom - 7)
    expect(below).toBeGreaterThan(viewport.insets.top)
    expect(rect.height).toBe(viewport.height)
  }
  const low = capture(app)
  expect(low.opening.view).toEqual(app.view)
  app.lunarVisit.setViewport(390, 844, { top: 105, bottom: 150 })
  draw()
  expect(setView.mock.lastCall![3]).toBeNull()
  expect((await app.activateScenario(low)).ok).toBe(true)
  await settle()
  expect(app.view).toEqual(low.opening.view)
  expect(app.travel.utcMs).toBe(t)
  expect(app.lunarVisit.following).toBe(false)
  expect(setView.mock.lastCall![3]).toBeNull()
})

it('honors Moonlight off and waits for an explicit Watch after enabling it', async () => {
  const app = await startExploration(origin)
  const source = app.guideSource()!
  source.setup.conditions = { ...source.setup.conditions, moonlight: false }
  app.launchOpportunity(item, source, true, () => {})
  await nextTick()
  expect(app.playing.value).toBe(false)
  expect(app.lunarVisit.guided).toBe(false)
  app.enableSubject()
  await nextTick()
  expect(app.playing.value).toBe(false)
  app.lunarVisit.watch()
  expect(app.lunarVisit.guided).toBe(true)
  expect(app.playing.value).toBe(true)
})

it('temporarily borrows eclipse lighting and keeps millisecond anchors and ordinary dates unchanged', async () => {
  const app = await startExploration(origin)
  const current = capture(app)
  const { lunarEclipses: _, ...old } = current.sky
  const legacy = createScenario({
    sky: { ...old, epochUtcMs: origin },
    presentation: current.presentation,
    opening: openingAt(origin, current.opening.view),
  })
  if (!legacy.ok) throw Error('Legacy fixture rejected')
  expect((await app.activateScenario(legacy.scenario)).ok).toBe(true)
  await settle()
  const before = capture(app)
  expect(astronomyTick(origin, totality)).toBe(Math.floor((totality - origin) / 1000))
  expect(astronomyTick(origin, origin + 1173, 1)).toBe(1)
  app.launchOpportunity(item, app.guideSource()!, false, () => {})
  app.lunarVisit.seek(totality)
  await settle()
  expect(app.snapshot.value?.utcMs).toBe(totality)
  expect(app.currentOptics()?.eclipse?.phase).toBe('total')
  const snapshot = capture(app)
  expect(snapshot.sky.epochUtcMs).toBe(origin)
  expect(snapshot.sky.lunarEclipses).toBe(1)
  app.leaveExample()
  await settle()
  expect(capture(app)).toEqual(before)
  expect(before.sky.lunarEclipses).toBeUndefined()
  expect((await app.activateScenario(snapshot)).ok).toBe(true)
  await settle()
  expect(app.snapshot.value?.utcMs).toBe(totality)
  expect(app.currentOptics()?.eclipse?.phase).toBe('total')
})
