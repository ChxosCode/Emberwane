// Offline conversion only. The app ships the filtered numerical planes, never the EXR.
// NASA/Goddard Space Flight Center Scientific Visualization Studio, Ernie Wright.
// See docs/milky-way.md for catalog limits, credits and display assumptions.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { deflateSync, inflateSync } from 'node:zlib'
import { FloatType } from 'three'
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js'
import { runnerImport } from 'vite'
import assert from 'node:assert/strict'

const {
  module: { galacticToEci },
} = await runnerImport('./src/astronomy/ephemeris.ts')
const {
  module: { equatorialToEci, unrotate, eciToEquatorial },
} = await runnerImport('./src/astronomy/frames.ts')

const source = 'https://svs.gsfc.nasa.gov/vis/a000000/a004800/a004851/milkyway_2020_4k_gal.exr'
const sha = 'fad63b36aa632c691d521cd9d8b828de9d29b4c2784276eec44e54c6cb159a49'
const width = 4096,
  height = 2048
const n = width * height
const output = new URL('../src/assets/milky-way.bin', import.meta.url)
const deg = Math.PI / 180
const wrap = (x) => (x + width) % width
const byte = (v) => Math.min(255, Math.max(0, Math.round(255 * v)))

// A separable binomial filter. Wrap at the anticenter, never across a pole.
// Longitude samples closer to a pole span a smaller angle, so widen that kernel.
function blur(src, w, h, step = 1) {
  const tmp = new Float32Array(src.length),
    out = new Float32Array(src.length)
  for (let y = 0; y < h; y++) {
    const dx = Math.round(step / Math.max(0.125, Math.sin((Math.PI * (y + 0.5)) / h)))
    const row = y * w
    for (let x = 0; x < w; x++) {
      const i = row + x
      tmp[i] =
        (6 * src[i] +
          4 * (src[row + ((x + w - dx) % w)] + src[row + ((x + dx) % w)]) +
          src[row + ((x + w - 2 * dx) % w)] +
          src[row + ((x + 2 * dx) % w)]) /
        16
    }
  }
  for (let y = 0; y < h; y++) {
    const a = Math.max(0, y - 2 * step) * w,
      b = Math.max(0, y - step) * w
    const c = Math.min(h - 1, y + step) * w,
      d = Math.min(h - 1, y + 2 * step) * w
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      out[i] = (6 * tmp[i] + 4 * (tmp[b + x] + tmp[c + x]) + tmp[a + x] + tmp[d + x]) / 16
    }
  }
  return out
}

function bake(file) {
  const bytes = readFileSync(file)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), sha, 'Expected ' + source)
  // Three returns south-first rows. Keep this convention all the way to GLSL.
  const {
    data,
    width: w,
    height: h,
  } = new EXRLoader()
    .setDataType(FloatType)
    .parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
  assert.equal(w, width)
  assert.equal(h, height)
  const light = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const j = 4 * i
    light[i] = 0.212639 * data[j] + 0.715169 * data[j + 1] + 0.072192 * data[j + 2]
    assert(Number.isFinite(light[i]) && light[i] >= 0)
  }
  // The source already excludes the bright foreground. Bound residual
  // isolated spikes before smoothing so they cannot masquerade as new points.
  const cleaned = new Float32Array(n)
  const rgb = [0, 1, 2].map(() => new Float32Array(n / 16))
  for (let y = 0; y < height; y++) {
    const row = y * width
    for (let x = 0; x < width; x++) {
      const i = row + x
      const neighbors =
        light[row + wrap(x - 1)] +
        light[row + wrap(x + 1)] +
        light[i - (y ? width : 0)] +
        light[i + (y < height - 1 ? width : 0)]
      const peak = 0.018 + 0.7 * neighbors
      const weight = light[i] > peak ? peak / light[i] : 1
      cleaned[i] = weight * light[i]
      const bin = (y >> 2) * (width / 4) + (x >> 2)
      for (let c = 0; c < 3; c++) rgb[c][bin] += (data[4 * i + c] * weight) / 16
    }
  }
  const fine = blur(cleaned, width, height)
  const wide = blur(fine, width, height, 3)
  const packed = Buffer.alloc(n + n / 8)
  for (let i = 0; i < n; i++) {
    // Favor the larger angular average in sparse fields. .009 is a visual
    // pedestal in this particular EXR, not a physical sky radiance.
    const t = Math.min(0.78, wide[i] * 14)
    const y = wide[i] + t * (fine[i] - wide[i])
    packed[i] = byte(Math.log2(1 + 32 * Math.max(0, y - 0.009)) / 5)
  }
  const [red, green, blue] = rgb.map((values) => blur(values, width / 4, height / 4))
  for (let i = 0; i < red.length; i++) {
    const tint = (c) => byte(0.5 + 0.42 * Math.log2((c + 0.008) / (green[i] + 0.008)))
    packed[n + 2 * i] = tint(red[i])
    packed[n + 2 * i + 1] = tint(blue[i])
  }
  return deflateSync(packed, { level: 9 })
}

