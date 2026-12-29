// Small crops from Emberwane's own observation and scientific views. These
// illustrate a subject, never a rendering of an individual private checkpoint.
import winter from '../assets/highlights/example-winter.jpg?no-inline'
import moon from '../assets/highlights/example-moon.jpg?no-inline'
import milky from '../assets/highlights/example-milky.jpg?no-inline'
import perseids from '../assets/highlights/example-perseids.jpg?no-inline'
import train from '../assets/highlights/example-train.jpg?no-inline'
import fireball from '../assets/highlights/example-fireball.jpg?no-inline'
import geminids from '../assets/highlights/shower.jpg?no-inline'
import aurora from '../assets/highlights/aurora.jpg?no-inline'
import type { ExampleId } from '../observer/examples'
import type { LibrarySummary } from '../persistence'

export const exampleArtwork: Record<ExampleId, string | undefined> = {
  winter,
  watch: geminids,
  watchPerseids: perseids,
  moonlit: moon,
  sky: geminids,
  galaxy: milky,
  cometNeowise: undefined,
  cometHaleBopp: undefined,
  cometMcnaught: undefined,
  demo: perseids,
  inspect: geminids,
  inspectPerseid: perseids,
  fireball,
  train,
  landscapes: winter,
  split: fireball,
  erosion: train,
}

export function savedArtwork(item: LibrarySummary) {
  if (item.auroraMode && item.auroraMode !== 'off')
    return item.landscapeId === 'mountain-valley' ? winter : aurora
  return item.showerId === 'PER' ? perseids : geminids
}
