import manifest from '../../docs/gold/pre-gold/manifest.json' with { type: 'json' }
import type { Engine } from './deviceCandidate.ts'
import { casesFor, replayMatrix, type ReplayCase } from './replayCases.ts'

export type Transfer = ReturnType<typeof transferCase>
export interface TransferSample {
  sha256: string
  bytes: number
  openingUtc: string
  view: Transfer['view']
  peakUtc: string
  readings: Record<string, string>
}

function transferCase(c: ReplayCase, action: 'export' | 'open') {
  const winter = c.shower === 'GEM'
  const ref = manifest.guidedObservations.events.find((e) => e.shower.startsWith(c.shower + '.'))!
  return {
    ...c,
    action,
    test: action + ' ' + c.title,
    file: c.shower + '-' + c.model + '.emberwane.json',
    name: winter ? 'Geminids' : 'Perseids',
    landscapeId: winter ? 'open-prairie' : 'mountain-valley',
    view: { azimuth: winter ? 349 : 180, altitude: winter ? 45 : 60, fov: 71 },
    openingUtc: ref.watchStartUtc,
    peakUtc: ref.peakUtc[c.model],
    entry: ref.id,
  }
}

// Each Playwright case has a new context. Only real downloaded files cross
// between the six producers and the receiving Chromium, Firefox and WebKit pages.
export function transferCases(engine: Engine) {
  return [
    ...(engine === 'chromium' ? replayMatrix.map((c) => transferCase(c, 'export')) : []),
    ...casesFor(engine).map((c) => transferCase(c, 'open')),
  ]
}
