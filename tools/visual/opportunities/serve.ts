import { serveStudy } from '../serveStudy.ts'
import { observeStudy } from '../studyPlugin.ts'

// The shared study transport stops on the requested frame, even at high rates.
await serveStudy('opportunities', 5198, {
  name: 'emberwane-opportunities',
  enforce: 'pre',
  transform(source, id) {
    if (id.endsWith('/src/observer/useObserver.ts')) return observeStudy(source)
  },
})