// Verify landmarks independently of the renderer. Check the center sample of
// each HIP source against its local surround, rather than zeroing whole cells.
function validate(bytes) {
  const raw = inflateSync(bytes)
  assert.equal(raw.length, n + n / 8)
  assert(bytes.length < 4_000_000)
  function sample(l, b) {
    const x = wrap(Math.floor((0.5 - l / 360) * width))
    const y = Math.min(height - 1, Math.floor((0.5 + b / 180) * height))
    return raw[y * width + x]
  }
  function region(l, b, r = 3) {
    let total = 0,
      count = 0
    for (let y = -r; y <= r; y += 0.125)
      for (let x = -r; x <= r; x += 0.125) {
        total += sample(l + x, b + y)
        count++
      }
    return total / count
  }
  const fields = {
    bulge: region(4, -4),
    cygnus: region(74, 5, 1),
    rift: region(80, 1, 1),
    winter: region(135, 0),
    lmc: region(280, -33),
    smc: region(303, -44, 1.5),
    north: region(0, 80),
  }
  console.table(fields)
  assert(fields.bulge > 2 * fields.winter && fields.winter > 10 && fields.north < 2)
  assert(fields.lmc > region(80, -33) + 15 && fields.smc > region(303, 44, 1.5) + 5)
  assert(fields.cygnus > 2 * fields.rift)
  const catalog = readFileSync(new URL('../src/assets/catalog-hyg41.csv', import.meta.url), 'utf8')
  const residual = []
  for (const row of catalog.split('\n')) {
    if (!/^\d+,/.test(row)) continue
    const [, ra, dec] = row.split(',').map(Number)
    const v = equatorialToEci({ raDeg: ra * 15, decDeg: dec })
    const { raDeg: l, decDeg: b } = eciToEquatorial(unrotate(v, galacticToEci))
    const dx = 0.18 / Math.max(0.125, Math.cos(b * deg))
    const around =
      (sample(l + dx, b) + sample(l - dx, b) + sample(l, b + 0.18) + sample(l, b - 0.18)) / 4
    residual.push(sample(l, b) - around)
  }
  const mean = residual.reduce((a, b) => a + b) / residual.length
  console.log(
    'HIP count, mean signed excess, largest excess (8-bit levels)',
    residual.length,
    mean,
    Math.max(...residual),
  )
  assert.equal(residual.length, 8870)
  assert(Math.abs(mean) < 1)
  assert(Math.max(...residual) < 40)
  console.log(
    'bytes',
    bytes.length,
    'sha256-' + createHash('sha256').update(bytes).digest('base64'),
  )
}

if (process.argv[2] === '--bake') {
  const bytes = bake(process.argv[3] ?? 'milkyway_2020_4k_gal.exr')
  validate(bytes)
  writeFileSync(output, bytes)
} else validate(readFileSync(output))
