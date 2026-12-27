import type { Page } from '@playwright/test'

// A named scenario or guided example replaces the shower in the launcher.
export function observationTitle(page: Page) {
  return page.getByRole('button', { name: / · Observation settings$/ })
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
