import { deepStrictEqual, strictEqual } from 'node:assert'
import { resolve } from 'node:path'
import type { JSONReport } from '@playwright/test/reporter'
import type { Engine } from './deviceCandidate.ts'
import { browserResult } from './selection.ts'

export const storageCases = {
  roundTrip: 'reopen the Geminids and Perseids after reload',
  legacy: 'read a legacy observation and upgrade it only on an authorized write',
  discover: 'discover named and unnamed work without disclosing or claiming private inputs',
  reviewed: 'resume, replace or discard only the reviewed workspace and saved sky revisions',
  existing: 'avoid creating an empty library when discovery races deletion',
  edit: 'keep the relative opening and list recent skies without private state',
  copy: 'rename and duplicate without copying private work',
  variation: 'save the current investigation as an independent copy or roll back both writes',
  promote: 'promote a private session and retain its independent sky',
  ownership: 'distinguish identical unnamed skies in different tabs',
  stale: 'protect concurrent scenario and workspace revisions across tabs',
  retired: 'reject late writes after replacement, discard and promotion',
  remove: 'delete a scenario and its current workspace together',
  abort: 'roll back interrupted promotion and deletion',
  failures: 'report unavailable storage and quota failures without data loss',
  corrupt: 'isolate corrupt and incompatible records',
  study: 'keep the saved observation usable when a private dependency changes',
  recover: 'review and discard just the unavailable autosave after a failed crossing check',
  recoverUnnamed: 'free an unnamed slot without a revision and reject an interrupted discard',
  changedReview: 'refuse a stale discard when another tab edits, repairs or renames the work',
  unsafeReview: 'protect misfiled work and work with missing or unreadable parents',
  upgrade: 'handle blocked upgrades and retire older connections',
} as const

export function storageResult(report: JSONReport, engine: Engine) {
  strictEqual(report.config.rootDir, resolve('e2e-storage'), 'Unexpected storage test directory')
  const result = browserResult(report, ['storage.spec.ts'], engine)
  if (result.status !== 'pass') return result
  const cases = report.suites.flatMap((suite) =>
    suite.specs.flatMap((spec) => spec.tests.map((test) => [test.projectName, spec.title])),
  )
  deepStrictEqual(
    cases.sort(),
    Object.values(storageCases)
      .map((title) => [engine, title])
      .sort(),
    'Expected each storage case once in ' + engine,
  )
  return result
}
