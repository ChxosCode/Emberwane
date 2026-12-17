/** Observer-relative scene units. East is +X, up is +Y, north is -Z. */
export interface Vec3 {
  readonly x: number
  readonly y: number
  readonly z: number
}

export interface MeteorSample {
  readonly id: number
  readonly head: Vec3
  readonly tail: Vec3
  /** Relative brightness including fade, from 0 to 1. */
  readonly intensity: number
  /** Fraction of the luminous flight completed. */
  readonly progress: number
}

// Chosen to frame the opening meteor with two smaller streaks.
export const DEFAULT_SEED = 374740
const SLOT_SECONDS = 0.5
const MAX_FLIGHT_SECONDS = 3
const PEAK_PROGRESS = 2 / 3
const DEG = Math.PI / 180
const SLOPE = Math.tan(30 * DEG)

// Mulberry32, seeded separately for each event so seeking takes constant work.
function eventRandom(seed: number, id: number) {
  let state = seed ^ Math.imul(id, 0x9e3779b9)
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let n = Math.imul(state ^ (state >>> 15), state | 1)
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61)
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296
  }
}

// Art-directed cadence for the demo. A bright northern pass, a southern pass,
// and three fainter events around the sky in each group of five time slots.
function eventFor(id: number, seed: number) {
  if (id === 0 && seed === DEFAULT_SEED) {
    return { delay: 0, duration: MAX_FLIGHT_SECONDS, az: -7, alt: 20, length: 72, brightness: 1 }
  }
  const random = eventRandom(seed, id)
  const north = id % 5 === 0
  const south = (id - 2) % 5 === 0
  return {
    delay: random() * SLOT_SECONDS,
    duration: north ? MAX_FLIGHT_SECONDS - random() * 0.4 : 1.3 + random(),
    az: north ? -26 + random() * 44 : south ? 130 + random() * 100 : random() * 360,
    alt: north ? 18 + random() * 22 : 14 + random() * 60,
    length: north ? 46 + random() * 28 : south ? 28 + random() * 26 : 9 + random() * 16,
    brightness: north ? 0.75 + random() * 0.25 : south ? 0.55 : 0.15 + random() * 0.25,
  }
}

/**
 * Sample all active meteors at an absolute simulation time in seconds.
 * No frame history, camera state or wall clock contributes to the result.
 */
export function sampleMeteors(seconds: number, seed = DEFAULT_SEED): MeteorSample[] {
  // Start mid-flight so the first frame demonstrates a complete trail.
  const time = seconds + MAX_FLIGHT_SECONDS * PEAK_PROGRESS
  const lastSlot = Math.floor(time / SLOT_SECONDS)
  const samples: MeteorSample[] = []
  const lookback = Math.ceil(MAX_FLIGHT_SECONDS / SLOT_SECONDS)

  for (let offset = lookback; offset >= 0; offset--) {
    const id = lastSlot - offset
    const event = eventFor(id, seed)
    const age = time - id * SLOT_SECONDS - event.delay
    if (!(age > 0 && age < event.duration)) continue

    // Anchor the head on a sphere at peak brightness. All events travel on
    // parallel straight lines away from a radiant 30° above the east horizon.
    const horizontal = 100 * Math.cos(event.alt * DEG)
    const x = horizontal * Math.sin(event.az * DEG)
    const y = 100 * Math.sin(event.alt * DEG)
    const z = -horizontal * Math.cos(event.az * DEG)
    const position = (fraction: number): Vec3 => {
      const dx = event.length * (1 - fraction / PEAK_PROGRESS)
      return { x: x + dx, y: y + dx * SLOPE, z }
    }

    const progress = age / event.duration
    samples.push({
      id,
      head: position(progress),
      tail: position(Math.max(0, progress - PEAK_PROGRESS)),
      intensity: event.brightness * Math.min(1, 6 * progress, 3 * (1 - progress)),
      progress,
    })
  }
  return samples
}
