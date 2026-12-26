import { compareCrossing, directCrossing, skyReading } from './measurements'
import type { Weather } from '../../../src/simulation/clouds/weather'
import type { Terrain } from '../../../src/landscapes/obstruction'
import type { Horizontal } from '../../../src/astronomy/frames'

export interface Request {
  extinction?: number
  fields: Weather[]
  terrain: Terrain | null
  sample?: { utc: number; dir: Horizontal }
}
export type Result = ReturnType<typeof skyReading> | ReturnType<typeof compareCrossing>
// Evaluate a single snapshot. A failed field must not suppress a valid result
// from the other side. The caller can repeat the same request after an error.
self.onmessage = ({ data }: MessageEvent<Request>) => {
  const { fields, terrain, sample } = data
  const results = fields.map((field): Result | null => {
    try {
      return sample
        ? skyReading(field, sample.utc, sample.dir, terrain)
        : data.extinction !== undefined
          ? directCrossing(field, data.extinction, terrain)
          : compareCrossing(field, terrain)
    } catch {
      return null
    }
  })
  self.postMessage(results)
}
