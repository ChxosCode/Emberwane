import { showModels } from './tools'
import { expect, test, type Page } from '../tools/release/browser'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })

// Read Chromium's computed tree, including native modal exclusion and implicit
// live regions. Skip ignored nodes but follow their children. This checks what
// is exposed, not which updates a particular screen reader will speak.
async function inspect(page: Page, example: string) {
  const session = await page.context().newCDPSession(page)
  await page.goto('/')
  for (const action of ['Pause', 'Explore', example]) await button(page, action).click()
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 15000 })
  return async () => {
    const { nodes } = await session.send('Accessibility.getFullAXTree')
    const byId = new Map(nodes.map((n) => [n.nodeId, n]))
    function text(id: string): string {
      const node = byId.get(id)
      if (!node) return ''
      if (!node.ignored && node.role?.value === 'StaticText') return node.name?.value ?? ''
      return (node.childIds ?? []).map(text).filter(Boolean).join(' ')
    }
    const exposed = nodes
      .filter((n) => !n.ignored)
      .map((n) => ({
        role: n.role?.value,
        name: n.name?.value,
        description: n.description?.value,
        value: n.value?.value,
        properties: Object.fromEntries((n.properties ?? []).map((p) => [p.name, p.value.value])),
        text: () => text(n.nodeId),
      }))
    return {
      find: (role: string, name: string) => exposed.find((n) => n.role === role && n.name === name),
      messages: exposed
        .filter((n) => ['assertive', 'polite'].includes(n.properties.live))
        .map((n) => n.text())
        .filter(Boolean),
    }
  }
}

test('the hidden sky exposes a way back and separates the two Perseid visibility estimates on request', async ({
  page,
}) => {
  const read = await inspect(page, 'Inspect a Perseid')
  await showModels(page)
  await button(page, 'Jump to thermal emission peak').click()
  await button(page, 'Watch').click()
  await button(page, 'Observing conditions').click()
  await page.getByLabel('Field azimuth', { exact: true }).press('Home')
  await expect(page.getByTestId('field-chance')).toHaveText('1.81%')
  await button(page, 'Hide controls').click()
  const hidden = await read()
  expect(hidden.find('Canvas', 'Night sky')?.description).toContain('Tab to Show controls')
  expect(hidden.find('button', 'Show controls')?.properties.focusable).toBe(true)
  expect(hidden.find('slider', 'Field azimuth')).toBeUndefined()
  expect(hidden.find('slider', 'Flight time')).toBeUndefined()
  await page.keyboard.press('s')
  await expect(page.getByRole('region', { name: 'Current view' })).toBeVisible()
  const summary = (await read()).find('region', 'Current view')?.text()
  expect(summary).toMatch(
    /Reference field chance 1\.81 percent.*Simulated outcome Missed.*Watching best path 100\.00 percent/,
  )
  await page.keyboard.press('Escape')
  expect((await read()).find('Canvas', 'Night sky')?.properties.focused).toBe(true)
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  const restored = await read()
  expect(restored.find('button', 'Hide controls')?.properties.focused).toBe(true)
  expect(restored.find('slider', 'Field azimuth')?.value).toBe(0)
})

test('a playing train exposes changing measurements outside live regions and a quiet modal snapshot', async ({
  page,
}) => {
  const epoch = Date.UTC(2026, 11, 14)
  await page.clock.install({ time: epoch })
  const read = await inspect(page, 'Follow a persistent train')
  // Let the guided launch settle, then present one deterministic sample at
  // a time so the accessibility query cannot race the next playback tick.
  await page.clock.pauseAt(epoch + 60000)
  const cursor = page.getByRole('slider', { name: 'Time after flight' })
  // CDP reports the underlying range value even with aria-valuetext. Check
  // the unit-bearing time in the DOM separately from the numerical AX value.
  await expect(cursor).toHaveAttribute('aria-valuetext', '60 seconds after flight end')
  const start = await read()
  expect(start.find('slider', 'Time after flight')).toMatchObject({
    value: 60000,
    description: expect.stringMatching(
      /Afterglow .* ten to the power of negative 14 .* Persistent 0\.1999/,
    ),
  })
  await button(page, 'Play train').click()
  await page.clock.fastForward(1000)
  await expect(cursor).not.toHaveValue('60000')
  const moving = await read()
  expect(moving.find('slider', 'Time after flight')?.value).toBeGreaterThan(60000)
  expect(moving.messages).toEqual([])
  await page.keyboard.press('s')
  await expect(page.getByRole('region', { name: 'Current view' })).toBeVisible()
  const modal = await read()
  expect(modal.find('dialog', 'Help')?.properties.modal).toBe(true)
  expect(modal.find('slider', 'Time after flight')).toBeUndefined()
  expect(modal.find('button', 'Pause train')).toBeUndefined()
  const captured = modal.find('region', 'Current view')?.text()
  expect(captured).toMatch(/Source · persistent.*Received · persistent.*Mean drift .* meters/)
  const clock = page.getByLabel('Time after flight', { exact: true })
  const position = await clock.inputValue()
  await page.clock.fastForward(1000)
  await expect(clock).not.toHaveValue(position)
  expect((await read()).find('region', 'Current view')?.text()).toBe(captured)
  await button(page, 'Refresh').click()
  const updated = await read()
  expect(updated.find('region', 'Current view')?.text()).not.toBe(captured)
  expect(updated.messages).toEqual(['Snapshot refreshed.'])
  await page.keyboard.press('Escape')
  expect((await read()).find('button', 'Pause train')?.properties.focused).toBe(true)
})

