import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { checkEngines } from './browserEngine.ts'
import { runFixture } from './fixture.ts'
import { createRun, save } from './record.ts'
import {
  compareReplay,
  replayBrowser,
  replayTable,
  replayUnits,
  requiredUnits,
  type ReplayRow,
} from './replayResults.ts'

const run = createRun(resolve('release-evidence'), 'replay')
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
const result = run.finish()
console.log('Replay · ' + result.engineering + ' · ' + join(dir, 'summary.md'))
process.exitCode = result.code
