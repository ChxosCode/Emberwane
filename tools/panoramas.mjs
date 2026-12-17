// Headless Chromium supplies the same offline PNG/WebP codecs as the generators.
// All input is local. No project server, astronomical model or GPU is needed.
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { createServer } from 'node:http'
import { basename } from 'node:path'
import { runnerImport } from 'vite'
import { chromium } from '@playwright/test'

const dir = 'src/assets/landscapes/'
const bake = process.argv.includes('--bake')
const verify = process.argv.includes('--verify')
if (bake && verify) throw Error('Choose either --bake or --verify')
// Use the shipped panoramas and the same registration as the renderer.
const {
  module: { landscapes },
} = await runnerImport('./src/landscapes/registry.ts')
const {
  module: { bearingU },
} = await runnerImport('./src/landscapes/projection.ts')
const {
  module: { maskFixture },
} = await runnerImport('./src/landscapes/maskFixture.ts')
const {
  module: { checkSilhouette },
} = await runnerImport('./tools/visual/panoramaChecks.ts')
const {
  module: { landscapeSources },
} = await runnerImport('./src/renderer/skyAssets.ts')
// Sample the same north-facing 158.4° × 22° view for both setup thumbnails.
const degreesPerSample = 22 / 400
const plans = Object.values(landscapes).map((scene) => {
  const { id, mask, projection, centerAzimuthDeg } = scene
  const {
    preview,
    panorama: [source, width, height],
    compact,
  } = landscapeSources[id]
  const { topDeg, bottomDeg } = projection
  if (
    mask.width !== width ||
    mask.height * (topDeg - bottomDeg) !== height * topDeg ||
    mask.height % 2 ||
    compact[1] * 2 !== width ||
    compact[2] * 2 !== height
  )
    throw Error('Display and mask samples do not align: ' + id)
  // Decode the registered mask independently of the browser. The same
  // fixture checks the SHA-256 digest, PNG format and physical sample grid.
  const terrain = maskFixture(id)
  const { openFraction, highestDeg } = terrain.stats
  const visible = Number((100 * openFraction).toFixed(1))
  const highest = Number(highestDeg.toFixed(2))
  if (visible !== scene.previewVisiblePercent || highest !== scene.previewHighestDeg)
    throw Error(`Stale setup measurements for ${id}. Measured ${visible}% open, ${highest}° high.`)
  const { gapColumns, minDifferenceDeg } = checkSilhouette(terrain, topDeg)
  console.log(
    id +
      ' · ' +
      gapColumns +
      ' gap columns · nearest 120° sectors differ by ' +
      minDifferenceDeg.toFixed(2) +
      '° on average',
  )
  const columns = Array.from({ length: 2880 }, (_, x) => {
    const u = bearingU(projection, (x + 0.5 - 1440) * degreesPerSample, centerAzimuthDeg)
    return Math.floor(u * width)
  })
  return {
    source: basename(source),
    width,
    height,
    projection,
    columns,
    preview: basename(preview),
  }
})
const browser = await chromium.launch({ args: ['--disable-gpu'] })
const server = createServer((req, res) => {
  const file = req.url.slice(1)
  if (!file) return res.end('<!doctype html>')
  if (!/^[a-z0-9-]+\.(png|webp)$/.test(file)) return res.writeHead(404).end()
  createReadStream(dir + file)
    .on('error', () => res.writeHead(404).end())
    .pipe(res)
})
try {
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  const page = await browser.newPage()
  page.on('console', (msg) => console.log(msg.text()))
  await page.goto('http://127.0.0.1:' + server.address().port + '/')
  await page.exposeFunction('output', async (name, uri) => {
    const data = Buffer.from(uri.split(',')[1], 'base64')
    if (verify) {
      if (!(await readFile(dir + name)).equals(data)) throw Error('Bake changed: ' + name)
    } else if (bake) await writeFile(dir + name, data)
    console.log(name, data.length, createHash('sha256').update(data).digest('hex'))
  })
  await page.evaluate(
    async ({ produce, plans, degreesPerSample }) => {
      function surface(width, height) {
        const c = document.createElement('canvas')
        c.width = width
        c.height = height
        return c.getContext('2d', { willReadFrequently: true })
      }
      async function load(name, width, height) {
        const img = new Image()
        img.src = name
        await img.decode()
        if (img.width !== width || img.height !== height)
          throw Error('Unexpected dimensions for ' + name)
        return img
      }
      // Downsample the crops in linear light weighted by coverage.
      function reduce(source) {
        const w = source.width / 2,
          h = source.height / 2
        const result = surface(w, h)
        const input = surface(w * 2, 128)
        const linear = Array.from({ length: 256 }, (_, i) =>
          i <= 10 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4,
        )
        const srgb = Array.from({ length: 65536 }, (_, i) =>
          Math.round(
            255 * (i < 206 ? (12.92 * i) / 65535 : 1.055 * (i / 65535) ** (1 / 2.4) - 0.055),
          ),
        )
        for (let y = 0; y < h; y += 64) {
          const rows = Math.min(64, h - y)
          input.clearRect(0, 0, w * 2, 128)
          input.drawImage(source, 0, -2 * y)
          const d = input.getImageData(0, 0, 2 * w, 2 * rows).data
          const dest = result.createImageData(w, rows)
          for (let k = 0; k < w * rows; k++) {
            const a = 8 * (k + Math.floor(k / w) * w),
              b = a + w * 8
            const sum = d[a + 3] + d[a + 7] + d[b + 3] + d[b + 7]
            if (!sum) continue
            dest.data[4 * k + 3] = sum / 4
            for (let c = 0; c < 3; c++) {
              const energy =
                linear[d[a + c]] * d[a + 3] +
                linear[d[a + 4 + c]] * d[a + 7] +
                linear[d[b + c]] * d[b + 3] +
                linear[d[b + 4 + c]] * d[b + 7]
              dest.data[4 * k + c] = srgb[Math.round((65535 * energy) / sum)]
            }
          }
          result.putImageData(dest, 0, y)
        }
        return result
      }
      if (produce) {
        for (const {
          preview: filename,
          source: name,
          width: w,
          height: h,
          columns,
          projection,
        } of plans) {
          const original = surface(w, h)
          original.drawImage(await load(name, w, h), 0, 0)
          const pixels = original.getImageData(0, 0, w, h).data
          const preview = surface(2880, 400)
          const p = preview.createImageData(2880, 400)
          for (let x = 0; x < 2880; x++) {
            const col = columns[x]
            for (let y = 0; y < 400; y++) {
              const altitude = 16.5 - (y + 0.5) * degreesPerSample
              const v = (projection.topDeg - altitude) / (projection.topDeg - projection.bottomDeg)
              const i = 4 * (col + w * Math.floor(v * h)),
                j = 4 * (x + y * 2880)
              if (v < 0 || v >= 1) continue
              for (let c = 0; c < 3; c++) p.data[j + c] = pixels[i + c] * 1.28
              p.data[j + 3] = pixels[i + 3]
            }
          }
          preview.putImageData(p, 0, 0)
          await window.output(
            filename,
            reduce(reduce(preview.canvas).canvas).canvas.toDataURL('image/png'),
          )
        }
      }
    },
    { produce: bake || verify, plans, degreesPerSample },
  )
  for (const { id, mask } of Object.values(landscapes)) {
    const { preview, panorama, compact } = landscapeSources[id]
    const files = [panorama, compact].map(([url, width, height]) => ({
      name: basename(url),
      width,
      height,
    }))
    for (const { name, width } of files) {
      const data = await readFile(dir + name)
      if (data.length > (width <= 4096 ? 1.5 : 5) * 2 ** 20)
        throw Error('Exceeded transfer budget: ' + name)
    }
    await page.evaluate(checkScene, {
      preview: basename(preview),
      files,
      mask: { ...mask, name: basename(mask.file) },
    })
  }
} finally {
  server.close()
  await browser.close()
}

