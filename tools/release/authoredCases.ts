import type { Engine } from './deviceCandidate.ts'

// Recorded on 9C.5 (ed26d10). One flight per collection. The peak is the
// exact emission UTC in milliseconds. Received magnitude is the brightest
// over the entire path and can occur later. Never refresh these automatically.
export const pins = {
  A01: {
    title: 'Opening flash',
    id: 'authored:primary',
    peak: 1797235287772.735,
    watts: 4161.574698985956,
    received: -0.766835501727027,
  },
  A02: {
    title: 'Summer lights',
    id: 'authored:primary',
    peak: 1786609102244.6008,
    watts: 17818.747794283157,
    received: -2.9202784988923822,
  },
  A03: {
    title: 'Identical twins',
    id: 'authored:primary',
    peak: 1797235287772.735,
    watts: 4161.574698985956,
    received: -0.766835501727027,
  },
  A04: {
    title: 'Fragment cascade',
    id: 'authored:primary',
    peak: 1797235287531.1267,
    watts: 9263.765843784007,
    received: -1.5633168832293485,
  },
  A05: {
    title: 'Sodium trail',
    id: 'authored:primary',
    peak: 1797235287772.735,
    watts: 4161.574698985956,
    received: -0.766835501727027,
  },
  A06: {
    title: 'Distant crossing',
    id: 'authored:primary',
    peak: 1797235340739.7349,
    watts: 4161.57497309456,
    received: 2.070079264342267,
  },
  A07: {
    title: 'Silent sky',
    id: 'authored:ridge',
    peak: 1797235293772.7354,
    watts: 4161.573890886273,
    received: null,
  },
  A08: {
    title: 'Seasonal crossing',
    id: 'authored:summer',
    peak: 1797235296289.6008,
    watts: 17818.747794283157,
    received: -2.9202784988923822,
  },
  A09: {
    title: 'Moving schedule',
    id: 'authored:companion',
    peak: 1797235288222.735,
    watts: 4161.574698985956,
    received: -0.766835501727027,
  },
  A10: {
    title: 'Full collection',
    id: 'authored:slot01',
    peak: 1797235287772.735,
    watts: 4161.574698985956,
    received: -0.766835501727027,
  },
} as const
export type CaseId = keyof typeof pins
export const caseIds = Object.keys(pins) as CaseId[]
export const horizon = {
  title: 'Low northern pass',
  id: 'authored:horizon',
  peak: 1797235401023.383,
  watts: 386188.30151576555,
  received: 1.0336211189407836,
} as const

export const targets = {
  A01: { az: 349.39, alt: 42.28 },
  A03: { az: 349.39, alt: 42.28 },
  A04: { az: 349.1, alt: 45.69 },
  A05: { az: 349.39, alt: 42.28 },
  A06: { az: 0.13, alt: 12.59 },
  horizon: { az: 0.07, alt: 2.56 },
  A07: { az: 179.93, alt: 4.71 },
  A10: { az: 349.39, alt: 42.28 },
}
export type Target = keyof typeof targets
export function views(engine: Engine): Target[] {
  return engine === 'chromium'
    ? ['A01', 'A03', 'A04', 'A05', 'A06', 'horizon', 'A07', 'A10']
    : ['A01', 'A03', 'A04', 'A05']
}
export const visualTitle = (id: Target) => id + ' ' + (id === 'horizon' ? horizon : pins[id]).title
export const specials = [
  'Restore older authored work',
  'Change and restore a mixed sky',
  'Bounded collection recovery',
] as const
export const contracts = {
  cadence: 'Cadence, seeks and optical history',
  branches: 'Branches, breakup and material emission',
  identity: 'Source suppression, physical identity and observer draws',
  time: 'Epoch, horizon and minute boundaries',
  resources: 'Retained buffer budget and cancellation',
}
export const scientificTitles = [
  ...caseIds.map((id) => id + ' ' + pins[id].title),
  ...Object.values(contracts),
]
