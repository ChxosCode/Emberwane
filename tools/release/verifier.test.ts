import { mkdtempSync, rmSync, symlinkSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, expect, it } from 'vitest'
import type { JSONReport } from '@playwright/test/reporter'
import { checkDistribution, inventory, unchanged, entryLinks } from './artifact.ts'
import { conclusion, createRun, pass } from './record.ts'
import { browserResult, unitResult } from './selection.ts'

const dirs: string[] = []
function temporary() {
  const folder = mkdtempSync(join(tmpdir(), 'emberwane-guard-'))
  dirs.push(folder)
  return folder
}
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

it('records stable path-sensitive byte digests, and rejects a substituted file or manifest', () => {
  const dir = temporary()
  const file = join(dir, 'index.html')
  writeFileSync(file, 'first')
  const original = inventory(dir)
  expect(inventory(dir)).toEqual(original)
  expect(() => unchanged(dir, { ...original, digest: 'not a real hash' })).toThrow()
  expect(() => checkDistribution(dir, original)).toThrow()
  writeFileSync(file, 'other')
  expect(() => unchanged(dir, original)).toThrow()
  writeFileSync(file, '')
  expect(() => inventory(dir)).toThrow(/Empty/)
})

it('rejects unreviewed content, links and incomplete distributions', () => {
  const dir = temporary()
  mkdirSync(join(dir, 'assets'))
  const path = join(dir, 'assets', 'unrelated-12345678.csv')
  writeFileSync(path, 'study')
  expect(() => checkDistribution(dir, inventory(dir))).toThrow(/Unreviewed/)
  symlinkSync(path, join(dir, 'linked'))
  expect(() => inventory(dir)).toThrow(/symlink/)
})

it.each(['aurora', 'shower', 'moon-venus', 'galactic-dawn', 'eclipse-copper'])(
  'checks the original bytes of the %s photograph for the applicable build',
  (name) => {
    const dir = temporary()
    mkdirSync(join(dir, 'assets'))
    const path = join(dir, 'assets', name + '-12345678.jpg')
    writeFileSync(path, 'substitute')
    const current = inventory(dir)
    expect(() => checkDistribution(dir, current)).toThrow(/Incorrect distributed bytes/)
    expect(() => checkDistribution(dir, current, '/', temporary())).toThrow(/Unreviewed/)
  },
)

it.each([
  'productionLayer.js',
  'flashes.js',
  'CloudEditor.js',
  'CloudEditor.css',
  'trash.js',
  'flightReadings.js',
  'renderSavedPhoto.js',
  'scenarioPreview.js',
  'LiveLayerHeader.js',
  'LiveLayerHeader.css',
  'MeteorReplay.js',
  'MeteorReplay.css',
  'discovery.worker.js',
  'LunarGuide.js',
  'LunarGuide.css',
  'LunarVisitDock.js',
  'LunarVisitDock.css',
  'EclipsePhotos.js',
  'EclipsePhotos.css',
  'daylight.js',
  'pencil.js',
])('requires the reviewed %s only in the applicable build generation', (name) => {
  const dir = temporary()
  mkdirSync(join(dir, 'assets'))
  writeFileSync(join(dir, 'index.html'), '<!doctype html>')
  const check = (source?: string) => checkDistribution(dir, inventory(dir), '/Emberwane/', source)
  expect(() => check()).toThrow(name)
  const asset = join(dir, 'assets', name.replace(/(\.[^.]+)$/, '-12345678$1'))
  writeFileSync(asset, name.endsWith('.css') ? 'a{color:red}' : 'export {}')
  // Other files are intentionally absent. This chunk must pass the inventory
  // and content checks before we report the remaining missing files.
  expect(() => check()).toThrow(/^Missing required assets:/)
  expect(() => check(temporary())).toThrow(/Unreviewed/)
})

it('expects registry styles only in the earlier standalone stylesheet', () => {
  const dir = temporary()
  mkdirSync(join(dir, 'assets'))
  writeFileSync(join(dir, 'index.html'), '<!doctype html>')
  writeFileSync(join(dir, 'assets', 'registry-12345678.css'), 'a{color:red}')
  const files = inventory(dir)
  expect(() => checkDistribution(dir, files)).toThrow(/Unreviewed/)
  expect(() => checkDistribution(dir, files, '/', temporary())).toThrow(/^Missing required assets:/)
})

it.each(['js', 'css'])(
  'requires a reviewed study transport %s for the candidate generation',
  (ext) => {
    const dir = temporary()
    mkdirSync(join(dir, 'assets'))
    const old = temporary()
    const check = (source?: string) => checkDistribution(dir, inventory(dir), '/', source)
    const file = (name: string) => join(dir, 'assets', name + '-12345678.' + ext)
    writeFileSync(join(dir, 'index.html'), '<!doctype html>')
    expect(() => check()).toThrow('StudyTransport.' + ext)
    expect(() => check(old)).toThrow('TimelineAge.' + ext)
    writeFileSync(file('StudyTransport'), ext === 'css' ? 'p{color:red}' : 'export {}')
    expect(() => check()).toThrow(/^Missing required assets:/)
    expect(() => check(old)).toThrow(/Unreviewed/)
  },
)

