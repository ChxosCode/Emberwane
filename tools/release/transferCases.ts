import manifest from '../../docs/gold/pre-gold/manifest.json' with { type: 'json' }
import type { Engine } from './deviceCandidate.ts'
import { replayMatrix, type ReplayCase } from './replayCases.ts'

export const transferStages = ['export', 'open'] as const
export type TransferStage = (typeof transferStages)[number]
export type Transfer = ReturnType<typeof transferCase>
export interface TransferSample {
  sha256: string
  bytes: number
  openingUtc: string
  view: Transfer['view']
  peakUtc: string
  readings: Record<string, string>
}

function transferCase(c: ReplayCase, producer: Engine, action: TransferStage) {
  const winter = c.shower === 'GEM'
  const ref = manifest.guidedObservations.events.find((e) => e.shower.startsWith(c.shower + '.'))!
  // Give files for the same sky different public titles as well as different
  // paths. Substituting another browser's download must fail the comparison.
  const title = producer === 'chromium' ? c.title : c.title + ' ' + producer
  return {
    ...c,
    title,
    producer,
    action,
    test: action + ' ' + title,
    file: title.replaceAll(' ', '-') + '.emberwane.json',
    name: winter ? 'Geminids' : 'Perseids',
    landscapeId: winter ? 'open-prairie' : 'mountain-valley',
    view: { azimuth: winter ? 349 : 180, altitude: winter ? 45 : 60, fov: 71 },
    openingUtc: ref.watchStartUtc,
    peakUtc: ref.peakUtc[c.model],
    entry: ref.id,
  }
}

// Each of the six Chromium downloads goes to all three engines. Exercise
// both other writers too, sending their files to each of the other engines.
export function transferCases(engine: Engine, stage: TransferStage) {
  return replayMatrix.flatMap((c) => {
    const producers: Engine[] = ['chromium']
    if (c.shower === 'GEM' && c.model === 'empirical') producers.push('firefox')
    if (c.shower === 'PER' && c.model === 'thermal') producers.push('webkit')
    return producers
      .filter((p) => (stage === 'export' ? p === engine : p === 'chromium' || p !== engine))
      .map((p) => transferCase(c, p, stage))
  })
}
