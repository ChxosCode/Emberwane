import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { checkEngines } from './browserEngine.ts'
import { runFixture } from './fixture.ts'
import { createRun, save, type Run } from './record.ts'
import {
  compareReplay,
  replayBrowser,
  replayTable,
  replayUnits,
  requiredUnits,
  type ReplayRow,
} from './replayResults.ts'
import { storageResult } from './storageCases.ts'

export async function verifyStorage(run: Run) {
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
}

export async function verifyReplay(run: Run) {
  const { dir } = run
  const rows: ReplayRow[] = []
  await runFixture(run, {
    entry: 'scenario',
    async before() {
      const units = join(dir, 'science.json')
      await run.command(
        'science',
        [resolve('node_modules/.bin/vitest'), 'run', ...Object.keys(requiredUnits)],
        {
          env: { EMBER_UNIT_REPORT: units },
          inspect(_, exit) {
            if (!existsSync(units)) return { status: 'incomplete', detail: 'Missing Vitest report' }
            const result = replayUnits(JSON.parse(readFileSync(units, 'utf8')))
            if (exit !== 0 && result.status === 'pass') throw Error('Unsuccessful Vitest process')
            return result
          },
        },
      )
    },
    async tests(port) {
      await checkEngines(run, {
        config: 'playwright.replay.config.ts',
        env: { EMBER_REPLAY_PORT: port },
        inspect: (value, name) => replayBrowser(value, name, dir, rows),
      })
      await run.check('parity', () => compareReplay(rows))
    },
  })
  save(dir, 'measurements.json', JSON.stringify(rows, null, 2) + '\n')
  save(dir, 'replay.md', replayTable(rows))
}

export const fixtures = { storage: verifyStorage, replay: verifyReplay }

export async function standalone(mode: keyof typeof fixtures) {
  if (process.argv.length !== 2) throw Error('Run npm run check:' + mode + ' without filters')
  const run = createRun(resolve('release-evidence'), mode)
  await fixtures[mode](run)
  const result = run.finish()
  console.log(mode + ' · ' + result.engineering + ' · ' + join(run.dir, 'summary.md'))
  process.exitCode = result.code
}
