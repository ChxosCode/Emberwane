import { initialObservation } from '../../src/observer/examples'
import { captureObservation } from '../../src/observer/scenarioCapture'

/** Capture a real guided sky without mounting a renderer or touching storage. */
export function guideScenario(id: 'watch' | 'watchPerseids' = 'watch') {
  // These are the pre-atmosphere file, playback and visual references.
  const guide = initialObservation(id)
  delete guide.atmosphere
  delete guide.lunarEclipses
  if (!guide.observation) throw Error('Expected a UTC guide')
  const capture = captureObservation({ ...guide, observation: guide.observation }, guide, {
    appearance: 'natural',
    milkyWay: true,
    planets: true,
    twinkling: null,
    grassMotion: null,
    optics: guide.optics,
    spectral: guide.spectral,
  })
  if (!capture.ok) throw Error(capture.message)
  return capture.scenario
}
