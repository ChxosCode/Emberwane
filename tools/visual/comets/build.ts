// Bake once. The resulting file opens directly from disk, with no live calculations,
// remote image loads or runtime ephemeris calls.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { runnerImport } from 'vite'
import { draw } from './drawing.ts'
import { book } from './book.ts'
import type { FieldDrawing, Point, Field } from './geometry'

const { values } = parseArgs({
  options: { out: { type: 'string', default: 'release-evidence/comet-study' } },
})
const output = resolve(values.out)
await mkdir(output, { recursive: true })
const { module: geometry } = await runnerImport<typeof import('./geometry')>(
  './tools/visual/comets/geometry.ts',
  { configFile: false },
)
const data = await readFile('src/assets/catalog-hyg41.csv', 'utf8')
const sources = data
  .trim()
  .split(/\r?\n/)
  .filter((line) => /^\d+,/.test(line))
  .map((line) => {
    const [, ra, dec, mag, bv] = line.split(',')
    return {
      ra: Number(ra) * 15,
      dec: Number(dec),
      magnitude: Number(mag),
      color: bv ? Number(bv) : 0.5,
    }
  })
if (sources.length !== 8870) throw Error('Expected Emberwane’s HYG 4.1 subset')
const browser = await chromium.launch()
const plates: { field: FieldDrawing; file: string; uri: string }[] = []
try {
  const page = await browser.newPage()
  await page.context().setOffline(true)
  for (const id of geometry.ids) {
    const fields: Field[] = id === 'N4' || id === 'H1' || id === 'M2' ? [32, 72, 12] : [32]
    for (const degrees of fields) {
      const { star, ...field } = geometry.plate(id, degrees)
      const check = field.checks
      if (
        check.azError > 0.01 ||
        check.altError > 0.01 ||
        check.elongationError > 0.02 ||
        check.sunAxisError > 0.1
      )
        throw Error('Geometry check failed for ' + id)
      const stars: Point[] = []
      for (const body of sources) {
        const q = star(body.ra, body.dec)
        if (q && q.u >= 0 && q.u < 1 && q.v >= 0 && q.v < 1)
          stars.push({ ...q, magnitude: body.magnitude, color: body.color })
      }
      const uri = await page.evaluate(draw, { field, stars })
      if (!uri.startsWith('data:image/webp;base64,')) throw Error('WebP required')
      const file = id + '-' + degrees + '.webp'
      await writeFile(join(output, file), Buffer.from(uri.split(',')[1]!, 'base64'))
      plates.push({ field, file, uri })
    }
  }
} finally {
  await browser.close()
}
const report = plates.map(({ field, file }) => ({ ...geometry.sightline(field), file }))
await writeFile(join(output, 'sightlines.json'), JSON.stringify(report, null, 2) + '\n')
const html = book(
  plates,
  await readFile(join(import.meta.dirname, 'book.css'), 'utf8'),
  await readFile(join(import.meta.dirname, 'reader.js'), 'utf8'),
)
await writeFile(join(output, 'Comets.html'), html)
console.log(
  geometry.ids.length +
    ' Horizons samples · ' +
    plates.length +
    ' original illustrations · ' +
    join(output, 'Comets.html'),
)
