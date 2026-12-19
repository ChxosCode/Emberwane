// Production panorama bake. A cylindrical band holds the entire turn.
// Only the two WebP tiers and the canonical sky mask ship to the browser.
import { chromium } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { maskPng } from './landscapes/mask-png.mjs'

const verify = process.argv.includes('--verify')
const destination = new URL('../src/assets/landscapes/', import.meta.url)
const sources = [
  ['../src/landscapes/fixtures/ridgeline-v1.png', 2172, 724],
  ['landscapes/valley.png', 1586, 992],
  ['landscapes/west.png', 2172, 724],
  ['landscapes/north.png', 2172, 724],
  ['landscapes/firs.png', 1983, 793],
]
const plates = await Promise.all(
  sources.map(async ([path, width, height]) => {
    // The angular scales and crown crop bounds refer to these source pixels.
    const bytes = await readFile(new URL(path, import.meta.url))
    if (bytes.readUInt32BE(16) !== width || bytes.readUInt32BE(20) !== height)
      throw Error('Unexpected source size for ' + path)
    return 'data:image/png;base64,' + bytes.toString('base64')
  }),
)
const browser = await chromium.launch({ args: ['--disable-gpu'] })
try {
  const page = await browser.newPage()
  await page.exposeFunction('save', async (name, data, width, height) => {
    const file = new URL(name, destination)
    const source = Buffer.from(data, 'base64')
    const bytes = name.endsWith('.png') ? maskPng(width, height, source) : source
    if (verify) {
      if (!(await readFile(file)).equals(bytes)) throw Error('Bake differs for ' + name)
    } else await writeFile(file, bytes)
    console.log(name, bytes.length, createHash('sha256').update(bytes).digest('hex'))
  })
  await page.evaluate(paint, plates)
} finally {
  await browser.close()
}

