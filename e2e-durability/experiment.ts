import { expectFlightModel } from '../e2e/tools'
import { nameSky } from '../e2e/fixtures/workspaceRows'
import { click, expect, start, type Page } from './profile'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
export const mass = (p: Page) => p.getByRole('spinbutton', { name: 'Mass', exact: true })
export async function edit(p: Page, value: number) {
  await mass(p).fill(String(value))
  await mass(p).press('Enter')
}

export async function trial(p: Page, value: number, historical = false) {
  await edit(p, value)
  await expect(button(p, 'Loop experiment')).toBeEnabled()
  if (historical) await expect(button(p, 'Experiment')).toHaveAttribute('aria-pressed', 'true')
  else await expectFlightModel(p, 'experiment')
}

export async function createStudy(p: Page, name: string) {
  await start(p)
  await click(p, 'Explore', 'Inspect a Geminid')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await click(p, 'Edit experiment')
  await trial(p, 316)
  await click(p, 'Save underlying sky')
  await nameSky(p, name)
  await expect(button(p, 'Save underlying sky')).toHaveAttribute('aria-description', /^Autosaved /)
}
