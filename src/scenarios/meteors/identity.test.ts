import { expect, it } from 'vitest'
import { createArrivals, entryRegion } from '../../simulation/arrivals'
import { randomStream } from '../../simulation/arrivals/sampling'
import { physicalKey } from '../../simulation/arrivals/identity'
import { createFlight } from '../../simulation/flights/model'
import { flightObserver, receivedMagnitude } from '../../simulation/flights/observer'
import { structuralSettings } from '../../simulation/fragmentation/settings'
import { resolveMaterial } from '../../simulation/materials'
import { numericalSolution, solveTrace } from '../../simulation/solutions'
import { defaultConditions } from '../../simulation/visibility/environment'
import { observerDraw } from '../../simulation/visibility/perception'
import { assessSolution, environmentAtPeak } from '../../simulation/visibility/sightings'
import { createMeteor, duplicateMeteor, resolveMeteor, resolveMeteorSet } from './index'
import { referenceMeteor, valid } from './fixture'

// Independent display readings from the two packaged 9B.6 journeys.
// Neither the fixture nor the authored definition contains a solver trace.
it.each([
  { massMg: 316, utc: '2026-08-13T08:18:22.244Z', watts: 17819, mag: '-2.92' },
  { massMg: 710, utc: '2026-08-13T08:18:22.277Z', watts: 39570, mag: '-3.81' },
])(
  'recovers the 9B.6 $massMg mg Perseid after rescheduling and a JSON round trip',
  ({ massMg, utc, watts, mag }) => {
    const { values, site, epoch } = referenceMeteor('PER')
    const delay = 60_000
    const event = valid(
      createMeteor(
        {
          ...values,
          profile: 'reference',
          experiment: { ...values.experiment, massMg },
          breakup: null,
          time: { kind: 'relative', offsetMs: values.source.utcMs - epoch },
          appearance: null,
          spectrum: null,
        },
        epoch,
      ),
    )
    const restored = valid(
      resolveMeteor(JSON.parse(JSON.stringify(event.definition)), epoch + delay),
    )
    const solve = (particle: typeof event) =>
      numericalSolution(
        solveTrace(particle.incident, 'experiment', particle.definition.experiment, {
          profile: particle.definition.profile,
        }),
      )
    const baseline = solve(event)
    const flight = solve(restored)
    expect(flight.peakMs).toBe(baseline.peakMs + delay)
    expect(new Date(flight.peakMs - delay).toISOString()).toBe(utc)
    expect(Math.round(flight.sample(flight.peakMs)!.opticalW)).toBe(watts)
    expect(receivedMagnitude(flightObserver(site), flight, flight.peakMs, 0.2).toFixed(2)).toBe(mag)
    for (const at of [flight.peakMs, flight.onsetMs, flight.endMs, flight.peakMs])
      expect(flight.sample(at)).toEqual(baseline.sample(at - delay))
  },
)

it.each(['GEM', 'PER'] as const)(
  'preserves the %s realization across copies, worker IDs and independent observer draws',
  (name) => {
    const { epoch, entry, values, shower } = referenceMeteor(name)
    const initial = valid(createMeteor(values, epoch))
    const replacement = valid(resolveMeteor(JSON.parse(JSON.stringify(initial.definition)), epoch))
    const copy = valid(duplicateMeteor(replacement.definition, 'authored:copy', epoch))
    const second = valid(duplicateMeteor(copy.definition, 'authored:again', epoch))
    expect(replacement.original).toEqual(entry)
    expect(replacement.entry.id).toBe(values.id)
    expect(replacement.entry.massMg).toBe(316)
    expect(copy.definition).toEqual({
      ...replacement.definition,
      id: 'authored:copy',
      role: 'addition',
    })
    expect(second.definition.role).toBe('addition')
    expect(entry).not.toHaveProperty('draws')
    const baseline = solveTrace(entry, 'experiment', values.experiment, {
      profile: values.profile,
      breakup: values.breakup!,
    })
    expect(baseline.layout!.events[0]?.kind).toBe('split')
    const branches = new Set<string>()
    for (const event of [replacement, copy, second]) {
      const initial = structuredClone(event.incident)
      expect(physicalKey(initial)).toBe(entry.id)
      expect(resolveMaterial(initial, 'mixture')).toEqual(resolveMaterial(entry, 'mixture'))
      expect(structuralSettings(initial, 'mixed', 'mixture')).toEqual(
        structuralSettings(entry, 'mixed', 'mixture'),
      )
      const empirical = createFlight(initial, shower)!
      expect({ ...empirical, entry }).toEqual(createFlight(entry, shower))
      const { experiment, breakup, profile } = event.definition
      const trace = solveTrace(initial, 'experiment', experiment, { profile, breakup: breakup! })
      expect(trace.entry).toEqual(event.entry)
      expect(trace.knots).toEqual(baseline.knots)
      expect(trace.layout!.budget).toEqual(baseline.layout!.budget)
      for (const branch of trace.layout!.branches) {
        expect(branch.id.startsWith(event.entry.id + '/')).toBe(true)
        expect(branches.has(branch.id)).toBe(false)
        branches.add(branch.id)
      }
      const solution = numericalSolution(trace)
      expect(solution.sample(solution.peakMs)).toEqual(
        numericalSolution(baseline).sample(solution.peakMs),
      )
      for (const seed of [0, 1, 0xffffffff]) {
        const key = event === replacement ? entry.id : event.definition.id
        expect(observerDraw(solution.entry, seed)).toBe(randomStream(key, 'perception-v1', seed)())
      }
    }
    expect(observerDraw(copy.entry, 1)).not.toBe(observerDraw(entry, 1))
  },
)

