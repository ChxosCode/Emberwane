import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Server } from 'node:http'
import { checkDistribution, inventory, unchanged, type Inventory } from './artifact.ts'
import { checkEngines } from './browserEngine.ts'
import { sources } from './fixture.ts'
import { fixtures } from './fixtureSuites.ts'
import { inspectJourneys, verifyJourneys, type Journey } from './persistenceResults.ts'
import { createRun, pass, save, type Run } from './record.ts'
import { serve } from './server.ts'

// Keep the fixture reports independent. These two suites use instrumented
// development entries, unlike the transfer, restart and update journeys.
async function support(run: Run, mode: keyof typeof fixtures) {
  const child = createRun(run.dir, mode)
  const ok = await run.check(mode, async () => {
    await fixtures[mode](child)
    const result = child.finish()
    const detail = '[' + mode + ' evidence](' + child.report.id + '/summary.md)'
    if (result.engineering !== 'pass') return { status: result.engineering, detail }
    assert.equal(child.report.commit, run.report.commit)
    assert.equal(child.report.lockSHA256, run.report.lockSHA256)
    return pass(detail)
  })
  return ok ? child.report.id : undefined
}

function entry(build: Inventory) {
  const scripts = build.files.filter((f) => /^assets\/index-[\w-]+\.js$/.test(f.path))
  assert.equal(scripts.length, 1, 'Expected one entry script')
  return scripts[0]!.sha256
}

function port(server: Server) {
  const address = server.address()
  assert(address && typeof address !== 'string', 'Missing local browser server')
  return String(address.port)
}

export async function verifyPersistence(
  run: Run,
  dist: string,
  priorBuild: () => Promise<string | undefined>,
  inputs: Inventory,
) {
  const { dir, report } = run
  const storage = await support(run, 'storage')
  if (!storage) return
  const replay = await support(run, 'replay')
  if (!replay) return
  const built = await priorBuild()
  if (!built) return
  const prior = join(dir, 'historical')
  const candidate = inventory(dist)
  const baseline = inventory(built)
  if (
    !(await run.check('historical', () => {
      run.verify()
      // Each build ships the guide and asset versions from its own checkout.
      checkDistribution(built, baseline, '/', dirname(built))
      assert.notEqual(
        entry(baseline),
        entry(candidate),
        'The historical and candidate scripts are identical',
      )
      cpSync(built, prior, { recursive: true, errorOnExist: true, force: false })
      unchanged(prior, baseline)
      save(dir, 'historical.json', JSON.stringify(baseline, null, 2) + '\n')
      return pass('9B.4 · ' + report.prior + ' · SHA-256 ' + baseline.digest)
    }))
  )
    return

  const exchange = join(dir, 'exchange')
  mkdirSync(exchange)
  if (
    !(await run.check('downloads', () => {
      unchanged(join(dir, 'files'), inputs)
      return pass('Reusing the original downloads · SHA-256 ' + inputs.digest)
    }))
  )
    return
  const rows: Journey[] = []
  const start = report.steps.length
  const primary = await serve(dist, 0, '/', candidate.digest)
  try {
    const secondary = await serve(dist, 0, '/', candidate.digest)
    try {
      await checkEngines(run, {
        stage: 'journey',
        config: 'playwright.persistence.config.ts',
        env: {
          EMBER_PERSISTENCE_PORT: port(primary),
          EMBER_SECOND_ORIGIN: 'http://127.0.0.1:' + port(secondary) + '/',
          EMBER_TRANSFER_FILES: join(dir, 'files'),
          EMBER_EXCHANGE_DIR: exchange,
          EMBER_PRIOR_DIST: prior,
          EMBER_PRIOR_DIGEST: baseline.digest,
          EMBER_PRIOR_ENTRY: entry(baseline),
          EMBER_DIST: dist,
          EMBER_CANDIDATE_DIGEST: candidate.digest,
          EMBER_CANDIDATE_ENTRY: entry(candidate),
        },
        inspect: (result, engine) => inspectJourneys(result, engine, rows),
      })
    } finally {
      secondary.close()
    }
  } finally {
    primary.close()
  }

  if (report.steps.slice(start).every((step) => step.status === 'pass')) {
    await run.check('journeys', () => {
      const results = verifyJourneys(rows, dir, entry(baseline), entry(candidate))
      const detail =
        results.journeys +
        ' packaged journeys · ' +
        results.restarts +
        ' process restarts · ' +
        results.rejected +
        ' rejected inputs'
      save(dir, 'journeys.json', JSON.stringify(rows, null, 2) + '\n')
      save(
        dir,
        'persistence.md',
        [
          '# Persistence and transfer',
          '',
          'See the [overall verdict](summary.md) for all required checks. [Candidate](artifact/files.json) · [9B.4](historical.json) at ' +
            report.prior +
            '.',
          '',
          detail + ' in addition to the Chromium durability suite.',
          '',
          '| Engine | Journey | Restarts |',
          '| --- | --- | ---: |',
          ...rows.map(
            ({ engine, title, restarts }) => '| ' + [engine, title, restarts].join(' | ') + ' |',
          ),
          '',
          'Each recipient saved independent Perseid and aurora copies, then recovered its own 710 mg trials. In the aurora copy, both 1 kg meteors kept the same entry time and the private version 4 checkpoint reopened the southern companion. All three engines exported matching public variations. The historical build created a separate Flight with a 316 mg applied trial and an invalid draft. Its original download opened at a fresh origin.',
          '',
          '[Journey measurements](journeys.json) · [Portable downloads](transfer.md) · [Workspace durability](durability.md)',
          '',
          'Supporting fixtures use a separate development server. [Storage and legacy checkpoints](' +
            storage +
            '/summary.md) · [Replay and scientific references](' +
            replay +
            '/summary.md)',
          '',
          'These are normal exits after committed writes in isolated Playwright profiles. The check excludes storage eviction, forced termination, physical devices and hosted deployment.',
          '',
        ].join('\n'),
      )
      return pass(detail, results)
    })
  }
  await run.check('persistence-integrity', () => {
    unchanged(prior, baseline)
    assert.deepEqual(JSON.parse(readFileSync(join(dir, 'historical.json'), 'utf8')), baseline)
    unchanged(join(dir, 'files'), inputs)
    assert.equal(
      execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
      report.commit,
    )
    assert.equal(
      sources('persistence'),
      report.environment.persistenceSHA256,
      'Persistence inputs changed',
    )
    return pass(
      `Historical distribution, ${inputs.files.length} downloads, revision and persistence inputs unchanged`,
    )
  })
}
