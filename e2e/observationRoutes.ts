import { expect, type Page } from '@playwright/test'

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })

// Follow the same controls as an observer. A compact panel covers the toolbar
// until it is dismissed, so start at Highlights before entering a subject.
export async function openSky(page: Page) {
  const all = button(page, 'View all')
  const close = button(page, /^Close (sky controls|composition|Find in sky)$/)
  const toggle = page
    .getByRole('navigation', { name: 'Observation controls' })
    .getByRole('button', { name: 'Sky', exact: true })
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

// R1 rewinds across the configured start. Reproduce an exact whole-second
// frame with the same UTC editor that a visitor can use, including when the
// displayed second already matches but the running clock had a fraction.
export async function seekUtc(page: Page, iso: string) {
  await button(page, 'Change time').click()
  const dialog = page.getByRole('dialog', { name: 'Time', exact: true })
  await dialog.getByRole('button', { name: 'UTC', exact: true }).click()
  await dialog.getByLabel('Observation date', { exact: true }).fill(iso.slice(0, 10))
  const time = dialog.getByLabel('Observation time', { exact: true })
  const value = iso.slice(11, 19)
  if ((await time.inputValue()) === value)
    await time.fill(value === '00:00:00' ? '00:00:01' : '00:00:00')
  await time.fill(value)
  await dialog.getByRole('button', { name: 'Keep time', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByLabel('Simulation UTC', { exact: true })).toHaveAttribute('datetime', iso)
}
