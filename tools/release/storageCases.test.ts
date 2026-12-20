import { resolve } from 'node:path'
import type { JSONReport } from '@playwright/test/reporter'
import { expect, it } from 'vitest'
import { engines, type Engine } from './deviceCandidate.ts'
import { storageCases, storageResult } from './storageCases.ts'

function report(projectName: Engine) {
  const specs = Object.values(storageCases).map((title) => ({
    title,
    file: 'storage.spec.ts',
    tests: [
      {
        projectName,
        status: 'expected',
        expectedStatus: 'passed',
        annotations: [{ type: 'resize-events', description: '0' }],
        results: [{ status: 'passed' }],
      },
    ],
  }))
  return {
    config: { rootDir: resolve('e2e-storage'), forbidOnly: true, argv: [] },
    suites: [{ specs }],
    stats: { expected: specs.length, skipped: 0, unexpected: 0, flaky: 0 },
    errors: [],
  } as unknown as JSONReport
}

it('requires the complete IndexedDB matrix in the requested engine', () => {
  for (const engine of engines) expect(storageResult(report(engine), engine).status).toBe('pass')
  expect(() => storageResult(report('webkit'), 'chromium')).toThrow(/each storage case/)
  const value = report('firefox')
  const specs = value.suites[0]!.specs
  specs[1] = specs[0]!
  expect(() => storageResult(value, 'firefox')).toThrow(/each storage case/)
  specs.pop()
  value.stats.expected--
  expect(() => storageResult(value, 'firefox')).toThrow(/each storage case/)
})

it('rejects skipped and retried storage cases even if every title is present', () => {
  const value = report('webkit')
  const test = value.suites[0]!.specs[0]!.tests[0]!
  test.results.push(test.results[0]!)
  expect(() => storageResult(value, 'webkit')).toThrow(/retried/)
  test.results.pop()
  test.status = 'skipped'
  expect(() => storageResult(value, 'webkit')).toThrow(/Skipped/)
})
