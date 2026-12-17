import assert from 'node:assert/strict'
import { createArrivals, entryRegion } from '../arrivals'
import { emissionProfiles } from '../emission'
import { compileMaterialEmission, type MaterialEmission } from '../emission/composition'
import { integrateFlight, LIGHT_HISTORY_MS } from '../flights/exposure'
import { flightObserver } from '../flights/observer'
import { breakupDefaults } from '../fragmentation'
import {
  numericalSolution,
  previousUtc,
  solveTrace,
  type FlightSolution,
  type TraceOptions,
} from '../solutions'
import {
  compileComposition,
  compositionProfiles,
  elements,
  sumInventory,
  type CompositionModel,
} from './index'
import { compositionTiming, type CompositionTiming } from './study'

const epoch = Date.UTC(2026, 11, 14, 8, 1, 26, 533)
const chicago = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const observer = flightObserver(chicago)
const entry = createArrivals(837294).between(epoch, epoch + 1, entryRegion(chicago, 150))[0]!
const ci = compositionProfiles.ci
const split = breakupDefaults('split')
const timed = { ...split, trigger: 'time' as const, threshold: 1.15 }
const settings = { lines: 0.5, evolution: false }

function study(label: string, options: TraceOptions = {}) {
  const solution = numericalSolution(solveTrace(entry, 'thermal', undefined, options))
  return { label, solution }
}
const eight = study('Timed split', { breakup: timed })
const histories = [
  study('Intact'),
  study('Two zones', { surfaceMassFraction: 0.25 }),
  eight,
  study('Pressure split', { breakup: split }),
  study('Unequal pair', { breakup: { ...timed, count: 1, fraction: 0.25 } }),
  study('Dust', { breakup: breakupDefaults('dust') }),
  study('Erosion', { breakup: breakupDefaults('erosion') }),
  study('Combined', { breakup: breakupDefaults('combined') }),
]

function close(a: number, b: number) {
  assert(Math.abs(a - b) < 1e-10 * Math.max(1, Math.abs(b)), a + ' differs from ' + b)
}

function checkTransfers({ branches, budget, initialMg, solution }: CompositionModel) {
  for (const element of elements) {
    close(budget.vaporizedMg[element] + budget.residualMg[element], initialMg[element])
    for (const branch of branches) {
      close(branch.initialMg[element], branch.terminalMg[element] + branch.vaporizedMg[element])
      if (branch.termination !== 'split' && branch.termination !== 'release') continue
      const children = branches.filter((b) => b.parentId === branch.id)
      assert(children.length)
      close(
        children.reduce((sum, c) => sum + c.initialMg[element], 0),
        branch.terminalMg[element],
      )
      for (const child of children) {
        close(
          child.initialMg[element] / sumInventory(child.initialMg),
          branch.terminalMg[element] / sumInventory(branch.terminalMg),
        )
      }
    }
  }
  const terminal = solution.sample(solution.endMs)!
  close(sumInventory(budget.vaporizedMg), terminal.vaporizedMg!)
  close(sumInventory(budget.residualMg), terminal.massMg!)
}

function frame(solution: FlightSolution, utcMs: number, model?: MaterialEmission) {
  let flux = 0,
    r = 0,
    g = 0,
    b = 0
  integrateFlight(
    solution,
    observer,
    utcMs,
    (_, head, wake, _source, color) => {
      const weight = head + wake
      flux += weight
      if (color) {
        r += color[0] * weight
        g += color[1] * weight
        b += color[2] * weight
      }
    },
    0.2,
    model,
  )
  return { flux, r, g, b }
}

