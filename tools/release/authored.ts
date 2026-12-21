import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { checkDistribution, inventory, unchanged, type Inventory } from './artifact.ts'
import { checkEngines } from './browserEngine.ts'
import { sources } from './fixture.ts'
import { pass, save, type Run } from './record.ts'
import { serve } from './server.ts'
import {
  inspectAuthored,
  scienceResults,
  units,
  writeResults,
  type AuthoredEvidence,
} from './authoredResults.ts'
export { sources }

function entry(build: Inventory) {
  const scripts = build.files.filter((f) => /^assets\/index-[\w-]+\.js$/.test(f.path))
  assert.equal(scripts.length, 1)
  return scripts[0]!.sha256
}

export async function verifyAuthored(
  run: Run,
  dist: string,
  priorBuild: () => Promise<string | undefined>,
) {
  const { dir, report } = run
  const refs = join(dir, 'references')
  mkdirSync(refs)
  const results = join(dir, 'authored-science.json')
  const ready = await run.command(
    'authored-science',
    [resolve('node_modules/.bin/vitest'), 'run', ...units],
    {
      env: {
        EMBER_UNIT_REPORT: results,
        EMBER_AUTHORED_DIR: refs,
        EMBER_LIGHTING_DIR: refs,
        VITEST_MAX_WORKERS: '4',
      },
      inspect(_, code) {
        if (!existsSync(results))
          return { status: 'incomplete', detail: 'Missing authored science report' }
        const result = scienceResults(JSON.parse(readFileSync(results, 'utf8')), refs)
        if (code) throw Error('Unsuccessful science tests')
        return result
      },
    },
  )
  if (!ready) return
  const referenceFiles = inventory(refs)
  save(dir, 'reference-files.json', JSON.stringify(referenceFiles, null, 2) + '\n')
  const built = await priorBuild()
  if (!built) return
  const prior = join(dir, 'historical')
  const baseline = inventory(built)
  const candidate = inventory(dist)
  if (
    !(await run.check('historical', () => {
      run.verify()
      checkDistribution(built, baseline, '/', dirname(built))
      assert.notEqual(entry(baseline), entry(candidate))
      cpSync(built, prior, { recursive: true, errorOnExist: true, force: false })
      unchanged(prior, baseline)
      save(dir, 'historical.json', JSON.stringify(baseline, null, 2) + '\n')
      return pass('9C.4 · ' + report.prior + ' · SHA-256 ' + baseline.digest)
    }))
  )
    return
  const rows: AuthoredEvidence = { views: [], lighting: [], journeys: {} }
  const server = await serve(dist, 0, '/', candidate.digest)
  try {
    const address = server.address()
    assert(address && typeof address !== 'string')
    const from = report.steps.length
    await checkEngines(run, {
      config: 'playwright.authored.config.ts',
      stage: 'authored',
      env: {
        EMBER_AUTHORED_PORT: String(address.port),
        EMBER_AUTHORED_DIR: refs,
        EMBER_DIST: dist,
        EMBER_CANDIDATE_ENTRY: entry(candidate),
        EMBER_CANDIDATE_DIGEST: candidate.digest,
        EMBER_PRIOR_DIST: prior,
        EMBER_PRIOR_ENTRY: entry(baseline),
        EMBER_PRIOR_DIGEST: baseline.digest,
      },
      inspect: (result, engine) => inspectAuthored(result, engine, dir, rows),
    })
    if (report.steps.slice(from).every((s) => s.status === 'pass'))
      await run.check('authored-parity', () => writeResults(dir, rows))
  } finally {
    server.close()
  }
  await run.check('source-integrity', () => {
    unchanged(prior, baseline)
    const checked = inventory(refs)
    // Only the historical recipient journey can add a download.
    assert.deepEqual(
      checked.files.filter((f) => f.path !== 'variation.emberwane.json'),
      referenceFiles.files,
    )
    assert.equal(
      execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
      report.commit,
    )
    assert.equal(
      sources('authored'),
      report.environment.sourceSHA256,
      'Authored inputs changed during qualification',
    )
    return pass('Verified reference inputs, historical distribution, revision and test sources')
  })
}
