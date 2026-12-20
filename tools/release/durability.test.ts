import { expect, it } from 'vitest'
import type { JSONReport } from '@playwright/test/reporter'
import { durabilityEvidence, restarts } from './durability.ts'

function report() {
  const sample = {
    Entry: 'meteor',
    'Captured UTC': '08:01:27.837 UTC',
    'Flight model': 'Experiment',
    'Emitted optical power': '5 W',
    'Received magnitude': '+6.93 mag',
    'Simulated outcome': 'Missed',
    'Received · persistent': '0.1',
    'Mean drift': '30 m',
    Observer: 'A',
    'Sensitivity loss': '0 mag',
    'Effective margin': '+1 mag',
  }
  const evidence = {
    savedSeed: 37,
    workingSeed: 837294,
    witnessed: sample,
    peak: { ...sample, Entry: 'other', 'Captured UTC': '08:01:27.462 UTC' },
    before: sample,
    after: sample,
    baseline: sample,
    still: sample,
    a: sample,
    b: sample,
    changed: sample,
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
          {
            type: 'workspace-evidence',
            description: JSON.stringify(
              title === 'Unavailable named work'
                ? { fault: 'future', unrelatedStudies: 1, recoveredMg: 710 }
                : title === 'Unavailable unnamed work'
                  ? { fault: 'damaged', liveMg: 420, recoveredMg: 880 }
                  : evidence,
            ),
          },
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

it.each(['Observation', 'Flight', 'Train', 'Recovery'])(
  'rejects %s checkpoint sizes alone without scientific readings',
  (title) => {
    const value = report()
    const samples = value.suites[0]!.specs.find((s) => s.title === title)!.tests[0]!.annotations
    samples[1]!.description = JSON.stringify({ checkpointBytes: 1000 })
    expect(() => durabilityEvidence(value)).toThrow('Missing ' + title)
  },
)

it('rejects different scientific results after reopening the same experiment', () => {
  const value = report()
  const samples = value.suites[0]!.specs.find((s) => s.title === 'Flight')!.tests[0]!.annotations
  const data = JSON.parse(samples[1]!.description!)
  data.after['Received magnitude'] = 'No light'
  samples[1]!.description = JSON.stringify(data)
  expect(() => durabilityEvidence(value)).toThrow(/Flight changed after restart/)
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

it.each(['Unavailable named work', 'Unavailable unnamed work'])(
  'requires the expected fresh edit after discarding %s',
  (title) => {
    const value = report()
    const samples = value.suites[0]!.specs.find((s) => s.title === title)!.tests[0]!.annotations
    const data = JSON.parse(samples[1]!.description!)
    data.recoveredMg = 316
    samples[1]!.description = JSON.stringify(data)
    expect(() => durabilityEvidence(value)).toThrow(/recovery evidence/)
  },
)
