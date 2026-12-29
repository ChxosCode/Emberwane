export {
  extinctionBands,
  renderTime,
  outsideField,
} from '../../../src/renderer/comets/renderPolicy'

export const cometPerformance = {
  submissions: 0,
  diffuse: 0,
  uploads: 0,
  builds: 0,
  misses: 0,
  lastUtcMs: 0,
}
if (typeof window !== 'undefined') Object.assign(window, { cometPerformance })
