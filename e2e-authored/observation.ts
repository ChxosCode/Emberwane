import type { ScenarioFile } from '../src/scenarios/file'
import { expect, type Page } from '../tools/release/browser'
import { click } from '../e2e-durability/profile'

export const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const canvas = (p: Page) => p.getByLabel('Night sky', { exact: true })
const center = { x: 540, y: 300, width: 200, height: 200 }
export async function settled(p: Page) {
  await expect(canvas(p)).toHaveAttribute('aria-busy', 'false')
  await p.evaluate(async () => {
    await document.fonts.ready
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    )
  })
}
export async function open(p: Page, file: ScenarioFile) {
  await click(p, 'Explore', 'My scenarios')
  const picker = p.waitForEvent('filechooser')
  await click(p, 'Open scenario file')
  await (
    await picker
  ).setFiles({
    name: 'view.emberwane.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(file)),
  })
  const t = performance.now()
  await click(p, 'Open sky')
  await expect(p.getByRole('dialog')).toHaveCount(0, { timeout: 30000 })
  await settled(p)
  await expect(button(p, 'Play')).toBeVisible()
  return performance.now() - t
}
export const crop = async (p: Page, clip = center) => {
  await settled(p)
  // The short file-open confirmation sits outside the HUD. Its shadow
  // reaches the top of the terrain crop. Leave alerts and interruptions visible.
  return p.screenshot({
    clip,
    style: '.hud, .sky-status:has([role=status]) {visibility:hidden !important}',
    scale: 'css',
  })
}

export async function setFlashes(p: Page, enabled: boolean) {
  const map = p.getByRole('button', { name: /^Sky map / })
  const folded = (await map.getAttribute('aria-expanded')) === 'false'
  if (folded) await map.click()
  const flashes = button(p, 'Environmental flashes')
  await expect(flashes).toHaveAttribute('aria-pressed', String(!enabled))
  await flashes.click()
  await expect(flashes).toHaveAttribute('aria-pressed', String(enabled))
  if (folded) await map.click()
}

export async function recoverGraphics(p: Page) {
  const canvas = p.getByLabel('Night sky', { exact: true })
  await canvas.evaluate((el: HTMLCanvasElement) => {
    const ext = el.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
    window.addEventListener('resume-authored', () => ext.restoreContext(), { once: true })
    ext.loseContext()
  })
  await expect(p.locator('dialog[data-interruption] [role=alert]')).toContainText(
    'Graphics interrupted',
  )
  await p.evaluate(() => window.dispatchEvent(new Event('resume-authored')))
  await expect(p.locator('dialog[data-interruption]')).toBeHidden()
}