function checkSamples(c: CompositionModel, light: MaterialEmission, k: number) {
  const { solution, branches, initialMg } = c
  const { onsetMs, peakMs, endMs } = solution
  const times = new Set([onsetMs, peakMs, endMs])
  for (const b of branches) {
    times.add(b.startMs)
    if (b.endMs > b.startMs) times.add(previousUtc(b.endMs))
    times.add(b.endMs)
  }
  for (let t = onsetMs; t < endMs; t += 5) times.add(t)
  for (const t of times) {
    const state = c.sample(t)!
    const sample = solution.sample(t)!
    for (const element of elements) {
      const m = state.solidMg[element]
      const rate = state.rateMgS[element]
      assert(m >= 0 && state.releasedMg[element] >= 0 && rate >= 0)
      close(m + state.releasedMg[element], initialMg[element])
      if (k === 1) {
        close(m, ci.fractions[element] * sample.massMg!)
        close(rate, ci.fractions[element] * sample.massLossMgS!)
      }
    }
    close(sumInventory(state.solidMg), sample.massMg!)
    close(sumInventory(state.releasedMg), sample.vaporizedMg!)
    close(sumInventory(state.rateMgS), sample.massLossMgS!)
  }
  const probes = [peakMs - 12.125, peakMs, peakMs + 1.25, endMs + 7, endMs + LIGHT_HISTORY_MS]
  const frames = probes.map((t) => {
    const spectral = frame(solution, t, light)
    assert.equal(spectral.flux, frame(solution, t).flux)
    return spectral
  })
  for (let i = probes.length - 1; i >= 0; i--)
    assert.deepEqual(frame(solution, probes[i]!, light), frames[i])
  return times.size
}

function lead(t: CompositionTiming['light']) {
  return t.magnesium!.utcMs - t.sodium!.utcMs
}
function heightLead(t: CompositionTiming['light']) {
  const na = t.sodium?.heightKm,
    mg = t.magnesium?.heightKm
  return na != null && mg != null ? (na - mg).toFixed(3) : '—'
}

let checks = 0,
  maxErrorMs = 0
function evaluate({ label, solution }: typeof eight, k: number) {
  const { c, light: model } = controls(solution, k)
  checkTransfers(c)
  checks += checkSamples(c, model, k)
  const timing = compositionTiming(solution, c, model)
  const { integrated, release, light } = timing
  const stepMs = 0.125
  assert(solution.endMs - solution.onsetMs <= 16384 * stepMs)
  const fine = compositionTiming(solution, c, model, undefined, stepMs)
  for (const metal of ['sodium', 'magnesium', 'iron'] as const) {
    const error = Math.abs(fine.light[metal]!.utcMs - light[metal]!.utcMs)
    assert(Number.isFinite(error))
    maxErrorMs = Math.max(maxErrorMs, error)
  }
  if (k === 1) {
    close(integrated.sodium / integrated.magnesium, emissionProfiles.geminid.sodium)
    close(integrated.iron / integrated.magnesium, emissionProfiles.geminid.iron)
    assert(Math.abs(lead(release)) < 0.001 && Math.abs(lead(light)) < 0.001)
  }
  if (label === eight.label) {
    const [parent, children] = c.branches
    assert.equal(children!.multiplicity, 8)
    const before = c.sample(previousUtc(parent!.endMs))!
    const after = c.sample(children!.startMs)!
    assert(Math.abs(after.rateMgS.sodium / before.rateMgS.sodium - 2) < 0.0001)
    return {
      k,
      'Na gas t50 ms': (release.sodium!.utcMs - epoch).toFixed(3),
      'Mg gas t50 ms': (release.magnesium!.utcMs - epoch).toFixed(3),
      'gas Δh km': heightLead(release),
      'Na light t50 ms': (light.sodium!.utcMs - epoch).toFixed(3),
      'Mg light t50 ms': (light.magnesium!.utcMs - epoch).toFixed(3),
      'light Δh km': heightLead(light),
      'µg Na/piece': ((children!.initialMg.sodium * 1000) / children!.multiplicity).toFixed(3),
      'Na before mg/s': before.rateMgS.sodium.toFixed(4),
      'Na after mg/s': after.rateMgS.sodium.toFixed(4),
    }
  }
  return null
}
console.log('Chicago', entry.id, '· CI analogue · half times from entry · Δh = Na minus Mg')
const rows = []
for (const trial of histories) {
  for (const k of [0.5, 1, 4]) {
    const row = evaluate(trial, k)
    if (row) rows.push(row)
  }
}
console.table(rows)
console.log(
  'Solid and gas checks:',
  checks,
  '· largest 0.5 vs 0.125 ms line t50 difference:',
  maxErrorMs.toFixed(4),
  'ms',
)

