import { expect, it } from 'vitest'
import type { JSONReport } from '@playwright/test/reporter'
import { durabilityEvidence, restarts } from './durability.ts'

function report() {
  const evidence = {
    checkpointBytes: 1000,
    transactionMs: 0.8,
    passiveSeconds: 62,
    idleWrites: 0,
    pauseWrites: 1,
    measurements: [1, 25, 100].map((count) => ({
      count,
      exploreMs: 10,
      libraryMs: 20,
      totalCheckpointBytes: count * 1000,
    })),
  }
  const specs = Object.entries(restarts).map(([title, count]) => ({
    title,
    tests: [
      {
        annotations: [
          {
            type: 'browser-launches',
            description: JSON.stringify(Array(count + 1).fill({ width: 1280, height: 800 })),
          },
          { type: 'workspace-evidence', description: JSON.stringify(evidence) },
        ],
      },
    ],
  }))
  return { suites: [{ specs }] } as unknown as JSONReport
}

it('requires every packaged restart journey once and distinguishes launches from reloads', () => {
  const value = report()
  expect(durabilityEvidence(value)).toHaveLength(Object.keys(restarts).length)
  const specs = value.suites[0]!.specs
  const launch = specs[0]!.tests[0]!.annotations[0]!
  launch.description = JSON.stringify([{ width: 1280, height: 800 }])
  expect(() => durabilityEvidence(value)).toThrow(/browser launches/)
  specs[0] = specs[1]!
  expect(() => durabilityEvidence(value)).toThrow(/every durability case/)
  specs.pop()
  expect(() => durabilityEvidence(value)).toThrow(/every durability case/)
})

it('rejects absent measurements and incomplete library growth coverage', () => {
  const value = report()
  const specs = value.suites[0]!.specs
  const samples = specs.find((s) => s.title === 'Library growth')!.tests[0]!.annotations
  samples[1]!.description = JSON.stringify({ measurements: [{ count: 1 }, { count: 25 }] })
  expect(() => durabilityEvidence(value)).toThrow(/library sizes/)
  samples.pop()
  expect(() => durabilityEvidence(value)).toThrow(/workspace-evidence/)
})
