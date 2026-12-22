import { expect, type Page } from '@playwright/test'

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })

// Follow the same controls as an observer. A compact panel covers the toolbar
// until it is dismissed, so start at Highlights before entering a subject.
export async function openSky(page: Page) {
  const all = button(page, 'View all')
  const close = button(page, /^Close (sky controls|composition|Find in sky)$/)
  const toggle = button(page, /^Sky map \d/)
  const collapse = button(page, /^Collapse .+ panel$/)
  await expect(toggle.or(close).or(collapse).first()).toBeVisible()
  if (await all.isVisible()) return
  if (await close.isVisible()) await close.click()
  if (!(await toggle.isVisible()) && (await collapse.isVisible())) await collapse.click()
  await toggle.click()
  await expect(all).toBeVisible()
}

export async function openActivity(page: Page) {
  const toggle = button(page, /^(Geminids|Perseids) activity$/)
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
}
export async function openSubject(
  page: Page,
  name: 'Meteors' | 'Observation' | 'Atmosphere' | 'Stars & planets',
) {
  await openSky(page)
  await button(page, name).click()
}
export async function openConditions(page: Page) {
  await openSubject(page, 'Atmosphere')
  await button(page, 'Sky conditions').click()
}
