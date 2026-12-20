import { join, resolve } from 'node:path'
import { checkEngines } from './browserEngine.ts'
import { runFixture } from './fixture.ts'
import { createRun } from './record.ts'
import { storageResult } from './storageCases.ts'

const run = createRun(resolve('release-evidence'), 'storage')
await runFixture(run, {
  entry: 'storage',
  tests: (port) =>
    checkEngines(run, {
      config: 'playwright.storage.config.ts',
      env: { EMBER_STORAGE_PORT: port },
      graphics: false,
      inspect: storageResult,
    }),
})
const result = run.finish()
console.log('Storage · ' + result.engineering + ' · ' + join(run.dir, 'summary.md'))
process.exitCode = result.code
