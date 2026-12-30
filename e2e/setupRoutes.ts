import type { Locator, Page } from '@playwright/test'

// A named scenario or guided visit replaces the location in the header.
export function observationTitle(page: Page) {
  return page.getByRole('button', { name: /^(Change location|Observation settings)$/ })
}

// Activate the visible controls. Only the standalone demo opens settings directly.
export async function openObservationSettings(
  page: Page,
  via: 'click' | 'tap' | 'keyboard' = 'click',
) {
  const open = (button: Locator) => (via === 'keyboard' ? button.press('Enter') : button[via]())
  const demo = page.getByRole('button', { name: 'Observation settings', exact: true })
  if (await demo.isVisible()) return open(demo)
  const rail = page.getByRole('navigation', { name: 'Observation controls' })
  const settings = rail.getByRole('button', { name: 'Settings', exact: true })
  if (!(await settings.isVisible()))
    await open(rail.getByRole('button', { name: 'More', exact: true }))
  await open(settings)
}

// Setup changes are staged in Observation, independently of the live sky controls.
export function setupTab(page: Page, name: 'Start' | 'Meteors' | 'Sky & display') {
  return page
    .getByRole('group', { name: 'Observation sections' })
    .getByRole('button', { name, exact: true })
    .click()
}
export const selectedShower = (page: Page) =>
  page.getByRole('radiogroup', { name: 'Meteor shower' }).getByRole('radio', { checked: true })
export async function chooseShower(page: Page, id: 'GEM' | 'PER') {
  await setupTab(page, 'Start')
  await page
    .getByRole('radiogroup', { name: 'Meteor shower' })
    .getByRole('radio', { name: id === 'GEM' ? 'Geminids' : 'Perseids' })
    .check()
}
