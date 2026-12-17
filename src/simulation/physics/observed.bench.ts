// Time-resolved checks against Henych et al. See docs/observed-thermal.md.
import { analyzeLight, gmnPhotometry, opticalSample, type LightPoint } from '../photometry'
import { solveEntry, solveThermal, referenceMaterial, referenceBody } from './index'
import { observedGeminids } from './observed-data'
import { compareObserved, comparisonEntry, type ObservedGeminid } from './observed'

type Point = LightPoint & { distanceM: number; absoluteMag: number }

const models = ['3A', '3B matched Q', '3B'] as const
// Match the classical high-heating limit as a separate control. The two
// reference cases otherwise change both the equation and the removal cost.
const matched = {
  ...referenceMaterial,
  heatOfAblationJKg:
    referenceMaterial.heatTransfer /
    (2 * referenceBody.dragCoefficient * referenceBody.ablationS2M2),
}
function compare(event: ObservedGeminid, model: (typeof models)[number]) {
  const entry = comparisonEntry(event)
  const path: Point[] = []
  let initialJ = 0
  const solution =
    model !== '3A'
      ? solveThermal(entry, {
          material: model === '3B' ? referenceMaterial : matched,
          photometry: gmnPhotometry,
          onSample: (s) => path.push(s),
        })
      : solveEntry(entry, {
          onSample: (s) => {
            const { elapsedS, altitudeM, distanceM, massKg, speedMS, dissipationW, kineticJ } = s
            const { opticalW, absoluteMag } = opticalSample(
              gmnPhotometry,
              massKg,
              speedMS,
              dissipationW,
            )
            if (elapsedS === 0) initialJ = kineticJ
            const opticalJ = gmnPhotometry.efficiency * (initialJ - kineticJ)
            path.push({
              elapsedS,
              altitudeM,
              distanceM,
              opticalW,
              absoluteMag,
              opticalJ,
            })
          },
        })
  if (solution.termination === 'step-limit' || solution.termination === 'time-limit')
    throw new Error('Incomplete solution for ' + event.code)
  const light = 'light' in solution ? solution.light : analyzeLight(path, gmnPhotometry, 6.5)
  const c = compareObserved(event, path)
  if (c.observedPeakM === null || light.fwhmS === null || c.magRms === null || c.lagRmsM === null)
    throw new Error('Incomplete comparison for ' + event.code)
  return {
    model,
    code: event.code,
    sample: event.code.startsWith('22c12') ? 'held out' : 'development',
    observedMag: c.observedPeakMag,
    predictedMag: c.modeledPeakMag,
    deltaMag: c.modeledPeakMag - c.observedPeakMag,
    deltaKm: (c.modeledPeakM - c.observedPeakM) / 1000,
    delayMs: c.peakDelayS * 1000,
    widthRatio: light.fwhmS / event.fwhmS,
    magRms: c.magRms,
    lagRmsM: c.lagRmsM,
    lightFrames: c.lightMatches,
    trackFrames: c.trackMatches,
  }
}

function median(xs: number[]) {
  xs.sort((a, b) => a - b)
  const i = Math.floor(xs.length / 2)
  return xs.length % 2 ? xs[i]! : (xs[i - 1]! + xs[i]!) / 2
}
const rows = observedGeminids.flatMap((event) => models.map((model) => compare(event, model)))
console.log('Henych et al. • Video Geminids • 3B residuals (model minus observed)')
console.table(
  rows
    .filter((r) => r.model === '3B')
    .map((r) => ({
      code: r.code,
      sample: r.sample,
      observedMag: r.observedMag,
      modeledMag: r.predictedMag.toFixed(2),
      deltaKm: r.deltaKm.toFixed(2),
      delayMs: r.delayMs.toFixed(1),
      widthRatio: r.widthRatio.toFixed(2),
      magRms: r.magRms.toFixed(2),
      lagRmsM: r.lagRmsM.toFixed(1),
    })),
)
const groups = []
for (const sample of ['development', 'held out']) {
  for (const model of models) {
    const cases = rows.filter((r) => r.sample === sample && r.model === model)
    groups.push({
      sample,
      model,
      events: cases.length,
      deltaMag: median(cases.map((c) => c.deltaMag)).toFixed(2),
      deltaKm: median(cases.map((c) => c.deltaKm)).toFixed(2),
      delayMs: median(cases.map((c) => c.delayMs)).toFixed(1),
      widthRatio: median(cases.map((c) => c.widthRatio)).toFixed(2),
      magRms: median(cases.map((c) => c.magRms)).toFixed(2),
      lagRmsM: median(cases.map((c) => c.lagRmsM)).toFixed(1),
      lightFrames: cases.reduce((n, c) => n + c.lightFrames, 0),
      trackFrames: cases.reduce((n, c) => n + c.trackFrames, 0),
    })
  }
}
console.log('Per-event medians • matched frame counts summed, track anchors excluded')
console.table(groups)
