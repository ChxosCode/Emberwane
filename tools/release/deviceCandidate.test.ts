import { readFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import type { JSONReport } from '@playwright/test/reporter'
import { inventory } from './artifact.ts'
import { deviceCandidate, engineResult, journeys, mounts } from './deviceCandidate.ts'
import { createRun, pass } from './record.ts'
import { serve } from './server.ts'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
function pair() {
  const temp = mkdtempSync(join(tmpdir(), 'emberwane-pair-'))
  dirs.push(temp)
  const args = Object.entries(mounts).map(([mode, base]) => {
    const dir = join(temp, mode)
    const root = join(dir, 'artifact', 'dist')
    mkdirSync(root, { recursive: true })
    writeFileSync(
      join(root, 'index.html'),
      '<link href="' +
        base +
        'emberwane.png"><link href="' +
        base +
        'assets/index-a.css"><script src="' +
        base +
        'assets/index-b.js"></script>',
    )
    const files = inventory(root)
    writeFileSync(join(dir, 'artifact', 'files.json'), JSON.stringify(files))
    const report = {
      schema: 1,
      mode,
      id: mode,
      environment: { base, workingTree: 'clean' },
      commit: '1'.repeat(40),
      tree: '2'.repeat(40),
      lockSHA256: '3'.repeat(64),
      finishedUtc: new Date().toISOString(),
      engineering: 'pass',
      code: 0,
      artifact: { digest: files.digest, count: files.files.length, bytes: files.bytes },
      steps: ['distribution', mode === 'pages' ? 'pages' : 'production', 'final-integrity'].map(
        (id) => ({ id, status: 'pass' }),
      ),
    }
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify(report))
    return dir
  })
  return args
}

it('requires the explicit completed root and Pages pair in order', () => {
  const args = pair()
  expect(deviceCandidate(args).pages.base).toBe('/Emberwane/')
  expect(() => deviceCandidate([])).toThrow('Use npm run')
  expect(() => deviceCandidate([...args, '--grep'])).toThrow()
  expect(() => deviceCandidate(args.reverse())).toThrow(/completed release/)
})
it('rejects different revisions even when the files and base of each build are consistent', () => {
  const args = pair()
  changePagesReport(args, { commit: '4'.repeat(40) })
  expect(() => deviceCandidate(args)).toThrow(/same revision/)
})
function changePagesReport(args: string[], change: object) {
  const file = join(args[1]!, 'manifest.json')
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), ...change }))
}
it.each([
  { finishedUtc: null },
  { code: 3 },
  { engineering: 'fail' },
  { environment: { base: '/', workingTree: 'clean' } },
  { steps: [] },
  { artifact: {} },
])('rejects an unverified or incorrectly mounted report %j', (change) => {
  const args = pair()
  changePagesReport(args, change)
  expect(() => deviceCandidate(args)).toThrow()
})
it('rejects a change to a previously verified file', () => {
  const args = pair()
  writeFileSync(join(args[0]!, 'artifact/dist/index.html'), 'changed')
  expect(() => deviceCandidate(args)).toThrow(/changed/)
})
it('refuses a changed distribution before binding the local server', async () => {
  const { release } = deviceCandidate(pair())
  writeFileSync(join(release.root, 'index.html'), 'replaced')
  await expect(serve(release.root, 0, release.base, release.inventory.digest)).rejects.toThrow(
    /inventory/,
  )
})
it('leaves a partial browser matrix incomplete', async () => {
  const run = createRun(pair()[0]!, 'browsers')
  await run.check('chromium', () => pass('ok'))
  expect(run.finish().code).toBe(3)
  expect(run.report.steps.at(-1)?.detail).toContain('webkit')
})
function matrix() {
  const specs = journeys.map((title) => ({
    file: 'journeys.spec.ts',
    title,
    tests: Object.keys(mounts).map((name) => ({
      projectName: 'webkit-' + name,
      expectedStatus: 'passed',
      status: 'expected',
      annotations: [{ type: 'resize-events', description: '0' }],
      results: [
        {
          status: 'passed',
          attachments: [{ name: 'workspace', contentType: 'image/png', body: 'test' }],
        },
      ],
    })),
  }))
  const report = {
    config: { forbidOnly: true, argv: [] },
    suites: [{ specs }],
    errors: [],
    stats: { expected: journeys.length * 2, skipped: 0 },
  } as unknown as JSONReport
  return { specs, report }
}
it('requires all distinct journeys on each mount in the selected engine', () => {
  const { report, specs } = matrix()
  expect(engineResult(report, 'webkit').status).toBe('pass')
  expect(() => engineResult(report, 'firefox')).toThrow(/each mount/)
  specs[0]!.tests[0]!.projectName = 'webkit-pages'
  expect(() => engineResult(report, 'webkit')).toThrow(/each mount/)
  specs[0]!.tests.pop()
  report.stats.expected--
  expect(() => engineResult(report, 'webkit')).toThrow(/each mount/)
})
it('does not count a run without screenshot evidence', () => {
  const { report, specs } = matrix()
  specs[0]!.tests[0]!.results[0]!.attachments = []
  expect(() => engineResult(report, 'webkit')).toThrow(/screenshot/)
})