it('requires the standalone Focus icon between Meteor Replay and Unified Guide', () => {
  const previous = temporary()
  mkdirSync(join(previous, 'src/components'), { recursive: true })
  writeFileSync(join(previous, 'src/components/MeteorReplay.vue'), '<template />')
  const dir = temporary()
  mkdirSync(join(dir, 'assets'))
  const check = (source?: string) => checkDistribution(dir, inventory(dir), '/', source)
  writeFileSync(join(dir, 'index.html'), '<!doctype html>')
  expect(() => check(previous)).toThrow('focus.js')
  expect(() => check()).toThrow('discovery.worker.js')
  writeFileSync(join(dir, 'assets/focus-12345678.js'), 'export {}')
  expect(() => check(previous)).toThrow(/^Missing required assets:/)
  expect(() => check()).toThrow(/Unreviewed/)
  expect(() => check(temporary())).toThrow(/Unreviewed/)
})

it('requires the standalone dice icon only before the shared live layer header', () => {
  const previous = temporary()
  mkdirSync(join(previous, 'src/components'), { recursive: true })
  writeFileSync(join(previous, 'src/components/CloudEditor.vue'), '<template />')
  writeFileSync(join(previous, 'src/components/StudyTransport.vue'), '<template />')
  const dir = temporary()
  mkdirSync(join(dir, 'assets'))
  writeFileSync(join(dir, 'index.html'), '<!doctype html>')
  const check = (source?: string) => checkDistribution(dir, inventory(dir), '/', source)
  expect(() => check(previous)).toThrow('dices.js')
  writeFileSync(join(dir, 'assets/dices-12345678.js'), 'export {}')
  expect(() => check(previous)).toThrow(/^Missing required assets:/)
  expect(() => check()).toThrow(/Unreviewed/)
  writeFileSync(join(dir, 'assets/LiveLayerHeader-12345678.js'), 'export {}')
  expect(() => check(previous)).toThrow(/Unreviewed/)
})

it('requires the standalone copy icon only before saved observations', () => {
  const previous = temporary()
  mkdirSync(join(previous, 'src/components'), { recursive: true })
  writeFileSync(join(previous, 'src/components/CloudEditor.vue'), '<template />')
  const dir = temporary()
  mkdirSync(join(dir, 'assets'))
  writeFileSync(join(dir, 'index.html'), '<!doctype html>')
  const check = (source?: string) => checkDistribution(dir, inventory(dir), '/', source)
  expect(() => check(previous)).toThrow('copy.js')
  writeFileSync(join(dir, 'assets/copy-12345678.js'), 'export {}')
  expect(() => check(previous)).toThrow(/^Missing required assets:/)
  expect(() => check()).toThrow(/Unreviewed/)
})

it('requires the separate arrow only for the earlier cloud editor', () => {
  const previous = temporary()
  mkdirSync(join(previous, 'src/components'), { recursive: true })
  writeFileSync(join(previous, 'src/components/CloudEditor.vue'), '<template />')
  const dir = temporary()
  mkdirSync(join(dir, 'assets'))
  const check = (source?: string) => checkDistribution(dir, inventory(dir), '/', source)
  writeFileSync(join(dir, 'index.html'), '<!doctype html>')
  expect(() => check(previous)).toThrow('arrow-up.js')
  writeFileSync(join(dir, 'assets', 'arrow-up-12345678.js'), 'export {}')
  expect(() => check(previous)).toThrow(/^Missing required assets:/)
  expect(() => check()).toThrow(/Unreviewed/)
})

it.each(['CloudEditor-87654321.js', 'CloudEditorStudy-12345678.js'])(
  'rejects duplicate or unreviewed cloud assets such as %s',
  (file) => {
    const dir = temporary()
    mkdirSync(join(dir, 'assets'))
    writeFileSync(join(dir, 'assets', 'CloudEditor-12345678.js'), 'export {}')
    writeFileSync(join(dir, 'assets', file), 'export {}')
    expect(() => checkDistribution(dir, inventory(dir))).toThrow(
      'Unreviewed or duplicate production file: assets/' + file,
    )
  },
)

it('keeps every attempt separate and leaves an unfinished run blocked after interruption', async () => {
  const root = temporary()
  const a = createRun(root, 'release'),
    b = createRun(root, 'release')
  expect(a.dir).not.toEqual(b.dir)
  await a.check('before', () => pass('Ready'))
  await b.check('failed', () => {
    throw Error('test failure')
  })
  expect(b.finish().code).toBe(1)
  const report = JSON.parse(readFileSync(join(a.dir, 'manifest.json'), 'utf8'))
  expect(report).toMatchObject({ code: 3, engineering: 'incomplete' })
  expect(readFileSync(join(b.dir, 'summary.md'), 'utf8')).toContain('test failure')
})

