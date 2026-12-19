import { deepStrictEqual } from 'node:assert'
import { existsSync, readFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import type { JSONReport } from '@playwright/test/reporter'
import { entryLinks, unchanged, type Inventory } from './artifact.ts'
import { browserResult } from './selection.ts'
import type { Run } from './record.ts'

export const engines = ['chromium', 'firefox', 'webkit'] as const
export type Engine = (typeof engines)[number]
export const mounts = { release: '/', pages: '/Emberwane/' } as const
type Mode = keyof typeof mounts

// Select by completed evidence directory, never by "latest" or mutable dist/.
function readBuild(folder: string, mode: Mode) {
  const directory = resolve(folder)
  const json = (path: string) => JSON.parse(readFileSync(join(directory, path), 'utf8'))
  const report: Run['report'] & { code: number; engineering: string } = json('manifest.json')
  const base = mounts[mode]
  if (
    report.schema !== 1 ||
    report.mode !== mode ||
    report.id !== basename(directory) ||
    !report.finishedUtc ||
    report.engineering !== 'pass' ||
    report.code !== 0 ||
    report.environment.workingTree !== 'clean' ||
    report.environment.base !== base ||
    !report.commit ||
    !/^[a-f0-9]{40}$/.test(report.commit) ||
    !report.tree ||
    !report.lockSHA256 ||
    !['distribution', mode === 'release' ? 'production' : 'pages', 'final-integrity'].every((id) =>
      report.steps.some((s) => s.id === id && s.status === 'pass'),
    )
  )
    throw Error('Expected clean, completed ' + mode + ' evidence for ' + base)
  const inventory: Inventory = json('artifact/files.json')
  const root = join(directory, 'artifact/dist')
  unchanged(root, inventory)
  deepStrictEqual(
    report.artifact,
    { digest: inventory.digest, bytes: inventory.bytes, count: inventory.files.length },
    'Candidate inventory differs from ' + mode + ' report',
  )
  entryLinks(readFileSync(join(root, 'index.html'), 'utf8'), base)
  return {
    root,
    inventory,
    base,
    id: report.id,
    commit: report.commit,
    tree: report.tree,
    lock: report.lockSHA256,
  }
}

export function deviceCandidate(args: string[]) {
  if (args.length !== 2)
    throw Error(
      'Use npm run check:browsers -- <release evidence directory> <Pages evidence directory>',
    )
  const release = readBuild(args[0]!, 'release')
  const pages = readBuild(args[1]!, 'pages')
  if (release.commit !== pages.commit || release.tree !== pages.tree || release.lock !== pages.lock)
    throw Error('Root and Pages must be verified from the same revision, tree and lockfile')
  return { release, pages }
}

export const journeys = [
  'Geminid workers and studies',
  'Perseid demo round trip',
  'Terrain visibility',
  'Tablet editor continuity',
] as const

// A passing report for a single project or a filtered journey cannot stand
// in for both copies of the distribution in this engine.
export function engineResult(value: JSONReport, engine: Engine) {
  const result = browserResult(value, ['journeys.spec.ts'], engine)
  if (result.status !== 'pass') return result
  const cases = value.suites
    .flatMap((s) => s.specs)
    .flatMap((spec) =>
      spec.tests.map((t) => {
        const shot = t.results[0]?.attachments.some(
          (a) =>
            a.name === 'workspace' &&
            a.contentType === 'image/png' &&
            ((a.path && existsSync(a.path)) || a.body),
        )
        if (!shot) throw Error('Missing workspace screenshot for ' + spec.title)
        return t.projectName + ' / ' + spec.title
      }),
    )
  const expected = Object.keys(mounts).flatMap((mount) =>
    journeys.map((journey) => engine + '-' + mount + ' / ' + journey),
  )
  deepStrictEqual(
    cases.sort(),
    expected.sort(),
    'Expected each browser journey exactly once on each mount',
  )
  return {
    ...result,
    detail: cases.length + ' browser cases across both mounts · 0 ResizeObserver events',
  }
}
