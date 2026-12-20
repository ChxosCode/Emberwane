import { makeUnavailable } from '../e2e/fixtures/unavailableWork'
import { nameSky, openSky, rows } from '../e2e/fixtures/workspaceRows'
import { createStudy, mass, trial } from './experiment'
import { click, evidence, expect, type Page, resume, start, test } from './profile'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const review = (p: Page) => p.getByRole('dialog', { name: 'Unavailable autosave', exact: true })
const confirm = (p: Page) =>
  p.getByRole('dialog', { name: 'Discard unavailable autosave?', exact: true })

async function discard(p: Page) {
  await expect(review(p)).toBeVisible()
  await expect(button(p, 'Keep work')).toBeFocused()
  await click(p, 'Discard unavailable autosave')
  await expect(confirm(p)).toBeVisible()
  await expect(button(p, 'Keep work')).toBeFocused()
  await click(p, 'Discard autosave')
  await expect(p.getByText(/Unavailable autosave discarded\./)).toBeVisible()
}

async function savedTrial(p: Page, owner: string | null, mg: number) {
  async function work() {
    const { named, unnamed } = await rows(p)
    return owner === null ? unnamed[0] : named.find((row) => row.owner === owner)
  }
  await expect
    .poll(
      async () => (await work())?.snapshot.investigation?.flight.previous.trial?.experiment.massMg,
    )
    .toBe(mg)
  return (await work())!
}

test('Unavailable named work', async ({ profile }) => {
  const title = 'Winter'
  const p = await profile.launch()
  await createStudy(p, title)
  const winter = (await rows(p)).skies[0]!
  await click(p, 'Save underlying sky', 'Save a copy')
  await nameSky(p, 'Healthy study')
  const initial = await rows(p)
  expect(initial.named).toHaveLength(2)
  const other = initial.named.find((row) => row.owner !== winter.id)!
  const old = initial.named.find((row) => row.owner === winter.id)!

  // Simulate a newer autosave in one slot only. The saved definition and the
  // unrelated autosave must remain unchanged across both restarts.
  await makeUnavailable(p, winter.id)
  const unavailable = await rows(p)
  const next = await profile.launch()
  await start(next)
  await openSky(next, title)
  await click(next, 'Explore', 'My scenarios')
  const row = next.getByRole('group', { name: title, exact: true })
  const inspect = row.getByRole('button', { name: 'Review work', exact: true })
  await expect(button(next, 'Resume Flight · Healthy study')).toBeEnabled()
  await inspect.click()
  await expect(review(next)).toContainText(title)
  await click(next, 'Keep work')
  await expect(inspect).toBeFocused()
  expect(await rows(next)).toEqual(unavailable)
  await inspect.click()
  await discard(next)
  expect(await rows(next)).toEqual({ skies: initial.skies, named: [other], unnamed: [] })

  await click(next, 'Close library')
  const activity = button(next, 'Geminids activity')
  if ((await activity.getAttribute('aria-expanded')) === 'false') await activity.click()
  await click(next, 'Inspect flight', 'Edit experiment')
  await trial(next, 710)
  const fresh = await savedTrial(next, winter.id, 710)
  expect(fresh.workspaceId).not.toBe(old.workspaceId)
  const restarted = await profile.launch()
  await start(restarted)
  await resume(restarted, 'Flight', title)
  await expect(mass(restarted)).toHaveValue('710')
  await expect(button(restarted, 'Loop experiment')).toBeEnabled()
  const retained = await rows(restarted)
  expect(retained.skies).toEqual(initial.skies)
  expect(retained.named).toHaveLength(2)
  expect(retained.named).toContainEqual(other)
  expect(retained.named).toContainEqual(fresh)
  expect(retained.unnamed).toEqual([])
  evidence({
    fault: 'future',
    unrelatedStudies: 1,
    recoveredMg: Number(await mass(restarted).inputValue()),
  })
})

test('Unavailable unnamed work', async ({ profile }) => {
  const p = await profile.launch()
  await start(p)
  await p.keyboard.press('t')
  await expect.poll(async () => (await rows(p)).unnamed.length).toBe(1)
  await makeUnavailable(p, null, 'damaged')
  const unavailable = await rows(p)
  const next = await profile.launch()
  await next.clock.install()
  await start(next)
  await click(next, 'Explore', 'Inspect a Geminid', 'Edit experiment')
  await trial(next, 420)
  await click(next, 'Review work')
  await expect(review(next)).toContainText('Unnamed sky')
  await expect(review(next)).not.toContainText('privateMarker')
  await click(next, 'Keep work')
  await expect(next.getByRole('dialog')).toHaveCount(0)
  await expect(mass(next)).toHaveValue('420')
  expect(await rows(next)).toEqual(unavailable)
  await click(next, 'Review work')
  await discard(next)
  await expect(next.getByRole('dialog')).toHaveCount(0)
  await expect(mass(next)).toHaveValue('420')

  // Wait beyond both autosave deadlines and force a visibility flush. Only
  // the following deliberate edit should be able to claim the cleared slot.
  await next.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent('pagehide'))
    window.dispatchEvent(new PageTransitionEvent('pageshow'))
  })
  await next.clock.fastForward(6000)
  expect(await rows(next)).toEqual({ skies: [], named: [], unnamed: [] })
  await trial(next, 880)
  const fresh = await savedTrial(next, null, 880)
  expect(fresh.workspaceId).not.toBe(unavailable.unnamed[0]!.workspaceId)
  const restarted = await profile.launch()
  await start(restarted)
  await resume(restarted, 'Flight')
  await expect(mass(restarted)).toHaveValue('880')
  await expect(button(restarted, 'Loop experiment')).toBeEnabled()
  expect(await rows(restarted)).toEqual({ skies: [], named: [], unnamed: [fresh] })
  evidence({
    fault: 'damaged',
    liveMg: 420,
    recoveredMg: Number(await mass(restarted).inputValue()),
  })
})