it('honors legacy --ref guide blockers and prioritizes failures or missing evidence', () => {
  const ok = pass('clean')
  const blocked = { status: 'fail', owner: 'Gold B', detail: 'Historical guide blockers' } as const
  const failure = { status: 'fail', detail: 'Broken download' } as const
  expect(conclusion([ok], true).code).toBe(0)
  expect(conclusion([ok, blocked], true)).toEqual({
    code: 2,
    engineering: 'pass',
    release: 'blocked',
  })
  expect(conclusion([ok, blocked, failure], true).code).toBe(1)
  expect(
    conclusion([ok, blocked, { status: 'review required', detail: 'different renderer' }], true)
      .code,
  ).toBe(3)
  expect(conclusion([ok, blocked, { status: 'incomplete', detail: 'missing' }], true).code).toBe(3)
  expect(conclusion([], true).code).toBe(3)
})

it('cannot publish a Pages check with missing stages', async () => {
  const run = createRun(temporary(), 'pages')
  await run.check('distribution', () => pass('ready'))
  expect(run.finish().code).toBe(3)
  expect(run.report.steps.at(-1)?.detail).toContain('pages')
})

it('rejects a missing or filtered test file and skipped unit cases', () => {
  const unit = {
    numTotalTests: 1,
    numPassedTests: 1,
    success: true,
    testResults: [{ name: resolve('a.test.ts'), assertionResults: [{ status: 'passed' }] }],
  }
  expect(unitResult(unit, ['a.test.ts']).status).toBe('pass')
  expect(() => unitResult(unit, ['a.test.ts', 'b.test.ts'])).toThrow()
  unit.testResults[0]!.assertionResults[0]!.status = 'skipped'
  expect(() => unitResult(unit, ['a.test.ts'])).toThrow()
})

function passingBrowserReport() {
  const test = {
    expectedStatus: 'passed',
    status: 'expected',
    results: [{ status: 'passed' }],
    annotations: [{ type: 'resize-events', description: '0' }],
  }
  const report = {
    config: { forbidOnly: true, argv: [] },
    suites: [{ specs: [{ file: 'a.spec.ts', line: 12, tests: [test] }] }],
    errors: [],
    stats: { expected: 1, skipped: 0 },
  } as unknown as JSONReport
  return { test, report }
}

it('a diagnostic browser rerun cannot certify a release', () => {
  const { test, report } = passingBrowserReport()
  const read = () => browserResult(report, ['a.spec.ts'], 'integration')
  expect(read().status).toBe('pass')
  test.status = 'skipped'
  expect(read).toThrow()
  test.status = 'expected'
  report.config.argv = ['--last-failed']
  expect(read).toThrow(/Restricted/)
  report.config.argv = []
  report.suites = []
  expect(read).toThrow()
})

it('gates resize events on direct case evidence, including a failed production case', () => {
  const { test, report } = passingBrowserReport()
  const read = () => browserResult(report, ['a.spec.ts'], 'production')
  expect(read()).toMatchObject({ status: 'pass', data: { resizeEvents: 0 } })
  test.annotations[0]!.description = '4'
  test.status = 'unexpected'
  report.stats.unexpected = 1
  expect(read()).toMatchObject({
    status: 'fail',
    data: { resizeEvents: 4 },
    detail: expect.stringContaining('a.spec.ts:12 (4)'),
  })
})

it('does not certify a passing suite with missing resize diagnostics', () => {
  const { test, report } = passingBrowserReport()
  test.annotations = []
  expect(() => browserResult(report, ['a.spec.ts'], 'pages')).toThrow('Missing resize diagnostics')
})

it('requires every release stage and verifies the retained inventory itself', async () => {
  const run = createRun(temporary(), 'release')
  const root = join(run.dir, 'artifact', 'dist')
  mkdirSync(root, { recursive: true })
  writeFileSync(join(root, 'index.html'), 'hello')
  const value = inventory(root)
  run.bind(root, value)
  const saved = join(run.dir, 'artifact', 'files.json')
  writeFileSync(saved, JSON.stringify(value))
  expect(() => run.verify()).not.toThrow()
  writeFileSync(saved, '{}')
  expect(() => run.verify()).toThrow()
  await run.check('engineering', () => pass('done'))
  expect(run.finish().code).toBe(3)
})
it('rejects broken startup references and unexpected origins', () => {
  const html =
    '<link href="/emberwane.png"><link href="/assets/index-abc.css"><script src="/assets/index-abc.js"></script>'
  expect(entryLinks(html)).toContain('emberwane.png')
  expect(() => entryLinks(html.replace('emberwane.png', 'missing.png'))).toThrow()
  expect(() =>
    entryLinks(html.replace('/assets/index-abc.js', 'https://example.com/index.js')),
  ).toThrow()
})
it('detects a terminated process and preserves its actual diagnostics', async () => {
  const run = createRun(temporary(), 'integration')
  await run.command('interrupted', [
    process.execPath,
    '-e',
    "console.log('fixture running');process.kill(process.pid,'SIGTERM')",
  ])
  expect(run.finish().code).toBe(1)
  expect(readFileSync(join(run.dir, 'interrupted.log'), 'utf8')).toContain('fixture running')
})
