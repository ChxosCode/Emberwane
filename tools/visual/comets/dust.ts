import type { PlateId } from './reference'

// A static projected grain study, with normalized ages, ejection speeds
// and pressure responses. These are art parameters for comparing silhouettes,
// not fitted orbits, density measurements or real dust emission histories.
const size = 512
const ages = 512
const grains = 288
const maxAge = 1.24
const dt = maxAge / ages
const origin = 0.24
const scale = 0.65
const radians = Math.PI / 180
const lengths = { N1: 1.6, N2: 6, N3: 10, N4: 10, H1: 13, H2: 13, M1: 10, M2: 30, M3: 18, M4: 18 }

// Coordinates are degrees on the sky, clockwise from the anti-solar axis.
// Square-root radial spacing spends more texels on the narrow inner stream.
// The shader host supplies dustLength, the radial unit of this illustration.
export const dustSample = `
float dustDensity(sampler2D dust, vec2 p) {
  vec2 q = p / dustLength;
  vec2 uv = vec2(${origin}) + ${scale} * q * inversesqrt(max(1e-10, length(q)));
  float value = texture(dust, clamp(uv, vec2(0.), vec2(1.))).r;
  return value * value;
}
`

// Use a fresh stream per map so neither visit order nor the observer's
// random draws can change the density at a given date.
function sequence(seed: number) {
  return () => {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return (seed >>> 0) / 4294967296
  }
}

function deposit(image: Float32Array, x: number, y: number, weight: number) {
  const u = size * (origin + x) - 0.5
  const v = size * (origin + y) - 0.5
  const col = Math.floor(u)
  const row = Math.floor(v)
  if (col < 2 || col >= size - 3 || row < 2 || row >= size - 3) return
  const du = u - col
  const dv = v - row
  const j = col + size * row
  image[j] = image[j]! + weight * (1 - du) * (1 - dv)
  image[j + 1] = image[j + 1]! + weight * du * (1 - dv)
  image[j + size] = image[j + size]! + weight * (1 - du) * dv
  image[j + size + 1] = image[j + size + 1]! + weight * du * dv
}

// Separable binomial grain footprints keep individual deposits unresolved.
function blur(src: Float32Array, out: Float32Array, step: number) {
  for (let y = 2; y < size - 2; y++) {
    for (let i = y * size + 2; i < (y + 1) * size - 2; i++) {
      out[i] =
        (src[i - 2 * step]! +
          src[i + 2 * step]! +
          4 * (src[i - step]! + src[i + step]!) +
          6 * src[i]!) /
        16
    }
  }
}

function encode(image: Float32Array, fan: boolean) {
  const scratch = new Float32Array(image.length)
  for (let i = 0; i < 5; ++i) {
    blur(image, scratch, 1)
    blur(scratch, image, size)
  }
  // Artistic remapping of weighted counts per texel. Reserve extra range
  // for low-density filaments, with a dark margin around all four edges.
  const data = new Uint8Array(image.length)
  for (let i = 0; i < image.length; ++i) {
    const u = (((i % size) + 0.5) / size - origin) / scale
    const v = ((Math.floor(i / size) + 0.5) / size - origin) / scale
    const radius = u * u + v * v
    const density = image[i]! / (fan ? 1.23 : 1.25)
    const contrast = 1 / (1 + radius * (fan ? 1.96 : 3.15))
    const edge = Math.max(0, Math.min(1, (1.28 - radius) * 2))
    const light = (density / (1 + density)) * contrast * (fan ? 1.14 : 1.31)
    data[i] = Math.round(255 * Math.sqrt(Math.min(1, light)) * edge)
  }
  return data
}