test('a compact drawer exposes the correction and the settled result alongside the active graph', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const read = await inspect(page, 'Inspect a Geminid')
  await button(page, 'Edit experiment').click()
  const mass = page.getByRole('spinbutton', { name: 'Mass', exact: true })
  await mass.fill('-1')
  await mass.press('Tab')
  const invalid = await read()
  const field = invalid.find('spinbutton', 'Mass')
  expect(field?.properties.invalid).toBe('true')
  expect(field?.description).toMatch(
    /0\.01 to 1000000 milligrams.*Last applied 110\.7338 milligrams/,
  )
  expect(invalid.messages).toEqual(['Mass. ' + field?.description])
  expect(invalid.find('button', 'Restore value')?.properties.focused).toBe(true)
  expect(invalid.find('slider', 'Flight time')?.description).toMatch(/Thermal.*1,480 watts/)
  await page.keyboard.press('Enter')
  const restored = await read()
  expect(restored.find('spinbutton', 'Mass')).toMatchObject({
    description: 'milligrams',
    properties: { invalid: 'false', focused: true },
  })
  expect(restored.messages).toEqual([])
  await mass.fill('316')
  await mass.press('Enter')
  await expect.poll(async () => (await read()).messages).toEqual(['Experiment results available.'])
  await button(page, 'Collapse Experiment').click()
  const folded = await read()
  expect(folded.find('spinbutton', 'Mass')).toBeUndefined()
  expect(folded.find('button', 'Reopen Experiment')?.properties).toMatchObject({
    focused: true,
    expanded: false,
  })
  expect(folded.find('slider', 'Flight time')?.description).toMatch(/Experiment .* watts/)
})

test('the selected observer, chart description and on-demand reading agree on the sign of the margin', async ({
  page,
}) => {
  const read = await inspect(page, 'Explore a fireball')
  await page.keyboard.press('o')
  await page.getByLabel('Recovery graph').selectOption('margin')
  await button(page, '+5s').click()
  for (const [slot, other, margin] of [
    ['A', 'B', 'negative 0.052'],
    ['B', 'A', 'positive 0.064'],
  ] as const) {
    const observer = 'Observer ' + slot
    await button(page, observer).click()
    if (slot === 'B')
      await expect
        .poll(async () => (await read()).messages)
        .toEqual(['Recovery readings updated for observer B.'])
    const study = await read()
    expect(study.find('button', observer)?.properties.pressed).toBe('true')
    expect(study.find('button', 'Observer ' + other)?.properties.pressed).toBe('false')
    const description = study.find('slider', 'Recovery time')?.description
    expect(description).toContain(observer + ' · HIP 104756 · Effective ' + margin + ' magnitudes')
    await page.keyboard.press('s')
    await expect(page.getByRole('region', { name: 'Current view' })).toBeVisible()
    const current = (await read()).find('region', 'Current view')?.text()
    expect(current).toContain('Recovery · ' + observer)
    expect(current).toContain('Effective margin ' + margin + ' magnitudes')
    expect(current).not.toContain('Observer ' + other)
    await page.keyboard.press('Escape')
    expect((await read()).find('button', observer)?.properties.focused).toBe(true)
  }
})
