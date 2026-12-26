import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const { values } = parseArgs({ options: { out: { type: 'string' } } })
assert(values.out, 'Use --out <fresh directory>')
const out = resolve(values.out)
// Select the same scene registry as the D.1 browser entry before import.
Object.defineProperty(globalThis, 'location', {
  value: { search: '?phase=d1' },
  configurable: true,
})
const { directEvidence } = await import('./directEvidence')
const data = directEvidence(await readFile('src/assets/catalog-hyg41.csv', 'utf8'))
await mkdir(dirname(out), { recursive: true })
await mkdir(out)
await writeFile(join(out, 'results.json'), JSON.stringify(data, null, 2), { flag: 'wx' })
console.log(data.summary)
