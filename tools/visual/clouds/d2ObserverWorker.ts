import { assessMeteor, recoveryStudy, type ObserverRequest } from './d2Observer'

// Retain just the active pair of integrated response histories. The owner
// terminates this worker on a physical edit, scene or treatment change.
let sample: ReturnType<typeof recoveryStudy> | undefined
self.onmessage = ({ data }: MessageEvent<ObserverRequest>) => {
  try {
    if (data.setup) {
      if (!data.setup.star) {
        self.postMessage(assessMeteor(data.setup))
        return
      }
      sample = recoveryStudy(data.setup)
    }
    if (!sample) throw Error('No study selected')
    self.postMessage(sample(data.utc))
  } catch {
    self.postMessage(null)
  }
}