function controls(solution: FlightSolution, sodium: number) {
  const c = compileComposition(solution, { ...ci, preferences: { ...ci.preferences, sodium } })
  const light = compileMaterialEmission(solution, c, settings)
  return { solution, c, light }
}
const samples = histories.map(({ label, solution }) => ({ label, ...controls(solution, 4) }))
console.log(
  'Na preference 4× · positive lead means earlier Na · ratios use integrated modeled lines',
)
console.table(
  samples.map(({ label, solution, c, light }) => {
    const t = compositionTiming(solution, c, light)
    return {
      label,
      tracks: c.branches.length,
      peakW: solution.light.peak!.opticalW.toFixed(2),
      energyJ: solution.light.opticalJ.toFixed(3),
      'Na gas lead ms': lead(t.release).toFixed(3),
      'Na light lead ms': lead(t.light).toFixed(3),
      'Na/Mg': (t.integrated.sodium / t.integrated.magnesium).toFixed(4),
      'Fe/Mg': (t.integrated.iron / t.integrated.magnesium).toFixed(4),
    }
  }),
)

console.log('Timed split · fixed CI yields · varying only the initial sodium inventory')
console.table(
  Object.entries(compositionProfiles).map(([name, recipe]) => {
    const c = compileComposition(eight.solution, recipe)
    const model = compileMaterialEmission(eight.solution, c, settings)
    const { integrated } = compositionTiming(eight.solution, c, model)
    close(
      integrated.sodium / integrated.magnesium,
      (emissionProfiles.geminid.sodium * recipe.fractions.sodium) / ci.fractions.sodium,
    )
    return {
      name,
      'entry µg Na': (c.initialMg.sodium * 1000).toFixed(3),
      'µg Na/piece': ((c.branches[1]!.initialMg.sodium * 1000) / 8).toFixed(3),
      'Na/Mg': (integrated.sodium / integrated.magnesium).toFixed(4),
    }
  }),
)

const dark = numericalSolution(
  solveTrace(entry, 'experiment', {
    massMg: entry.massMg,
    densityKgM3: 2000,
    speedKmS: entry.relativeKmS,
    heatMJkg: 6,
    efficiencyPercent: 0,
  }),
)
const noLight = controls(dark, 4)
const darkTimes = compositionTiming(dark, noLight.c, noLight.light)
assert(darkTimes.release.sodium && !darkTimes.light.sodium)
console.log('Zero efficiency · physical release without a line signal verified')

function measure(
  label: string,
  run: (sample: (typeof samples)[number], t: number) => void,
  halfWindow: number,
) {
  const durations: number[] = []
  for (let i = 0; i < 6; i++)
    for (const sample of samples)
      for (let offset = -halfWindow; offset <= halfWindow; offset++) {
        const t = sample.solution.peakMs + 5 * offset
        const start = performance.now()
        run(sample, t)
        if (i) durations.push(performance.now() - start)
      }
  durations.sort((a, b) => a - b)
  const p = (f: number) => durations[Math.ceil(f * durations.length) - 1]!.toFixed(4)
  return { label, queries: durations.length, medianMs: p(0.5), p95Ms: p(0.95) }
}
console.log('CPU sampling · one selected flight at a time · no WebGL or UI')
console.table([
  measure('Classic shutter', ({ solution }, t) => frame(solution, t), 15),
  measure('Material shutter', ({ solution, light }, t) => frame(solution, t, light), 15),
  measure(
    'Half times per edit',
    ({ solution, c, light }) => compositionTiming(solution, c, light),
    0,
  ),
])
