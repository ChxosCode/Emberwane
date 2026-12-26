import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import { collectScience } from './qualityScience'
import { scienceSummary } from './scienceReport'

const { values } = parseArgs({ options: { out: { type: 'string' } } })
assert(values.out, 'Use --out <new folder>')
const out = resolve(values.out)
await mkdir(dirname(out), { recursive: true })
await mkdir(out)
const data = collectScience()
const summary = scienceSummary(data)
await writeFile(join(out, 'results.json'), JSON.stringify({ ...data, summary }, null, 2), {
  flag: 'wx',
})
console.log(summary)
