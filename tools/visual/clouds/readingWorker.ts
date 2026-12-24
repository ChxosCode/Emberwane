import { compareCrossing, skyReading } from './measurements'
import type { Weather } from '../../../src/simulation/clouds/weather'
import type { Terrain } from '../../../src/landscapes/obstruction'
import type { Horizontal } from '../../../src/astronomy/frames'

export interface Request {
  field: Weather
  terrain: Terrain | null
  sample?: { utc: number; dir: Horizontal }
}
export type Result = ReturnType<typeof skyReading> | ReturnType<typeof compareCrossing>
// Evaluating the full crossing includes hundreds of thousands of cloud
// samples. No frames, rendering resources or edits depend on this job.
self.onmessage = ({ data }: MessageEvent<Request>) => {
  const { field, terrain, sample } = data
  const result: Result = sample
    ? skyReading(field, sample.utc, sample.dir, terrain)
    : compareCrossing(field, terrain)
  self.postMessage(result)
}
