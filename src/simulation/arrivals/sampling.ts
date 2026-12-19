type Uniform = () => number
const TWO32 = 0x1_0000_0000

function rotl(value: number, bits: number) {
  return (value << bits) | (value >>> (32 - bits))
}

// MurmurHash3 fmix32, Austin Appleby (public domain).
function avalanche(value: number) {
  value = Math.imul(value ^ (value >>> 16), 0x85ebca6b)
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35)
  return value ^ (value >>> 16)
}

const initial = { a: 0x6a09e667, b: 0xbb67ae85, c: 0x3c6ef372, d: 0xa54ff53a }

function absorbKeys({ a, b, c, d }: typeof initial, keys: (string | number)[]) {
  function absorb(word: number) {
    a = rotl(Math.imul(a ^ word, 0x239b961b), 15)
    b = rotl(Math.imul(b ^ word, 0xab0e9789), 17)
    c = rotl(Math.imul(c ^ word, 0x38b34ae5), 11)
    d = rotl(Math.imul(d ^ word, 0xa1e38b93), 13)
  }

  for (const key of keys) {
    // Include both words of integer keys, especially absolute times beyond 2^32.
    // Nonnegative lengths tag strings. Negative tags distinguish numeric keys.
    if (typeof key === 'number' && Number.isSafeInteger(key)) {
      absorb(-1)
      absorb(key | 0)
      absorb(Math.floor(key / TWO32))
    } else {
      if (typeof key === 'number' && !Number.isFinite(key)) throw new RangeError('Invalid seed')
      const text = String(key)
      absorb(typeof key === 'string' ? text.length : ~text.length)
      for (let i = 0; i < text.length; i++) absorb(text.charCodeAt(i))
    }
  }

  return { a, b, c, d }
}

/** A fresh, reproducible stream for a tuple such as [seed, cell, time, event, 'mass']. */
export function randomStream(...keys: (string | number)[]): Uniform {
  return stream(absorbKeys(initial, keys))
}

// Every cell in this block starts with the same three keys. Copy their
// unfinished state for each suffix so the full tuple is mixed exactly once.
export function blockStreams(prefix: string, population: string, startMs: number) {
  const block = absorbKeys(initial, [prefix, population, startMs])
  return (...keys: (string | number)[]) => stream(absorbKeys(block, keys))
}

function stream({ a, b, c, d }: typeof initial): Uniform {
  a = avalanche(a + b + c + d)
  b = avalanche(b + a)
  c = avalanche(c + a)
  d = avalanche(d + a)
  if ((a | b | c | d) === 0) d = 1

  // xoshiro128** 1.1, Blackman & Vigna (public domain).
  // https://prng.di.unimi.it/xoshiro128starstar.c
  return () => {
    const word = Math.imul(rotl(Math.imul(b, 5), 7), 9) >>> 0
    const t = b << 9
    c ^= a
    d ^= b
    b ^= c
    a ^= d
    c ^= t
    d = rotl(d, 11)
    return (word + 0.5) / TWO32
  }
}

/**
 * Poisson times in [0,1) for a linearly varying intensity. Each endpoint is
 * a rate multiplied by the full interval duration. Expected count = (a+b)/2.
 */
export function arrivalFractions(meanStart: number, meanEnd: number, random: Uniform): number[] {
  const a = meanStart
  const b = meanEnd
  const total = (a + b) / 2
  if (a < 0 || b < 0 || !Number.isFinite(total) || total >= TWO32) {
    throw new RangeError('Invalid intensity for a single interval')
  }
  if (total === 0) return []

  // Draw unit exponential gaps in integrated intensity. Inverting
  // H(t) = a*t + (b-a)*t²/2 via the conjugate also works for a = b.
  const times: number[] = []
  let h = 0
  for (;;) {
    const u = random()
    if (!(u > 0 && u < 1)) throw new RangeError('Expected an open uniform')
    h -= Math.log(u)
    if (h >= total) return times
    const p = h / total
    const rate = Math.sqrt((1 - p) * a * a + p * b * b)
    const fraction = (2 * h) / (a + rate)
    if (fraction < 1) times.push(fraction)
  }
}

/** Bounded differential power law, dN/dm proportional to m^(-index). */
export interface MassDistribution {
  readonly minMg: number
  readonly maxMg: number
  readonly index: number
}

export function validateMass({ minMg, maxMg, index }: MassDistribution): void {
  if (!(
    minMg > 0 &&
    maxMg > minMg &&
    Number.isFinite(maxMg) &&
    index > 0 &&
    Number.isFinite(index)
  )) {
    throw new RangeError('Mass requires 0 < minMg < maxMg and a positive finite index')
  }
}

export function sampleMass({ minMg, maxMg, index }: MassDistribution, random: Uniform): number {
  const u = random()
  const q = 1 - index
  const lo = Math.log(minMg)
  const hi = Math.log(maxMg)
  // Anchor at the endpoint with larger m^q so the exponential cannot overflow.
  // log1p/expm1 retain precision near the log-uniform case s = 1.
  if (q === 0) return Math.exp(lo + u * (hi - lo))
  const offset = Math.expm1(-Math.abs(q) * (hi - lo))
  const logMass = q < 0 ? lo + Math.log1p(u * offset) / q : hi + Math.log1p((1 - u) * offset) / q
  return Math.exp(logMass)
}

export function massFractionAbove(
  { minMg, maxMg, index }: MassDistribution,
  thresholdMg: number,
): number {
  if (thresholdMg <= minMg) return 1
  if (thresholdMg >= maxMg) return 0
  const q = 1 - index
  const span = Math.log(maxMg) - Math.log(minMg)
  const tail = Math.log(maxMg) - Math.log(thresholdMg)
  if (q === 0) return tail / span
  const scale = q < 0 ? Math.exp(q * (span - tail)) : 1
  return (scale * Math.expm1(-Math.abs(q) * tail)) / Math.expm1(-Math.abs(q) * span)
}