// Integrate the projected pressure vector once per cohort, then scale it
// by each grain's beta. Acceleration at lookback time s contributes a*s*ds
// to the present displacement. The assumed axis turns over the history.
function pressureHistory(fan: boolean, twin: boolean) {
  const pressureX = new Float64Array(ages)
  const pressureY = new Float64Array(ages)
  let x = 0
  let y = 0
  for (let i = 0; i < ages; i++) {
    const s = (i + 0.5) * dt
    const theta =
      radians *
      (fan
        ? 21 + 95 * Math.min(s * s * 1.53, 1)
        : (twin ? 5 : 18) * (1 - Math.exp(-15 * s)) + (twin ? 14 : 20) * s * s)
    x += Math.sin(theta) * 2 * s * dt
    y += Math.cos(theta) * 2 * s * dt
    pressureX[i] = x
    pressureY[i] = y
  }
  return { pressureX, pressureY }
}

export function dustMap(id: PlateId) {
  const lengthDeg = lengths[id]
  const arc = lengthDeg * radians
  const span = Math.tan(arc)
  const image = new Float32Array(size * size)
  function project(x: number, y: number, weight: number) {
    const r = Math.sqrt(x * x + y * y)
    if (!r) return
    const radius = Math.atan(span * r) / arc
    const warp = (scale * Math.sqrt(radius)) / r
    deposit(image, x * warp, y * warp, weight)
  }

  const fan = id.startsWith('M')
  const twin = id.startsWith('N')
  const { pressureX, pressureY } = pressureHistory(fan, twin)
  const next = sequence(fan ? 0x06f15db : twin ? 0x20f3442 : 0x95c0137)
  const scatter = () => (next() + next() + next() - 1.5) * 2
  const bend = radians * (twin ? 6 : fan ? 25 : 18)
  const vx = Math.sin(bend)
  const vy = Math.cos(bend)
  let impulse = 0
  for (let i = 0; i < ages; i++) {
    const age = (i + 1) * dt
    const px = pressureX[i]!
    const py = pressureY[i]!
    const spread = (twin ? 0.01 : 0.019) + 0.027 * age + 0.05 * Math.exp(-age * 12)
    const fade = Math.exp(-(fan ? 1.82 : 2.58) * age * age) * Math.min(1, (maxAge - age) * 4)
    // Staggered releases from secondary particles create uneven rays and
    // dark lanes in McNaught's broad fan. Their acceleration acts only for
    // the part of the history after release. The cause of real striae is
    // outside this model.
    if (fan && next() < 0.105) impulse = 0.15 + next() ** 2 * 1.6
    else impulse *= 0.66
    const recent = Math.floor(i * (0.392 + 0.036 * Math.sin(8 * age) + 0.023 * Math.sin(93 * age)))
    const dx = pressureX[recent]!
    const dy = pressureY[recent]!
    for (let j = 0; j < grains; j++) {
      // Stratify pressure responses, with two unequal launch directions
      // for the two dust bands in NEOWISE.
      const sample = (j + next()) / grains
      const beta = fan ? 0.78 + 0.17 * sample : 0.54 + 0.5 * sample
      const drift = age * Math.sqrt(beta)
      const jet = twin ? (sample > 0.67 ? 0.067 : -0.011) : 0.004
      const lateral = drift * (spread * scatter() + jet)
      const launch = drift * (0.062 + 0.03 * scatter())
      const split = fan ? next() * 1.35 : 0
      project(
        beta * px + launch * vx + lateral * vy + split * dx,
        beta * py + launch * vy - lateral * vx + split * dy,
        (age + 0.02) * fade,
      )
      if (fan && age > 0.22) {
        const parent = 0.94 + (0.005 + 0.058 * next() ** 2) * scatter()
        const tip = next() * 6.6
        const deflection = 0.048 * scatter() - 0.035 * tip
        project(
          parent * px + age * 0.025 + tip * (dx + deflection * dy),
          parent * py + age * 0.041 + tip * dy,
          (0.6 + impulse * 4) * age * age * fade * (1 - (tip / 6.6) ** 2) ** 2,
        )
      }
    }
  }
  return { data: encode(image, fan), width: size, height: size, lengthDeg }
}
