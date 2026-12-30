import { test, expect, type Page } from '../tools/release/browser'
import { observationTitle, openObservationSettings, chooseShower } from './setupRoutes'
import { openActivity, seekUtc } from './observationRoutes'
import { streamMetrics, perseidShower } from '../src/simulation/showers'
import { ephemerisAt } from '../src/astronomy/ephemeris'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const field = (p: Page, name: string) => p.getByLabel(name, { exact: true })
test.use({ reducedMotion: 'reduce' })
async function configure(p: Page, url = '/') {
  await p.goto(url)
  await button(p, 'Pause').click()
  await openObservationSettings(p)
  await chooseShower(p, 'PER')
}

test('seasonal activity is separate from the flight and marker switches', async ({ page: p }) => {
  // Entry markers and the local entry ledger are retained in research.
  await p.goto('/?research')
  await button(p, 'Pause').click()
  await seekUtc(p, '2026-04-10T08:01:20.000Z')
  await p.setViewportSize({ width: 320, height: 568 })
  const large = await p.addStyleTag({ content: '* {font-size: max(20px, 1rem) !important}' })
  await expect(observationTitle(p)).toBeInViewport()
  await button(p, 'Sky').click()
  await expect(p.getByText('Quiet sky', { exact: true })).toBeInViewport()
  await large.evaluate((el) => {
    el.parentNode?.removeChild(el)
  })
  await p.getByRole('button', { name: /Quiet sky/ }).click()
  const flights = button(p, 'Meteor flights')
  const markers = button(p, 'Entry markers')
  await expect(flights).toHaveAttribute('aria-pressed', 'true')
  await flights.click()
  await markers.click()
  await expect(flights).toHaveAttribute('aria-pressed', 'false')
  await expect(markers).toHaveAttribute('aria-pressed', 'true')
  await expect(p.getByText(/No supported showers are active/)).toBeVisible()
  await flights.click()
  await button(p, 'Close sky controls').click()
  await p.setViewportSize({ width: 1280, height: 800 })
  await openObservationSettings(p)
  await chooseShower(p, 'PER')
  await button(p, 'Use peak date').click()
  await button(p, 'Restart observation').click()
  await button(p, 'Discard and continue').click()
  await expect(button(p, 'Perseids activity')).toBeVisible()
  await expect(field(p, 'Simulation UTC')).toHaveAttribute('datetime', '2026-08-13T08:01:20.000Z')
})

function beforePerseidSeason() {
  // A stream can be active for only part of a minute. Use the published
  // curve rather than the rounded date range or the local number of entries.
  let first = Date.UTC(2026, 6, 1) / 1000,
    last = Date.UTC(2026, 7, 13) / 1000
  while (last - first > 1) {
    const mid = Math.floor((last + first) / 2)
    const sky = ephemerisAt(mid * 1000)
    if (streamMetrics(perseidShower, sky.solarLongitudeJ2000Deg, 0).activity > 0) last = mid
    else first = mid
  }
  return new Date((last - 5) * 1000).toISOString()
}

test('Guided Highlights follows the stream boundary both ways without needing an entry', async ({
  page: p,
}) => {
  const at = beforePerseidSeason()
  await p.goto('/')
  await button(p, 'Pause').click()
  await seekUtc(p, at)
  await button(p, 'Sky').click()
  const highlights = p.getByRole('region', { name: 'Highlights' })
  await expect(highlights.getByText('Quiet sky', { exact: true })).toBeVisible()
  await p.keyboard.press('l')
  await expect(highlights.getByText('Perseids', { exact: true })).toBeVisible()
  await p.keyboard.press('j')
  await expect(highlights.getByText('Quiet sky', { exact: true })).toBeVisible()
  await expect(field(p, 'Simulation UTC')).toHaveAttribute('datetime', at)
})

test('the research activity label follows a real stream boundary in both directions', async ({
  page: p,
}) => {
  const at = beforePerseidSeason()
  await configure(p, '/?research')
  await field(p, 'Start date (UTC)').fill(at.slice(0, 10))
  await field(p, 'Start time (UTC)').fill(at.slice(11, 19))
  await button(p, 'Restart observation').click()
  await expect(field(p, 'Simulation UTC')).toHaveAttribute('datetime', at)
  await expect(button(p, 'Perseids activity')).toHaveCount(0)
  await p.keyboard.press('l')
  await expect(button(p, 'Perseids activity')).toBeVisible()
  await openActivity(p)
  await expect(p.getByText('No local entries this minute')).toBeVisible()
  await p.keyboard.press('j')
  await expect(button(p, 'Perseids activity')).toHaveCount(0)
  await expect(field(p, 'Simulation UTC')).toHaveAttribute('datetime', at)
})

test('a phone shows the peak and Chicago consequences with the staged start, including invalid coordinates', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await configure(p, '/?research')
  const date = field(p, 'Start date (UTC)')
  const time = field(p, 'Start time (UTC)')
  const lat = field(p, 'Latitude (°)')
  const peak = button(p, 'Use peak date')
  const chicago = button(p, 'Use Chicago preset')
  await expect(p.getByText('No generated Perseids at this start.')).toBeInViewport()
  await expect(peak).toContainText('13 Aug 2026')
  await expect(peak).toBeInViewport({ ratio: 1 })
  await expect(chicago).toContainText('08:00 UTC')
  const dialog = p.getByRole('dialog', { name: 'Observation settings' })
  await expect(dialog.getByText('Chicago', { exact: true })).toBeInViewport()
  await expect(lat).toBeInViewport({ ratio: 1 })
  await expect(button(p, 'Restart observation')).toBeInViewport({ ratio: 1 })
  await time.fill('06:32:10')
  await date.fill('2025-12-14')
  await lat.fill('91')
  await expect(lat).toHaveAttribute('aria-invalid', 'true')
  await expect(peak).toContainText('12 Aug 2025')
  await peak.click()
  await expect(lat).toHaveValue('91')
  await expect(lat).toHaveAttribute('aria-invalid', 'true')
  await expect(date).toHaveValue('2025-08-12')
  await expect(time).toHaveValue('06:32:10')
  await button(p, 'Restart observation').click()
  await expect(lat).toBeFocused()
  await chicago.click()
  await expect(lat).toHaveValue('41.8781')
  await expect(date).toHaveValue('2026-08-13')
  await expect(time).toHaveValue('08:00:00')
})
