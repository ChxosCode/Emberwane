// Compare the two registered 7G.1 proof views against a live desktop baseline.
// Pixel decoding runs in a disposable browser. Keep every PNG byte-for-byte.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from '@playwright/test'

const {
  values: { source, baseline, out },
} = parseArgs({
  options: {
    source: { type: 'string', default: 'visual-baselines/7g1' },
    baseline: { type: 'string' },
    out: { type: 'string' },
  },
})
if (!baseline || !out)
  throw Error(
    'Use --baseline <desktop capture directory> --out <new directory> [--source <7G.1 directory>]',
  )
const proofs = JSON.parse(await readFile(join(source, 'proofs.json'), 'utf8'))
const manifest = JSON.parse(await readFile(join(baseline, 'manifest.json'), 'utf8'))
assert.equal(manifest.kind, 'live', 'Use npm run baseline -- --stills')
assert.equal(manifest.profile, 'desktop')
assert.equal(manifest.dpr, 1)

const assets = new Map()
async function retain(directory, file, sha256, destination = file) {
  const bytes = await readFile(join(directory, file))
  assert.equal(
    createHash('sha256').update(bytes).digest('hex'),
    sha256,
    'Image digest differs for ' + file,
  )
  assets.set(destination, bytes)
  return bytes.toString('base64')
}

// The portable 7G.1 gallery may lack the working copy's coverage masks.
// In that case measure only the part below the geometric horizon, and
// report the different sampling area. Never infer a mask from RGB.
async function coverage(scene) {
  try {
    return (await readFile(join(source, 'sources', 'mask-' + scene + '.png'))).toString('base64')
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
    return null
  }
}

async function measure({ png, mask, proof }) {
  const { width, height, framing } = proof
  async function rgba(encoded) {
    const image = new Image()
    image.src = 'data:image/png;base64,' + encoded
    await image.decode()
    if (image.width !== width || image.height !== height)
      throw Error('Wrong size in ' + proof.scene)
    const ctx = new OffscreenCanvas(width, height).getContext('2d')
    ctx.drawImage(image, 0, 0)
    return ctx.getImageData(0, 0, width, height).data
  }
  const alpha = mask ? await rgba(mask) : null
  const approved = await rgba(png['7g'])
  const rad = Math.PI / 180
  const horizon =
    (height / 2) * (1 + Math.tan(framing.altitude * rad) / Math.tan((framing.fov * rad) / 2))
  // Stay inside the upper central sky, clear of even the tallest outer trees.
  const sky = { x: width / 4, y: 0, width: width / 2, height: height / 5 }
  let terrainPixels = 0
  const differences = {}
  for (const version of ['7c', '7f', 'live']) {
    const frame = await rgba(png[version])
    let skyChanged = 0,
      changedInApprovedOpenings = 0,
      sum = 0,
      count = 0
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4
        const difference =
          Math.abs(approved[i] - frame[i]) +
          Math.abs(approved[i + 1] - frame[i + 1]) +
          Math.abs(approved[i + 2] - frame[i + 2])
        if (y < sky.height && x >= sky.x && x < sky.x + sky.width && difference) skyChanged++
        if (alpha ? alpha[i] > 0 : y + 0.5 >= horizon) {
          sum += difference
          count++
        } else if (alpha && difference) changedInApprovedOpenings++
      }
    if (!count || (alpha && count !== width * height - proof.comparisonWithOriginal.skyPixels))
      throw Error('Wrong coverage in ' + proof.scene)
    terrainPixels = count
    differences[version] = {
      skyChanged,
      // A different skyline can change pixels that were clear in the study.
      changedInApprovedOpenings: alpha ? changedInApprovedOpenings : null,
      terrainRgbMae: sum / (3 * count),
    }
  }
  return {
    sky,
    terrainArea: alpha ? '7G.1 coverage above zero' : 'below geometric horizon',
    terrainPixels,
    differences,
  }
}

const comparisons = {}
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  for (const [subject, id, terrain] of [
    ['valley', 'V13', 'mountain-valley'],
    ['prairie', 'V11', 'open-prairie'],
  ]) {
    const proof = proofs.find((p) => p.subject === subject && p.scene === id)
    const result = manifest.results.find((r) => r.scene.id === id)
    const frame = result?.images.find((f) => f.file === id + '.png')
    assert(proof && frame, 'Missing registered ' + id + ' view')
    const { scene, settings } = result
    assert.equal(frame.terrain, terrain)
    assert.equal(frame.quality, 'high')
    assert.equal(settings.model, null)
    assert.equal(frame.enhanced, false)
    assert.equal(frame.trainEnabled, false)
    assert(!settings.grassMotion && !frame.grassMotion, 'Disable grass motion for review')
    assert.equal(frame.moonlight, proof.conditions.moonlight)
    assert.equal(Date.parse(scene.epoch), Date.parse(proof.when))
    assert.equal(settings.targetMs, frame.utcMs)
    assert.equal(frame.utcMs, Date.parse(proof.when))
    assert.equal(frame.skyUtcMs, Math.floor(frame.utcMs / 1000) * 1000)
    assert.deepEqual(scene.view, proof.framing)
    assert.deepEqual(frame.view, proof.framing)
    assert.deepEqual([frame.width, frame.height], [proof.width, proof.height])
    assert.deepEqual(settings.site, proof.site)
    assert.deepEqual(settings.conditions, proof.conditions)
    assert.deepEqual(settings.stars, proof.stars)
    assert.deepEqual(settings.lens, proof.appearance)
    const png = {}
    for (const version of ['7c', '7f', '7g'])
      png[version] = await retain(source, subject + '-' + version + '.png', proof.sha256[version])
    png.live = await retain(baseline, frame.file, frame.sha256, subject + '-live.png')
    const details = await page.evaluate(measure, { png, mask: await coverage(id), proof })
    for (const [version, m] of Object.entries(details.differences))
      assert.equal(m.skyChanged, 0, id + ' upper sky differs for ' + version)
    comparisons[subject] = {
      scene: id,
      when: proof.when,
      framing: proof.framing,
      site: proof.site,
      width: proof.width,
      height: proof.height,
      conditions: proof.conditions,
      stars: proof.stars,
      lens: proof.appearance,
      appearanceRevision: frame.appearanceRevision,
      obstructionRevision: frame.obstructionRevision,
      sha256: { ...proof.sha256, live: frame.sha256 },
      ...details,
    }
    console.log(id, details)
  }
} finally {
  await browser.close()
}

const extras = []
for (const [key, label] of [
  ['V12', 'Valley at night'],
  ['V13-az0', 'Dawn · North'],
  ['V13-az240', 'Dawn · Southwest'],
  ['V15', 'Fireball flash'],
  ['V11-day', 'Prairie by day'],
  ['V12-day', 'Valley by day'],
]) {
  const file = key + '.png'
  const frame = manifest.results.flatMap((r) => r.images).find((f) => f.file === file)
  if (!frame) continue
  await retain(baseline, file, frame.sha256)
  extras.push({ file, label })
}
const template = await readFile(new URL('./landscape-review.html', import.meta.url), 'utf8')
const data = JSON.stringify({ comparisons, extras }).replaceAll('<', '\\u003c')
await mkdir(dirname(out), { recursive: true })
await mkdir(out)
for (const [name, bytes] of assets) await writeFile(join(out, name), bytes)
await writeFile(join(out, 'measurements.json'), JSON.stringify(comparisons, null, 2) + '\n')
await writeFile(
  join(out, 'index.html'),
  template.replace('/*LANDSCAPES*/', () => data),
)
console.log('Landscape review', join(out, 'index.html'))
