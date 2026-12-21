import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { JSONReport } from '@playwright/test/reporter'
import { inventory, sha256, type Inventory } from './artifact.ts'
import { checkEngines } from './browserEngine.ts'
import { engines, type Engine } from './deviceCandidate.ts'
import { sources } from './fixture.ts'
import { pass, save, type Run } from './record.ts'
import { readings } from './replayCases.ts'
import { browserResult } from './selection.ts'
import { serve } from './server.ts'
import {
  transferCases,
  transferStages,
  type TransferSample,
  type TransferStage,
} from './transferCases.ts'

export { sources }

type Samples = Map<string, TransferSample>

export function inspectTransfer(
  report: JSONReport,
  engine: Engine,
  stage: TransferStage,
  files: string,
  samples: Samples,
) {
  assert.equal(report.config.rootDir, resolve('e2e-transfer'), 'Unexpected transfer test directory')
  const outcome = browserResult(report, ['transfer.spec.ts'], stage + '-' + engine)
  if (outcome.status !== 'pass') return outcome
  const tests = report.suites.flatMap((suite) =>
    suite.specs.flatMap((spec) => spec.tests.map((test) => ({ title: spec.title, test }))),
  )
  const cases = transferCases(engine, stage)
  assert.deepEqual(
    tests.map((t) => t.title).sort(),
    cases.map((c) => c.test).sort(),
    'Expected each transfer case once in ' + engine,
  )
  for (const c of cases) {
    const { test } = tests.find((t) => t.title === c.test)!
    assert.equal(test.projectName, engine, 'Wrong transfer engine')
    const measurements = test.annotations.filter((a) => a.type === 'scenario-transfer')
    assert(
      measurements.length === 1 && measurements[0]?.description,
      'Missing transfer measurements for ' + c.test,
    )
    const sample: TransferSample = JSON.parse(measurements[0].description)
    const bytes = readFileSync(join(files, c.file))
    assert(
      bytes.length > 0 && bytes.length <= (c.authored ? 131072 : 65536),
      'Invalid size for ' + c.file,
    )
    assert.equal(sample.bytes, bytes.length)
    assert.equal(sample.sha256, sha256(bytes), 'Changed download for ' + c.file)
    assert.equal(sample.openingUtc, c.openingUtc)
    assert.deepEqual(sample.view, c.view, 'Changed opening camera for ' + c.title)
    assert.equal(sample.peakUtc, c.peakUtc)
    if (c.authored) {
      const file = JSON.parse(bytes.toString('utf8'))
      assert.equal(file.fileVersion, 2)
      assert.equal(file.title, c.title)
      const [primary, copy] = file.scenario.meteors
      assert.equal(file.scenario.meteors.length, 2)
      assert.equal(primary.source.id, c.entry)
      assert.equal(primary.experiment.massMg, 316)
      assert.notEqual(primary.id, copy.id)
      assert.match(primary.id, /^authored:[a-zA-Z0-9_-]{1,64}$/)
      assert.equal(sample.readings.Entry, primary.id)
      assert.equal(sample.readings['Flight model'], 'Experiment')
      assert.equal(sample.readings['Simulated outcome'], 'Seen')
    } else {
      assert.equal(sample.readings.Entry, c.entry)
      assert.equal(sample.readings['Flight model']?.toLowerCase(), c.model)
    }
    for (const key of [...readings, 'Landscape']) {
      assert(sample.readings[key]?.trim(), 'Missing ' + key + ' for ' + c.title)
      if (!['Entry', 'Flight model', 'Simulated outcome', 'Landscape'].includes(key))
        assert.match(sample.readings[key]!, /\d/, 'No measurement for ' + key)
    }
    assert.match(sample.readings['Simulated outcome']!, /^(Seen|Missed)$/)
    samples.set(engine + ' ' + c.test, sample)
  }
  return outcome
}

// A matching recipient alone cannot establish the provenance of the file.
// Compare against the original observation and the actual bytes downloaded.
export function exchange(dir: string, samples: Samples) {
  const rows = [
    '# Scenario transfer',
    '',
    'Each browser shared generated and authored skies. Only saved inputs crossed the file boundary. The Winter pair includes a named replacement and an independently scheduled, relocated addition. Each recipient started with an empty library, saved a variation and reopened the original. See [measurements](measurements.json) and [execution summary](summary.md).',
    '',
    '| File | Exporter | Bytes | Peak UTC | Received magnitude | Matching recipients |',
    '| --- | --- | ---: | --- | --- | --- |',
  ]
  let count = 0
  const exports = engines.flatMap((engine) => transferCases(engine, 'export'))
  for (const c of exports) {
    const source = samples.get(c.producer + ' ' + c.test)
    assert(source, 'Missing download for ' + c.title)
    assert.equal(
      source.sha256,
      sha256(readFileSync(join(dir, 'files', c.file))),
      'Changed file ' + c.file,
    )
    const recipients = engines.filter((engine) =>
      transferCases(engine, 'open').some((t) => t.file === c.file),
    )
    for (const engine of recipients) {
      assert.deepEqual(
        samples.get(engine + ' open ' + c.title),
        source,
        'Unmatched transfer to ' + engine + ' for ' + c.title,
      )
      count++
    }
    rows.push(
      '| [' +
        c.title +
        '](files/' +
        c.file +
        ') | ' +
        [
          c.producer,
          source.bytes,
          source.peakUtc,
          source.readings['Received magnitude'],
          recipients.join(', '),
        ].join(' | ') +
        ' |',
    )
  }
  save(dir, 'measurements.json', JSON.stringify(Object.fromEntries(samples), null, 2) + '\n')
  save(dir, 'transfer.md', rows.join('\n') + '\n')
  return pass(
    exports.length +
      ' exports · ' +
      count +
      ' matching imports with the same file bytes, opening, meteor and scientific readings',
  )
}

export async function verifyTransfer(run: Run, dist: string) {
  const samples: Samples = new Map()
  let downloads: Inventory | undefined
  const files = join(run.dir, 'files')
  mkdirSync(files)
  const server = await serve(dist, 0, '/', run.report.artifact!.digest)
  try {
    const address = server.address()
    assert(address && typeof address !== 'string', 'Expected an isolated local server')
    // Collect all writers first. A missing browser means incomplete coverage,
    // never a subsequent reader failure caused by a nonexistent file.
    const start = run.report.steps.length
    const complete = () => run.report.steps.slice(start).every((step) => step.status === 'pass')
    for (const stage of transferStages) {
      await checkEngines(run, {
        stage,
        config: 'playwright.transfer.config.ts',
        env: {
          EMBER_TRANSFER_PORT: String(address.port),
          EMBER_TRANSFER_FILES: files,
          EMBER_TRANSFER_STAGE: stage,
        },
        inspect: (report, engine) => inspectTransfer(report, engine, stage, files, samples),
      })
      if (!complete()) break
    }
    if (complete())
      await run.check('exchange', () => {
        downloads = inventory(files)
        assert.deepEqual(
          downloads.files.map((f) => f.path),
          engines.flatMap((e) => transferCases(e, 'export').map((c) => c.file)).sort(),
          'Unexpected download set',
        )
        return exchange(run.dir, samples)
      })
  } finally {
    server.close()
  }
  await run.check('source-integrity', () => {
    assert.equal(
      execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
      run.report.commit,
      'Revision changed during transfer',
    )
    assert.equal(
      sources('transfer'),
      run.report.environment.sourceSHA256,
      'Transfer inputs changed during the run',
    )
    return pass('Revision and transfer inputs unchanged')
  })
  return downloads
}