// Executed inside the disposable browser. Check the shipped bytes after decoding,
// including lossless alpha at full size and 2 × 2 coverage for the compact tier.
async function checkScene({ preview, files, mask }) {
  async function pixels({ name, width, height }) {
    const img = new Image()
    img.src = name
    await img.decode()
    if (img.width !== width || img.height !== height) throw Error('Wrong size: ' + name)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(img, 0, 0)
    const bytes = ctx.getImageData(0, 0, width, height).data
    canvas.width = 0
    return bytes
  }
  await pixels({ name: preview, width: 720, height: 100 })
  const canonical = await pixels(mask)
  for (const file of files) {
    const { name, width, height } = file
    const mipMiB = (4 * width * height * 4) / 3 / 2 ** 20
    if (mipMiB > (width <= 4096 ? 25 : 100)) throw Error('Texture exceeds memory budget: ' + name)
    const data = await pixels(file)
    const scale = mask.width / width
    if (![1, 2].includes(scale)) throw Error('Unsupported scale: ' + name)
    const opacity = new Uint32Array(width),
      color = new Uint32Array(width)
    let maxDelta = 0
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4
        const other = x ? i - 4 : i + 4 * (width - 1)
        opacity[x] += Math.abs(data[i + 3] - data[other + 3])
        for (let c = 0; c < 3; c++) color[x] += Math.abs(data[i + c] - data[other + c])
        if (!y && data[i + 3]) throw Error('Clipped silhouette: ' + name)
        if (y * scale >= mask.height) {
          if (data[i + 3] !== 255) throw Error('Nonopaque ground at ' + [name, x, y])
          continue
        }
        const upper = 4 * (y * mask.width + x) * scale + 3,
          lower = upper + 4 * mask.width
        const expected =
          scale === 1
            ? canonical[upper]
            : (canonical[upper] + canonical[upper + 4] + canonical[lower] + canonical[lower + 4]) /
              4
        maxDelta = Math.max(maxDelta, Math.abs(expected - data[i + 3]))
      }
    }
    if (maxDelta > (scale === 1 ? 0 : 1))
      throw Error('Misregistered alpha: ' + name + ' max error ' + maxDelta)
    // Compare the join to the distribution of ordinary neighboring columns.
    const report = (differences, label) => {
      const join = differences[0]
      const p99 = differences.sort()[Math.floor(0.99 * width)]
      if (join > 1.25 * p99)
        throw Error('Outlier ' + label + ' seam: ' + name + ' ' + join + ' vs ' + p99)
      return label + ' ' + join + '/' + p99
    }
    console.log(
      name +
        ' · seam/p99 ' +
        report(opacity, 'alpha') +
        ' ' +
        report(color, 'RGB') +
        ' · max alpha error ' +
        maxDelta +
        ' · ' +
        mipMiB.toFixed(1) +
        ' MiB',
    )
  }
}
