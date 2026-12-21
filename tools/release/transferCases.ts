import manifest from '../../docs/gold/pre-gold/manifest.json' with { type: 'json' }
import { engines, type Engine } from './deviceCandidate.ts'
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
  companion?: Record<string, string>
}

function transferCase(
  c: ReplayCase,
  producer: Engine,
  action: TransferStage,
  version: 1 | 2 | 3 = 1,
) {
  const winter = c.shower === 'GEM'
  const ref = manifest.guidedObservations.events.find((e) => e.shower.startsWith(c.shower + '.'))!
  const authored = version !== 1
  // Give files for the same sky different public titles as well as different
  // paths. Substituting another browser's download must fail the comparison.
  const title = producer === 'chromium' ? c.title : c.title + ' ' + producer
  return {
    ...c,
    authored,
    version,
    title,
    producer,
    action,
    test: action + ' ' + title,
    file: title.replaceAll(' ', '-') + '.emberwane.json',
    name: winter ? 'Geminids' : 'Perseids',
    landscapeId: winter ? 'open-prairie' : 'mountain-valley',
    view:
      version === 3
        ? { azimuth: 0, altitude: 16, fov: 72 }
        : { azimuth: winter ? 349 : 180, altitude: winter ? 45 : 60, fov: authored ? 72 : 71 },
    openingUtc: version === 3 ? '2026-12-14T08:01:24.000Z' : ref.watchStartUtc,
    peakUtc:
      version === 3
        ? '2026-12-14T08:01:28.297Z'
        : authored
          ? '2026-12-14T08:01:27.772Z'
          : ref.peakUtc[c.model],
    entry: ref.id,
  }
}

// Each of the six Chromium downloads goes to all three engines. Exercise
// both other writers too, sending their files to each of the other engines.
export function transferCases(engine: Engine, stage: TransferStage) {
  const plain = replayMatrix.flatMap((c) => {
    const producers: Engine[] = ['chromium']
    if (c.shower === 'GEM' && c.model === 'empirical') producers.push('firefox')
    if (c.shower === 'PER' && c.model === 'thermal') producers.push('webkit')
    return producers
      .filter((p) => (stage === 'export' ? p === engine : p === 'chromium' || p !== engine))
      .map((p) => transferCase(c, p, stage))
  })
  const authored = engines
    .filter((p) => stage === 'open' || p === engine)
    .flatMap((p) => [
      transferCase({ title: 'Winter pair', shower: 'GEM', model: 'empirical' }, p, stage, 2),
      transferCase({ title: 'Aurora pair', shower: 'GEM', model: 'empirical' }, p, stage, 3),
    ])
  return [...plain, ...authored]
}