async function paint(plates) {
  const width = 8192,
    height = 2040,
    horizon = 816
  const rad = Math.PI / 180
  const { sin, cos, min, max, floor, abs } = Math
  const mix = (a, b, f) => a + (b - a) * f
  function ramp(lo, hi, v) {
    const t = min(1, max(0, (v - lo) / (hi - lo)))
    return t * t * (3 - 2 * t)
  }
  function surface(w, h) {
    const el = document.createElement('canvas')
    el.width = w
    el.height = h
    return el.getContext('2d', { willReadFrequently: true })
  }
  async function plate(src) {
    const image = new Image()
    image.src = src
    await image.decode()
    const w = image.width,
      h = image.height
    const ctx = surface(w, h)
    ctx.drawImage(image, 0, 0)
    const data = ctx.getImageData(0, 0, w, h).data
    // Filter in premultiplied space so transparent fringes don't darken
    // the fine branches. Return a straight color for the WebP encoder.
    return (out, u, v) => {
      const x = min(w - 1, max(0, u * w - 0.5)),
        y = min(h - 1, max(0, v * h - 0.5))
      const left = floor(x),
        top = floor(y)
      const dx = x - left,
        dy = y - top
      const i = (top * w + left) * 4,
        j = left === w - 1 ? i : i + 4
      const step = top === h - 1 ? 0 : w * 4
      const a = (1 - dx) * (1 - dy) * data[i + 3],
        b = dx * (1 - dy) * data[j + 3]
      const c = (1 - dx) * dy * data[i + step + 3],
        d = dx * dy * data[j + step + 3]
      const sum = a + b + c + d
      // Remove the tiny alpha residue of a nominally transparent sky.
      out[3] = sum < 5 ? 0 : sum >= 248 ? 1 : sum / 255
      for (let k = 0; k < 3; k++) {
        out[k] =
          sum < 5
            ? 0
            : (data[i + k] * a +
                data[j + k] * b +
                data[i + step + k] * c +
                data[j + step + k] * d) /
              sum
      }
    }
  }
  const [original, painted, west, north, firs] = await Promise.all(plates.map(plate))
  const ctx = surface(width, height)
  const image = ctx.createImageData(width, height)
  const color = new Float64Array(4),
    other = new Float64Array(4),
    paper = new Float64Array(4),
    ground = new Float64Array(4)
  // Turn the approved V13 painting into a material. The V13 camera is
  // pitched up 14° at azimuth 120°, with a 72° vertical field. At that
  // instant the Sun is 3.497° below the horizon and the Moon has set.
  const tilt = 14 * rad,
    focal = 0.5 / Math.tan(36 * rad)
  const sunY = sin(-3.49731 * rad),
    day = ramp(-0.1, 0.24, sunY)
  const twilight = ramp(-0.3, -0.035, sunY) * (1 - day)
  const night = 0.84 * (1 + twilight) * (1 - day)
  function dawn(rgb, k) {
    const canopy = 1 - ramp(0.015 * 255, 0.074 * 255, rgb[2])
    const haze = [0.21, 0.29, 0.35][k] * 255 * ramp(0, 0.22 * 255, rgb[2])
    const lit = mix(
      rgb[k] * 0.84 * 1.58 + haze,
      [0.042, 0.073, 0.061][k] * 255 + 2.1 * 0.84 * rgb[k],
      canopy,
    )
    return rgb[k] * night + day * lit
  }
  const studyUV = new Float64Array(2)
  function southeast(a, alt) {
    // The archived panorama supplied a non-linear vertical scale. Undo
    // it once at bake time. The runtime always uses the full-turn band.
    const u = (a - 60) / 120
    const scale = 1.48 - 0.25 * ramp(0.28, 0.46, abs(u - 0.5))
    const v = 0.638 - alt * rad * scale
    original(color, u, v)
    const z = alt * rad,
      t = (a - 120) * rad
    const forward = cos(z) * cos(t)
    const depth = cos(tilt) * forward + sin(tilt) * sin(z)
    const x = 0.5 + (focal * cos(z) * sin(t)) / (1.6 * depth)
    const y = 0.5 - (focal * (cos(tilt) * sin(z) - sin(tilt) * forward)) / depth
    studyUV[0] = x
    studyUV[1] = y
    const frame = ramp(0.002, 0.038, min(x, 1 - x))
    if (frame > 0 && y < 0.84 && color[3] > 0) {
      painted(paper, x, y)
      // Accept only cool stone on actual mountains, never the warm
      // painted sky on a crest or in the gaps of the original pines.
      const rock =
        0.94 *
        frame *
        ramp(0.016 * 255, 0.093 * 255, paper[2] - paper[0]) *
        ramp(0.038 * 255, 0.15 * 255, dawn(color, 2))
      const base = [dawn(color, 0), dawn(color, 1), dawn(color, 2)]
      for (let k = 0; k < 3; k++)
        color[k] += ((paper[k] - base[k]) * rock) / (night + 1.58 * 0.84 * day)
    }
    return frame * ramp(0.733, 0.825, y)
  }
  function range(out, sample, u, v, gain) {
    sample(out, u, v)
    for (let k = 0; k < 3; k++) out[k] *= gain
  }
  // Join overlapping strips in sheltered stands. Taper each end down
  // behind the neighboring slope. Use the union of the silhouettes so
  // neither a transparent slot nor a ghost treetop can cross the sky.
  function join(t) {
    const a = color[3],
      b = other[3]
    const coverage = a + b - a * b
    if (coverage > 0) {
      const f = (b * (1 - a + a * t)) / coverage
      for (let k = 0; k < 3; k++) color[k] = mix(color[k], other[k], f)
    }
    color[3] = coverage
  }
  // The outer conifers of the old strip were cut at both ends.
  // Join on low points between crowns and place intact stands across
  // the joins, including one across the texture wrap at true south.
  // The two outside crowns curl left in the source painting. Measure their
  // spines in atlas pixels and register each leader above its own trunk.
  // The correction fades to zero before the lower branches and adjacent
  // trees. Use the same lookup for color and coverage, including at south.
  const stands = [
    {
      bearing: 65.7,
      height: 24,
      depth: 9,
      crop: [0, 577],
      tip: 120,
      column: (offset) => 289 + offset * 28,
      spine: { trunk: 307, apex: 237, base: 330, power: 2.65 },
    },
    {
      bearing: 180.28,
      height: 27,
      depth: 8,
      crop: [588, 1340],
      tip: 50,
      // The western saplings cover the cut end of the old strip. Transition
      // smoothly to a single scale across the trunk at the south seam.
      column: (offset) => 1035 + offset * mix(24, 32, ramp(-9, 0, offset)),
    },
    {
      bearing: 299,
      height: 18,
      depth: 8,
      crop: [1358, 1983],
      tip: 216,
      column: (offset) => 1764 + offset * 25,
      spine: { trunk: 1802, apex: 1680, base: 432, power: 2.6 },
    },
  ]
  function sampleStand(stand, x, alt) {
    const { crop, height, depth, tip, spine } = stand
    let y = 742 - ((alt + depth) * (742 - tip)) / (height + depth)
    if (spine && y < spine.base) {
      const { trunk, apex, base, power } = spine
      const dx = x - trunk
      // Follow the slope of the leader so its boughs don't shear sideways.
      const slope = (power * (trunk - apex)) / (base - tip)
      const t = min(1, (base - y) / (base - tip))
      y -= 0.4 * slope * t ** (power - 1) * dx * (1 - ramp(42, 92, abs(dx)))
      const bend = (trunk - apex) * min(1, (base - y) / (base - tip)) ** power
      // Widen the sampling window with the offset so its edges stay monotonic.
      x -= bend * (1 - ramp(55, 95 + 2 * bend, abs(dx)))
    }
    if (x < crop[0] || x >= crop[1] || y < 0 || y >= 742) return
    range(other, firs, x / 1983, y / 793, 0.34)
    other[3] *= ramp(-depth, -depth + 2, alt)
    join(1)
  }
  function western(out, az, alt) {
    const u = 0.068 + (az - 164) * 0.00615
    const y = 535 - 115 * (1 - ramp(164, 187, az)) - 93 * ramp(280, 302, az)
    range(out, west, u, (y - alt * 18) / 724, 0.56)
  }
  function northern(out, az, alt) {
    const u = 0.152 + (az - 284) * 0.0054
    const y = 495 - 68 * ramp(404, 432, az) - 125 * (1 - ramp(284, 305, az))
    range(out, north, u, (y - alt * 18) / 724, 0.43)
  }
  for (let x = 0; x < width; x++) {
    // Use 48°…408° internally so the southern stand stays continuous
    // across both edges of the output image. North is at column 4096.
    const a = 48 + ((132 + (360 * (x + 0.5)) / width) % 360)
    const angle = a * rad
    const stand = stands.find(({ bearing }) => abs(a - bearing) < 20)
    const column = stand?.column(a - stand.bearing)
    for (let y = 0; y < height; y++) {
      const alt = ((horizon - y - 0.5) * 36) / horizon
      const i = 4 * (y * width + x)
      let frame = 0
      if (a >= 69.9 && a < 171.2) {
        frame = southeast(a, alt)
        if (a > 164) {
          western(other, a, alt)
          join(ramp(165, 171.2, a))
        } else if (a < 72) {
          northern(other, a + 360, alt)
          join(1 - ramp(69.9, 72, a))
        }
      } else if (a >= 171.2 && a < 302) {
        western(color, a, alt)
        if (a > 284) {
          northern(other, a, alt)
          join(ramp(284, 302, a))
        }
      } else {
        northern(color, a < 70 ? a + 360 : a, alt)
      }
      if (stand) {
        sampleStand(stand, column, alt)
        // Carry the shaded stand down to the meadow. Light on the more
        // distant slope must not be visible through the foot of a trunk.
        const undergrowth =
          (1 - ramp(6, 13, abs(a - stand.bearing + 1.5))) *
          ramp(0.35, 3.05, -alt + 0.32 * sin(29 * angle))
        for (let k = 0; k < 3; k++) color[k] *= 1 - 0.85 * undergrowth
      }
      // Carry the fine shadow marks all the way down to the widest
      // ground view. Only the opaque lower meadow of the painting is used.
      const floorWeight = ramp(6, 16, -alt)
      if (floorWeight > 0 || frame > 0) {
        // Crossfade colors in overlapping areas. Interpolating coordinates
        // here would stretch individual blades across the camera boundary.
        let center = 0
        if (frame > 0) {
          center = frame * (1 - ramp(0.975, 1, studyUV[1]))
          if (center > 0) painted(paper, studyUV[0], studyUV[1])
        }
        const tile = (a / 60 + 0.07 * sin(5 * angle) + 0.001 * alt + 1) % 1
        const yGround =
          0.807 +
          0.157 * ramp(4, 60, -alt) +
          0.019 * sin(7 * angle + 0.021 * alt) +
          0.011 * sin(13 * angle - 0.05 * alt)
        painted(ground, 0.21 + 0.72 * tile, yGround)
        if (tile > 0.75) {
          painted(other, 0.21 + 0.72 * (tile - 1), yGround)
          for (let k = 0; k < 3; k++) ground[k] = mix(ground[k], other[k], ramp(0.75, 1, tile))
        }
        for (let k = 0; k < 3; k++) {
          const value = mix(color[k], ground[k] / night, 0.87 * floorWeight)
          color[k] = mix(value, mix(color[k], paper[k] / night, 0.87), center)
        }
      }
      image.data[i + 3] = y >= horizon ? 255 : color[3] * 255
      for (let k = 0; k < 3; k++) image.data[i + k] = color[k]
    }
  }
  ctx.putImageData(image, 0, 0)
  const mask = surface(width, horizon)
  mask.drawImage(ctx.canvas, 0, 0)
  mask.globalCompositeOperation = 'source-in'
  mask.fillStyle = 'white'
  mask.fillRect(0, 0, width, horizon)
  const small = surface(width / 2, height / 2)
  small.drawImage(ctx.canvas, 0, 0, width / 2, height / 2)
  const rgba = mask.getImageData(0, 0, width, horizon).data
  await window.save(
    'mountain-valley-mask.png',
    new Uint8Array(rgba.buffer).toBase64(),
    width,
    horizon,
  )
  const webp = (canvas) => canvas.toDataURL('image/webp', 0.98).split(',')[1]
  await window.save('mountain-valley-4096.webp', webp(small.canvas))
  await window.save('mountain-valley-8192.webp', webp(ctx.canvas))
}
