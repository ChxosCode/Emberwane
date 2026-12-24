// Deterministic, repeatable texture sources. Weather, shape and illumination
// never consume a random draw from the observer or meteors.
export const mapSize = 512
export const noiseSize = 64
function noiseStream() {
  let x = 0x7a687713
  return () => {
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    return (x >>> 0) / 4294967296
  }
}
function fade(t: number) {
  return t * t * (3 - 2 * t)
}
function mix(a: number, b: number, t: number) {
  return a + (b - a) * t
}

export function weatherMap() {
  const next = noiseStream()
  const size = mapSize
  const data = new Uint8Array(size * size * 4)
  // Independent, seamless octave fields. Red and green are percentile
  // ranks so the same coverage knob works across scales and seeds.
  for (let c = 0; c < 4; c++) {
    const field = new Float32Array(size * size)
    const freq = c === 2 ? 48 : 12
    for (let n = freq, gain = 1; n <= size; n *= 2, gain *= 0.57) {
      const grid = Float32Array.from({ length: n * n }, () => next() - 0.5)
      for (let j = 0, p = 0; j < size; j++) {
        const y = (j * n) / size,
          b = Math.floor(y),
          v = fade(y - b)
        const a0 = b * n,
          a1 = ((b + 1) % n) * n
        for (let i = 0; i < size; i++, p++) {
          const x = (i * n) / size,
            k = Math.floor(x),
            l = (k + 1) % n,
            u = fade(x - k)
          field[p] =
            field[p]! +
            gain *
              mix(mix(grid[a0 + k]!, grid[a0 + l]!, u), mix(grid[a1 + k]!, grid[a1 + l]!, u), v)
        }
      }
    }
    const histogram = new Uint32Array(2048)
    const bin = (x: number) => Math.min(2047, Math.max(0, Math.round(1024 + 850 * x)))
    for (const v of field) histogram[bin(v)]!++
    for (let i = 1; i < histogram.length; i++) histogram[i]! += histogram[i - 1]!
    for (let i = 0; i < field.length; i++)
      data[i * 4 + c] = Math.round((histogram[bin(field[i]!)]! * 255) / field.length)
  }
  return data
}

// A smooth, inverted Worley distance combined with a smaller octave.
// Use a torus of jittered point sites so trilinear filtering crosses faces.
export function billows() {
  const next = noiseStream(),
    size = noiseSize
  const data = new Uint8Array(size ** 3)
  for (const n of [6, 13]) {
    const sites = Float32Array.from({ length: 3 * n ** 3 }, () => next() * 0.85 + 0.075)
    for (let z = 0, i = 0; z < size; z++)
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++, i++) {
          const u = (x * n) / size,
            v = (y * n) / size,
            w = (z * n) / size
          const a = Math.floor(u),
            b = Math.floor(v),
            c = Math.floor(w)
          let minimum = 1
          for (let k = c - 1; k <= c + 1; k++)
            for (let j = b - 1; j <= b + 1; j++)
              for (let l = a - 1; l <= a + 1; l++) {
                const p = 3 * ((((k + n) % n) * n + ((j + n) % n)) * n + ((l + n) % n))
                const dx = u - l - sites[p]!,
                  dy = v - j - sites[p + 1]!,
                  dz = w - k - sites[p + 2]!
                minimum = Math.min(minimum, dx * dx + dy * dy + dz * dz)
              }
          data[i]! += Math.round((1 - Math.sqrt(minimum)) * (n === 6 ? 174 : 81))
        }
  }
  return data
}