it('scores the replacement with the original draw, and an independent copy with its own draw', () => {
  const { values, epoch, entry, site, shower } = referenceMeteor()
  const event = valid(createMeteor({ ...values, breakup: null }, epoch))
  const copy = valid(duplicateMeteor(event.definition, 'authored:independent', epoch))
  const solve = (particle: typeof entry) =>
    numericalSolution(
      solveTrace(particle, 'experiment', values.experiment, { profile: values.profile }),
    )
  const base = solve(entry),
    applied = solve(event.incident),
    independent = solve(copy.incident)
  const observer = flightObserver(site)
  let different = false
  for (let observerSeed = 0; observerSeed < 64 && !different; observerSeed++) {
    const sky = environmentAtPeak(
      base,
      site,
      { ...defaultConditions, observerSeed, limit: 2 },
      shower,
    )
    const original = assessSolution(base, observer, sky)
    expect(original.referenceProbability).toBeGreaterThan(0)
    expect(original.referenceProbability).toBeLessThan(1)
    expect(assessSolution(applied, observer, sky)).toEqual(original)
    const next = assessSolution(independent, observer, sky)
    expect(next).toEqual({
      ...original,
      seen: observerDraw(copy.entry, observerSeed) < original.referenceProbability,
    })
    different = next.seen !== original.seen
  }
  expect(different).toBe(true)
})

it('hides the claimed source outside the new minute, and restores only what the active stream supplies', () => {
  const { values, epoch, entry, generated, arrivals, region, shower } = referenceMeteor()
  const next = epoch + 60_000
  const moved = valid(
    createMeteor({ ...values, time: { kind: 'relative', offsetMs: 60000 } }, epoch),
  )
  const added = valid(duplicateMeteor(moved.definition, 'authored:added', epoch))
  const definitions = [moved.definition, added.definition]
  const set = valid(resolveMeteorSet(definitions, epoch))
  expect(set.find(added.definition.id)).toEqual(added)
  expect(set.replacementFor(entry.id)).toEqual(moved)
  const others = generated.filter((e) => e.id !== entry.id)
  expect(set.entriesBetween(epoch, next, generated)).toEqual(others)
  expect(set.entriesBetween(next, next + 1, [])).toEqual([added.entry, moved.entry])
  expect(set.entriesBetween(next, next, [])).toEqual([])
  expect(set.entriesBetween(next, next + 1, [])).toEqual(
    valid(resolveMeteorSet([...definitions].reverse(), epoch)).entriesBetween(next, next + 1, []),
  )
  expect(arrivals.between(epoch, next, region)).toEqual(generated)
  const regenerated = createArrivals(37, shower).between(epoch, next, region)
  expect(set.entriesBetween(epoch, next, regenerated)).toEqual(regenerated)
  expect(set.entriesBetween(epoch, next, generated)).toEqual(others)
  const restored = valid(resolveMeteorSet([added.definition], epoch))
  expect(restored.replacementFor(entry.id)).toBeUndefined()
  expect(restored.entriesBetween(epoch, next, regenerated)).toEqual(regenerated)
  expect(restored.entriesBetween(epoch, next, generated)).toEqual(generated)
  expect(restored.entriesBetween(next, next + 1, [])).toEqual([added.entry])
  expect(set.replacementFor(entry.id)).toEqual(moved)
})

it('retains a Perseid in a winter sky with another seed, site, schedule and mass threshold', () => {
  const { values, epoch, entry } = referenceMeteor('PER')
  const winter = referenceMeteor('GEM')
  const site = { latitudeDeg: 64, longitudeDeg: -22, elevationM: 0 }
  const generated = createArrivals(9, winter.shower)
    .between(winter.epoch, winter.epoch + 60000, entryRegion(site, 150))
    .filter((e) => e.massMg >= 1000)
  const offsetMs = entry.utcMs - epoch
  const relative = valid(createMeteor({ ...values, time: { kind: 'relative', offsetMs } }, epoch))
  const absolute = valid(createMeteor({ ...values, id: 'authored:fixed', role: 'addition' }, epoch))
  const changed = valid(resolveMeteorSet([relative.definition, absolute.definition], winter.epoch))
  const moved = changed.find(relative.entry.id)!
  expect(moved.original).toEqual(entry)
  expect(moved.shower.id).toBe('PER')
  expect(moved.entry).toEqual({ ...relative.entry, utcMs: winter.epoch + offsetMs })
  expect(changed.find(absolute.entry.id)).toEqual(absolute)
  expect(changed.entriesBetween(winter.epoch, winter.epoch + 60000, generated)).toContainEqual(
    moved.entry,
  )
  expect(moved.entry.massMg).toBeLessThan(1000)
  expect(flightObserver(site).direction(moved.entry.positionEcefKm).occluded).toBe(true)
  expect(valid(resolveMeteor(moved.definition, epoch))).toEqual(relative)
})

it('keeps zero emission intentional without reinstating the generated light', () => {
  const { values, entry, epoch } = referenceMeteor()
  const dark = valid(
    createMeteor(
      { ...values, breakup: null, experiment: { ...values.experiment, efficiencyPercent: 0 } },
      epoch,
    ),
  )
  const set = valid(resolveMeteorSet([dark.definition], epoch))
  expect(set.entriesBetween(entry.utcMs, entry.utcMs + 1, [entry])).toEqual([dark.entry])
  const trace = solveTrace(dark.incident, 'experiment', dark.definition.experiment, {
    profile: dark.definition.profile,
  })
  expect(trace.light.peak).toBeNull()
  expect(trace.light.opticalJ).toBe(0)
})
