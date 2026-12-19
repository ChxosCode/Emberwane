import { readdirSync, readFileSync } from 'node:fs'
import { resolve, relative } from 'node:path'
import type { JSONReport, JSONReportSuite } from '@playwright/test/reporter'
import { pass, type Outcome } from './record.ts'

export function filesBelow(dir: string, suffix: string) {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((p) => p.endsWith(suffix))
}
export function completeSelection(expected: string[], found: string[]) {
  const selected = new Set(found)
  if (!selected.size || expected.some((f) => !selected.has(f)) || expected.length !== selected.size)
    throw Error(
      'Empty or filtered test selection. Missing ' +
        expected.filter((f) => !selected.has(f)).join(', '),
    )
}

interface Units {
  success: boolean
  numTotalTests: number
  numPassedTests: number
  testResults: { name: string; assertionResults: { status: string }[] }[]
}
export function unitResult(value: Units, expected: string[]): Outcome {
  const tests = value.testResults.flatMap((file) => file.assertionResults)
  completeSelection(
    expected,
    value.testResults.map((f) => relative(process.cwd(), f.name)),
  )
  if (
    !value.success ||
    !tests.length ||
    value.testResults.some((f) => !f.assertionResults.length) ||
    tests.some((t) => t.status !== 'passed') ||
    value.numTotalTests !== tests.length ||
    value.numPassedTests !== tests.length
  )
    throw Error('Empty, skipped, interrupted or failed unit cases')
  return pass(tests.length + ' Vitest cases across ' + expected.length + ' files', {
    tests: tests.length,
    files: expected.length,
  })
}

export function browserResult(value: JSONReport, expected: string[], suite: string): Outcome {
  const specs = (nodes: JSONReportSuite[]): JSONReportSuite['specs'] =>
    nodes.flatMap((s) => [...s.specs, ...specs(s.suites ?? [])])
  const selected = specs(value.suites)
  const tests = selected.flatMap((s) => s.tests)
  const { stats } = value
  if (
    !value.config.forbidOnly ||
    value.config.shard ||
    value.config.grepInvert ||
    value.config.argv.some((x) =>
      /^(-g$|--(grep|shard|last-failed|only-changed|test-list|pass-with-no-tests|repeat-each|list))/.test(
        x,
      ),
    )
  )
    throw Error('Restricted browser selection')
  completeSelection(
    expected,
    selected.map((s) => s.file),
  )
  // Count each browser event once from the fixture, never its Vite or
  // Playwright echoes. Keep the offending cases visible on failed runs.
  let resizeEvents = 0
  const affected: string[] = []
  for (const spec of selected) {
    for (const test of spec.tests) {
      const count = test.annotations.find((a) => a.type === 'resize-events')?.description
      if (count === undefined && test.status !== 'expected') continue
      if (!count || !/^\d+$/.test(count)) throw Error('Missing resize diagnostics for ' + spec.file)
      resizeEvents += Number(count)
      if (Number(count)) affected.push(spec.file + ':' + spec.line + ' (' + count + ')')
    }
  }
  const data = { ...stats, resizeEvents }
  if (resizeEvents)
    return {
      status: 'fail',
      detail:
        resizeEvents +
        ' ResizeObserver events in ' +
        affected.join(', ') +
        '. See Browser diagnostics in ' +
        suite +
        '.json.',
      data,
    }
  if (
    !tests.length ||
    tests.length !== stats.expected + stats.skipped ||
    stats.unexpected ||
    stats.flaky ||
    value.errors.length
  )
    throw Error('Failed, incomplete or flaky browser suite')
  const reasons: string[] = []
  for (const t of tests) {
    const reason = t.annotations.find((a) => a.type === 'incomplete')?.description
    if (suite === 'upgrade' && reason && t.status === 'skipped') {
      reasons.push(reason)
      continue
    }
    if (
      t.status !== 'expected' ||
      t.expectedStatus !== 'passed' ||
      t.results.length !== 1 ||
      t.results[0]?.status !== 'passed'
    )
      throw Error('Skipped, retried or unsuccessful browser case')
  }
  if (reasons.length) return { status: 'incomplete', detail: reasons.join('. '), data }
  return pass(
    tests.length + ' browser cases across ' + expected.length + ' files · 0 ResizeObserver events',
    data,
  )
}

export function readTests(report: string, suite: string): Outcome {
  const json = JSON.parse(readFileSync(report, 'utf8'))
  if (suite === 'unit') {
    const expected = ['src', 'tools'].flatMap((dir) =>
      filesBelow(dir, '.test.ts').map((file) => dir + '/' + file),
    )
    return unitResult(json, expected)
  }
  const root = suite === 'integration' ? 'e2e' : 'e2e-' + suite
  if (resolve(root) !== json.config.rootDir) throw Error('Unexpected Playwright test directory')
  return browserResult(json, filesBelow(root, '.spec.ts'), suite)
}
