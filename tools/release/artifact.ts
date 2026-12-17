import { createHash } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { deepStrictEqual } from 'node:assert'
import { mediaType } from './media.ts'

export const sha256 = (bytes: Uint8Array | string) =>
  createHash('sha256').update(bytes).digest('hex')
export interface FileRecord {
  path: string
  bytes: number
  type: string
  sha256: string
}
export interface Inventory {
  digest: string
  bytes: number
  files: FileRecord[]
}

export function inventory(root: string): Inventory {
  if (!lstatSync(root).isDirectory()) throw Error('Expected a real artifact directory')
  const files: FileRecord[] = []
  for (const item of readdirSync(root, { recursive: true, withFileTypes: true })) {
    const file = join(item.parentPath, item.name)
    const path = relative(root, file).split(sep).join('/')
    if (item.isDirectory() && path === 'assets') continue
    if (!item.isFile()) throw Error('Unexpected directory, symlink or special file: ' + path)
    const content = readFileSync(file)
    if (!content.length) throw Error('Empty file: ' + path)
    files.push({ path, bytes: content.length, type: mediaType(path), sha256: sha256(content) })
  }
  if (!files.length) throw Error('Empty artifact')
  files.sort((a, b) => (a.path < b.path ? -1 : 1))
  return {
    files,
    bytes: files.reduce((sum, f) => sum + f.bytes, 0),
    digest: sha256(JSON.stringify(files.map((f) => [f.path, f.bytes, f.sha256]))),
  }
}

export function unchanged(root: string, expected: Inventory) {
  deepStrictEqual(
    inventory(root),
    expected,
    'Candidate files or manifest changed during verification',
  )
}

export const guides = ['inspection', 'numerical-sky', 'recovery', 'trains']
const paths: Record<string, string> = {
  'emberwane.png': 'public/emberwane.png',
  'colour-LICENSE.txt': 'public/colour-LICENSE.txt',
}
for (const name of guides) paths[name + '.md'] = 'docs/' + name + '.md'
for (const file of ['catalog-hyg41.csv', 'lunar-surface.jpg', 'milky-way.bin'])
  paths[file] = 'src/assets/' + file
for (const name of ['open-prairie', 'mountain-valley']) {
  for (const suffix of ['4096.webp', '8192.webp', 'mask.png']) {
    const file = name + '-' + suffix
    paths[file] = 'src/assets/landscapes/' + file
  }
}
for (const kind of ['prairie', 'valley'])
  paths[kind + '-preview.png'] = 'src/assets/landscapes/' + kind + '-preview.png'
for (const subset of ['latin', 'latin-ext']) {
  const file = 'outfit-' + subset + '-wght-normal.woff2'
  paths[file] = 'node_modules/@fontsource-variable/outfit/files/' + file
}
const styles = [
  'index',
  'ConditionsPanel',
  'ChartReadings',
  'FlightInspector',
  'TrainInspector',
  'RecoveryInspector',
]
const modules = [
  ...styles,
  'physics.worker',
  'visibility.worker',
  'three-core',
  'three-webgl',
  'sky-names',
  'chartReadings',
  'optics',
  'recoveryPlot',
  'repeat-2',
]
const required = new Set([
  'index.html',
  ...Object.keys(paths),
  ...styles.map((x) => x + '.css'),
  ...modules.map((x) => x + '.js'),
])

export function entryLinks(html: string) {
  const resources: string[] = []
  for (const [, raw] of html.matchAll(
    /<(?:script|link)\b[^>]*?\s(?:src|href)\s*=\s*["']([^"']+)["']/gi,
  )) {
    const url = new URL(raw!, 'http://localhost')
    if (url.origin !== 'http://localhost') throw Error('External startup resource ' + url.origin)
    resources.push(url.pathname.slice(1))
  }
  if (
    !resources.includes('emberwane.png') ||
    !resources.some((f) => f.endsWith('.js')) ||
    !resources.some((f) => f.endsWith('.css'))
  )
    throw Error('Missing icon, entry script or stylesheet in HTML')
  return resources
}

// Review changes to the set of shipped assets separately from changing hashes.
export function checkDistribution(root: string, reference: Inventory) {
  const names = new Map<string, string>()
  const sources = new Map<string, string>()
  const checkLinks = new Set<string>()
  for (const file of reference.files) {
    const key = file.path.replace(/^assets\/(.+)-[\w-]{8}(\.[a-z0-9]+)$/, '$1$2')
    if (
      !required.has(key) ||
      names.has(key) ||
      (key === file.path) !== ['index.html', 'emberwane.png', 'colour-LICENSE.txt'].includes(key)
    )
      throw Error('Unreviewed or duplicate production file: ' + file.path)
    names.set(key, file.path)
    const source = paths[key]
    if (source) {
      if (sha256(readFileSync(source)) !== file.sha256)
        throw Error('Incorrect distributed bytes: ' + file.path)
    } else {
      const body = readFileSync(join(root, file.path), 'utf8')
      if (
        /sourceMappingURL=|\/@vite\/client|\/e2e\/fixtures\/|\/tools\/visual\/index\.html|Synthetic fixture|Southern Test Stream|PER\.1\.flight-holdout|physical-results\.json|traj_summary_monthly_|\/src\/main\.ts/.test(
          body,
        )
      )
        throw Error('Development or research content in ' + file.path)
      if (key === 'index.html' ? !body.startsWith('<!doctype html>') : /^\s*</.test(body))
        throw Error('Unexpected document type: ' + file.path)
      const code = body.replace(/\/\*[\s\S]*?\*\//g, '').trim()
      if (!code || (key.endsWith('.css') && !/\{[^{}]*:/.test(code)))
        throw Error('Empty stylesheet or module: ' + file.path)
      sources.set(file.path, body)
    }
  }
  const missing = [...required].filter((name) => !names.has(name))
  if (missing.length) throw Error('Missing required assets: ' + missing.join(', '))
  const available = new Set(names.values())
  function visit(path: string) {
    if (checkLinks.has(path)) return
    if (!available.has(path)) throw Error('Unresolved production reference: ' + path)
    checkLinks.add(path)
    const body = sources.get(path)
    if (!body) return
    if (path === 'index.html') {
      for (const url of entryLinks(body)) visit(url)
    }
    for (const ref of body.matchAll(/["'`(](?:\/?assets\/|\.\/)([\w./-]+\.[a-z0-9]+)["'`)?]/g))
      visit('assets/' + ref[1])
  }
  visit('index.html')
  for (const [logical, path] of names) {
    if (path.startsWith('assets/') && !checkLinks.has(path))
      throw Error('Unreferenced asset: ' + logical)
  }
  const js = [...sources.values()].join('\n')
  for (const marker of [
    'GEM.1.v1.837294.stream.2z03k8.1.11.0',
    'PER.1.v1.837294.stream.2ydbn2.-38.-4.1',
  ]) {
    if (!js.includes(marker)) throw Error('Missing reference event ' + marker)
  }
  return names
}
