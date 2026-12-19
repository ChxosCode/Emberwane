// Run with node tools/generate-prairie.mjs. The browser is only the offline
// software rasterizer. Runtime rendering always uses the baked local assets.
import { chromium } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { crc32, deflateSync } from 'node:zlib'

// The white silhouette has three identical color channels. PNG color type 4
// preserves that shade and every alpha byte, including antialiased edges.
function maskPng(width, height, rgba) {
  if (rgba.length !== 4 * width * height) throw Error('Incomplete prairie mask')
  function chunk(type, data) {
    const bytes = Buffer.alloc(12 + data.length)
    bytes.writeUInt32BE(data.length)
    bytes.write(type, 4)
    data.copy(bytes, 8)
    bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4)
    return bytes
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 4
  const rows = Buffer.alloc((2 * width + 1) * height)
  for (let y = 0; y < height; y++) {
    let dest = y * (2 * width + 1) + 1 // Leave filter 0 at the start of each row.
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (rgba[i] !== rgba[i + 1] || rgba[i] !== rgba[i + 2]) throw Error('Expected grayscale mask')
      rows[dest++] = rgba[i]
      rows[dest++] = rgba[i + 3]
    }
  }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const verify = process.argv.includes('--verify')
const study = await readFile(new URL('./landscapes/prairie.png', import.meta.url))
const destination = new URL('../src/assets/landscapes/', import.meta.url)
if (!verify) await mkdir(destination, { recursive: true })
const browser = await chromium.launch({ args: ['--disable-gpu'] })
try {
  const page = await browser.newPage()
  await page.exposeFunction('save', async (name, data, width, height) => {
    const url = new URL(name, destination)
    const source = Buffer.from(data, 'base64')
    const bytes = name.endsWith('.png') ? maskPng(width, height, source) : source
    if (verify) {
      if (!(await readFile(url)).equals(bytes)) throw new Error('Bake differs for ' + name)
    } else await writeFile(url, bytes)
    console.log(name, bytes.byteLength)
  })
  await page.evaluate(async (painting) => {
    const width = 8192,
      height = 1638,
      level = 364
    const { sin, cos, PI, pow } = Math
    const surface = (w, h) => {
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      return canvas.getContext('2d', { willReadFrequently: true })
    }
    const ctx = surface(width, height)
    const save = (name, canvas) =>
      window.save(name, canvas.toDataURL('image/webp', 0.97).split(',')[1])
    let seed = 0x9cbad4ab
    function random() {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      return seed / 4294967296
    }
    const rand = (min, max) => min + (max - min) * random()
    // All terrain fields are periodic. Wind-driven blades wrap the seam as
    // well, keeping fine silhouettes continuous when the observer faces south.
    const wave = (x, n, phase = 0) => sin(x * ((2 * PI) / width) * n + phase)
    const blue = (light, green = 1, red = 1) =>
      'rgb(' +
      Math.round(light * 0.57 * red) +
      ',' +
      Math.round(light * 0.74 * green) +
      ',' +
      Math.round(light) +
      ')'
    function relief(x, freq, p) {
      return (
        wave(x, freq, p) +
        0.47 * wave(x, freq * 2 + 1, 0.8 + p) +
        0.23 * wave(x, freq * 4 + 3, 1.4 + p) +
        0.09 * wave(x, freq * 9 + 5, p / 2) +
        0.04 * wave(x, freq * 19 + 13, p) +
        0.015 * wave(x, freq * 37 - 1, p * 2)
      )
    }
    function hill(edge, light, change) {
      for (let x = 0; x < width; x++) {
        const y = edge(x),
          tint = light + change(x)
        const fade = ctx.createLinearGradient(0, y, 0, y + 57)
        fade.addColorStop(0, blue(tint))
        fade.addColorStop(0.6, blue(tint + 7))
        fade.addColorStop(1, blue(tint + 11))
        ctx.fillStyle = fade
        ctx.fillRect(x, y, 1, Math.ceil(height - y + 1))
      }
    }
    // A branching trunk with irregular wind-sheared leaf clusters. Using
    // tapered limbs leaves real openings in the canopy and the science mask.
    function tree(x, y, h, shade, spread = 1) {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(h * spread, h)
      const lean = rand(-0.1, 0.1)
      const paint = blue(shade)
      function branch(x, y, angle, len, r, depth) {
        const dx = sin(angle) * len,
          dy = -cos(angle) * len
        const ex = x + dx,
          ey = y + dy,
          bend = rand(-0.14, 0.14)
        const cx = x + dx * 0.57 + dy * bend,
          cy = y + dy * 0.57 - dx * bend
        ctx.strokeStyle = paint
        ctx.lineWidth = r
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.quadraticCurveTo(cx, cy, ex, ey)
        ctx.stroke()
        if (depth > 0) {
          const sign = random() < 0.5 ? -1 : 1
          branch(ex, ey, angle * 0.88 + rand(-0.3, 0.3), len * rand(0.55, 0.78), r * 0.7, depth - 1)
          for (let i = 0; i < 2; i++) {
            const f = i ? 0.58 : 0.8
            branch(
              x + dx * f + dy * bend * 0.4,
              y + dy * f - dx * bend * 0.4,
              angle * 0.92 + sign * (i ? -1 : 1) * rand(0.42, 1.11),
              len * rand(0.57, 0.82),
              r * 0.54,
              depth - 1,
            )
          }
        } else {
          for (let i = 0; i < 7; i++) {
            const radius = rand(0.009, 0.035),
              ox = rand(-0.062, 0.062),
              oy = rand(-0.037, 0.035)
            ctx.fillStyle = blue(shade + rand(-1.6, 2.5))
            ctx.beginPath()
            ctx.ellipse(ex + ox, ey + oy, radius, radius * rand(0.42, 1.3), angle, 0, 2 * PI)
            ctx.fill()
            if (h > 42) {
              for (let j = 0; j < 14; j++)
                ctx.fillRect(
                  ex + ox + rand(-0.05, 0.05),
                  ey + oy + rand(-0.041, 0.041),
                  rand(0.003, 0.014),
                  rand(0.003, 0.009),
                )
            }
          }
        }
      }
      ctx.lineCap = 'round'
      branch(0, 0, lean, 0.36, 0.047, h > 60 ? 5 : h > 20 ? 4 : 3)
      ctx.restore()
    }
    // Additional depth layers are painted over the roots.
    const distant = (x) =>
      level - 29 - 11 * relief(x, 5, 0.15) - 6 * relief(x, 8, 0.42) - 1.25 * relief(x, 124, 1)
    const middle = (x) => level - 13 + 10 * relief(x, 5, 0.94) - 2.2 * relief(x, 53, 1)
    const close = (x) => level - 4 + 10 * relief(x, 4, 1.42) + 2.5 * relief(x, 13, 2.7)
    const plain = (x) => level + 24 + 12 * relief(x, 3, 3) - 11 * relief(x, 6, 1.7)
    hill(distant, 61, (x) => 6 * relief(x, 4, 0.4))
    hill(middle, 45, (x) => 5 * relief(x, 6, 1.4))
    // Shrubs break up the silhouettes of the nearer folds.
    for (let i = 0; i < 1200; i++) {
      const x = rand(20, width - 20),
        patch = Math.max(0, relief(x, 12, 0.7))
      if (patch > 0.14) tree(x, middle(x) + 3, rand(2, 15) * patch, rand(33, 41))
    }
    hill(close, 30, (x) => 6 * relief(x, 6, 4.2))
    for (let i = 0; i < 580; i++) {
      const x = rand(65, width - 65),
        patch = Math.max(0, relief(x, 11, 2.7))
      if (patch > 0.24) tree(x, close(x) + 5, rand(5, 24) * patch, rand(17, 25))
    }
    // A lone bur oak west of the south opening, and a distant shelterbelt
    // facing north-west. No two sectors reuse a skyline.
    for (const [x, h, s] of [
      [349, 198, 1.1],
      [1037, 53, 0.81],
      [1140, 73, 1],
      [1167, 94, 1.1],
      [2120, 87, 0.8],
      [2194, 64, 0.68],
      [3529, 96, 1.19],
      [3629, 66, 0.91],
      [4511, 142, 1.15],
      [5127, 64, 0.87],
      [5890, 124, 0.91],
      [6725, 98, 0.74],
      [7260, 81, 0.86],
      [7415, 71, 1.05],
      [7460, 94, 0.94],
    ]) {
      tree(x, plain(x) + 5, h, rand(6, 12), s)
    }
    for (let i = 0; i < 58; i++) {
      const x = rand(2540, 3240)
      tree(
        x,
        plain(x) + 8,
        rand(30, 88) * (0.9 + 0.22 * wave(x, 24)),
        rand(11, 17),
        rand(0.65, 1.25),
      )
    }
    hill(plain, 15, (x) => 5 * relief(x, 9, 2))
    // Tufts of blue-stem grass. The apparent size and spacing increase with
    // depression angle, while the closer stems obscure the smaller ones.
    const curl = (x, y, dx, h, bend, w, c) => {
      ctx.fillStyle = c
      ctx.beginPath()
      ctx.moveTo(x - w, y)
      ctx.quadraticCurveTo(x + dx * 0.47 + bend - w * 0.5, y - h * 0.68, x + dx, y - h)
      ctx.quadraticCurveTo(x + dx * 0.47 + bend + w * 0.5, y - h * 0.68, x + w, y)
      ctx.closePath()
      ctx.fill()
    }
    function grasses(x, y, h, l, drift) {
      for (let i = 0; i < 13; i++) {
        const dx = h * (drift + rand(-0.48, 0.48)),
          len = h * rand(0.36, 1.02)
        const top = i > 9
        curl(
          x + rand(-0.09, 0.09) * h,
          y,
          dx,
          len,
          h * rand(-0.18, 0.18),
          rand(0.45, 1.35) + h * 0.009,
          blue(l * rand(0.34, top ? 1.75 : 1), 1.07, 1.08),
        )
      }
      if (h > 18 && random() < 0.18) {
        const dx = h * (drift + rand(-0.33, 0.25)),
          len = h * rand(1.25, 1.85),
          bend = h * rand(-0.16, 0.16)
        const tint = blue(l * rand(1.32, 2.5), 1.02, 1.38)
        curl(x, y, dx, len, bend, 0.54 + h * 0.005, tint)
        for (let i = 0; i < 14; i++) {
          const t = rand(0.81, 0.996),
            a = 1 - t
          const sx = x + 2 * t * a * (dx * 0.47 + bend) + t * t * dx
          const sy = y - len * (2 * t * a * 0.68 + t * t)
          curl(
            sx,
            sy,
            (dx / len + rand(-0.5, 0.5)) * h * 0.071,
            h * rand(0.015, 0.07),
            h * rand(-0.006, 0.006),
            0.45 + h * 0.004,
            tint,
          )
        }
      }
    }
    for (let row = 0; row < 250; row++) {
      const d = 23 * (pow(1.017, row) - 1)
      const baseSize = 7 + d * 0.23
      for (let x = 0; x < width;) {
        const ripple =
          wave(x, 19, 0.031 * d) * 0.45 +
          wave(x, 35, 0.042 * d) * 0.34 +
          wave(x, 47, 0.073 * d) * 0.2
        const drift = 0.27 * wave(x, 1, 0.74) + ripple * 0.12
        const h = baseSize * rand(0.51, 1.44) * (1 + 0.28 * ripple)
        const light =
          (d < 13 ? 17 : 12) *
          (0.86 + 0.28 * ripple + 0.16 * wave(x, 6, d * 0.015) + 0.18 * wave(x, 9, d * 0.08)) *
          rand(0.61, 1.47)
        const y = plain(x) + d + rand(-0.08, 0.08) * baseSize
        const drawSeed = seed
        grasses(x, y, h, light, drift)
        if (x < 2 * h || x > width - 2 * h) {
          seed = drawSeed
          grasses(x + (x < 2 * h ? width : -width), y, h, light, drift)
        }
        x += rand(0.14, 0.41) * Math.sqrt(baseSize) + 0.65
      }
    }
    // Keep the 7C procedural meadow, skyline and all branch openings as
    // the foundation. Extract coverage before painting any material color.
    const mask = surface(width, level)
    mask.drawImage(ctx.canvas, 0, 0)
    mask.globalCompositeOperation = 'source-in'
    mask.fillStyle = '#fff'
    mask.fillRect(0, 0, width, level)

    // Sample only the grass below the trees in the approved V11 painting.
    // The original camera, stars, oak and horizon never enter this texture.
    const image = new Image()
    image.src = 'data:image/png;base64,' + painting
    await image.decode()
    const w = image.naturalWidth,
      h = image.naturalHeight
    if (w !== 1586 || h !== 992) throw Error('Unexpected Open Prairie study dimensions')
    const paper = surface(w, h)
    paper.drawImage(image, 0, 0)
    const colors = paper.getImageData(0, 0, w, h).data
    const smooth = (a, b, v) => {
      const t = Math.max(0, Math.min(1, (v - a) / (b - a)))
      return t * t * (3 - 2 * t)
    }
    const mix = (a, b, t) => a + (b - a) * t
    const ink = new Float32Array(3)
    function addBrush(u, v, weight) {
      if (!weight) return
      const x = Math.max(0, Math.min(w - 2, u * w - 0.5))
      const y = Math.max(Math.ceil(0.59 * h), Math.min(h - 2, v * h - 0.5))
      const ix = Math.floor(x),
        iy = Math.floor(y)
      for (let c = 0; c < 3; c++) {
        const i = 4 * (iy * w + ix) + c,
          j = i + 4 * w
        const a = mix(colors[i], colors[i + 4], x - ix)
        const b = mix(colors[j], colors[j + 4], x - ix)
        ink[c] += mix(a, b, y - iy) * weight
      }
    }

    // Beyond the view in the study, continue the same brushwork with
    // overlapping, individually placed crops. Reverse the lean on the far
    // side of the observer. Wrap crop indices as well as the ground field.
    const cols = 16,
      dx = width / cols,
      dy = 256
    seed = 0x73ec011
    const crops = Array.from({ length: 1 + Math.ceil((height - level) / dy) }, () =>
      Array.from({ length: cols }, (_, col) => ({
        u: rand(0.23, 0.77),
        v: rand(0.73, 0.86),
        sx: (rand(0.42, 0.68) * (cos((2 * PI * col) / cols) < 0 ? -1 : 1)) / w,
        sy: rand(0.49, 0.67) / h,
        tone: rand(0.91, 1.08),
      })),
    )
    function extension(x, y, weight) {
      const i = Math.floor(x / dx),
        j = Math.floor(y / dy)
      const s = x / dx - i,
        t = y / dy - j
      for (let oy = 0; oy < 2; oy++)
        for (let ox = 0; ox < 2; ox++) {
          const crop = crops[j + oy][(i + ox) % cols]
          const fx = s - ox,
            fy = t - oy
          const blend =
            (1 - smooth(0.21, 0.79, Math.abs(fx))) * (1 - smooth(0.21, 0.79, Math.abs(fy)))
          addBrush(
            crop.u + fx * dx * crop.sx,
            crop.v + fy * dy * crop.sy,
            weight * crop.tone * blend,
          )
        }
    }

    // Inverse-project the V11 camera into the full-turn equirectangular
    // band (south at the wrap, 8° elevation, 72° vertical FOV, 1280×800).
    // The 7G.1 paint supplied display values after the 0.84 night response.
    const pitch = (8 * PI) / 180,
      focal = 0.5 / Math.tan((36 * PI) / 180),
      tint = [0.021, 0.024, 0.044],
      pixelsPerDegree = level / 16
    const lateral = Float64Array.from({ length: width }, (_, x) =>
      sin((2 * PI * (x + 0.5)) / width),
    )
    const forward = Float64Array.from({ length: width }, (_, x) =>
      cos((2 * PI * (x + 0.5)) / width),
    )
    const rim = Float64Array.from({ length: width }, (_, x) => plain(x))
    const raster = ctx.getImageData(0, 0, width, height)
    for (let y = 0; y < height; y++) {
      const rise = Math.tan(((level - y - 0.5) * PI) / (180 * pixelsPerDegree))
      const center =
        0.5 - (focal * (rise * cos(pitch) - sin(pitch))) / (cos(pitch) + rise * sin(pitch))
      if (center < 0.559) continue
      for (let x = 0; x < width; x++) {
        const i = 4 * (y * width + x)
        const depth = Math.max(0.001, cos(pitch) * forward[x] + rise * sin(pitch))
        const u = 0.5 + (focal * lateral[x]) / (1.6 * depth)
        const v = 0.5 - (focal * (rise * cos(pitch) - forward[x] * sin(pitch))) / depth
        const inside = forward[x] > 0 ? smooth(0, 0.04, Math.min(u, 1 - u, 1 - v)) : 0
        const screenY = mix(center, v, inside)
        // Separate the two distant folds behind the same dark oak.
        const folds =
          smooth(0.034, 0.079, (raster.data[i + 2] * 0.84) / 255) *
          smooth(0.559, 0.59, screenY) *
          (1 - smooth(0.589, 0.62, screenY))
        const close =
          y < level ? 0 : 0.82 * smooth(0.584, 0.716, screenY + 0.008 * inside * sin(17 * u))
        ink.fill(0)
        if (close) {
          addBrush(u, v, inside)
          if (inside < 1) extension(x, y - level, 1 - inside)
        }
        // Let the fine stems near the rim catch cool skylight. Fade this
        // broad lift locally with distance from the crest so it follows
        // the rolling horizon rather than tracing a fixed horizontal band.
        const below = (y - rim[x]) / pixelsPerDegree
        const rimLight = smooth(-0.2, 0.65, below) * (1 - smooth(2, 4.5, below))
        for (let c = 0; c < 3; c++) {
          const lifted = raster.data[i + c] + (tint[c] * folds * 255) / 0.84
          raster.data[i + c] = mix(lifted, ink[c] / 0.84, close) + (c + 2) * rimLight
        }
      }
    }
    ctx.putImageData(raster, 0, 0)
    const small = surface(width / 2, height / 2)
    small.drawImage(ctx.canvas, 0, 0, width / 2, height / 2)
    const rgba = mask.getImageData(0, 0, width, level).data
    await window.save('open-prairie-mask.png', new Uint8Array(rgba.buffer).toBase64(), width, level)
    await save('open-prairie-4096.webp', small.canvas)
    await save('open-prairie-8192.webp', ctx.canvas)
  }, study.toString('base64'))
} finally {
  await browser.close()
}
