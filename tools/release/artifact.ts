import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs'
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

// Match the public directory, including its trailing slash, exactly. URL
// parsing would otherwise silently normalize dot segments or backslashes.
export function validateBase(base: string): string {
  if (!/^\/(?:[\w-]+(?:\.[\w-]+)*\/)*$/.test(base)) throw Error('Invalid public base: ' + base)
  return base
}

export const publicFiles: ReadonlySet<string> = new Set([
  'emberwane.png',
  'colour-LICENSE.txt',
  'THIRD_PARTY_NOTICES.txt',
  'licenses/Apache-2.0.txt',
  'licenses/CC-BY-4.0.txt',
  'licenses/CC-BY-SA-4.0.txt',
  'licenses/MPL-2.0.txt',
  'licenses/OFL-1.1.txt',
  'licenses/astronomy-engine-MIT.txt',
  'licenses/npm-dependencies.txt',
  'licenses/oxlint-MIT.txt',
  'licenses/rolldown-MIT.txt',
  'licenses/rolldown-THIRD-PARTY-LICENSE.txt',
])

export function inventory(root: string): Inventory {
  if (!lstatSync(root).isDirectory()) throw Error('Expected a real artifact directory')
  const files: FileRecord[] = []
  for (const item of readdirSync(root, { recursive: true, withFileTypes: true })) {
    const file = join(item.parentPath, item.name)
    const path = relative(root, file).split(sep).join('/')
    if (item.isDirectory() && (path === 'assets' || path === 'licenses')) continue
    if (!item.isFile()) throw Error('Unexpected directory, symlink or special file: ' + path)
    if (path.startsWith('licenses/') && !publicFiles.has(path))
      throw Error('Unreviewed license file: ' + path)
    const content = readFileSync(file)
    if (!content.length || (path.endsWith('.txt') && !content.toString('utf8').trim()))
      throw Error('Empty file: ' + path)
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

// Pin the visitor download contract independently of the app's guide selector.
// The repository's longer technical documents never enter the distribution.
export const guideTitles = {
  observation: 'Observing the sky',
  flight: 'Inspecting a meteor',
  train: 'Following a persistent train',
  recovery: 'Studying observer recovery',
} as const
export type GuideName = keyof typeof guideTitles
export const guides = Object.keys(guideTitles) as GuideName[]
export const guideSource = (name: GuideName) => 'docs/guides/' + name + '.md'

const paths: Record<string, string> = {}
for (const path of publicFiles) paths[path] = 'public/' + path
for (const name of guides) paths[name + '.md'] = guideSource(name)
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
  // Shared controls ship with the registry.
  'registry',
  // Shared chart presentation and study interpretations load with inspection.
  'studyInterpretation',
  'FlightInspector',
  'TrainInspector',
  'RecoveryInspector',
  // Local scenario controls and storage load only on request.
  'ScenarioLibrary',
]
const modules = [
  ...styles,
  // The private reader and reconstruction code load on demand.
  'workspace',
  'workspaceRestore',
  'physics.worker',
  'visibility.worker',
  'three-core',
  'three-webgl',
  'sky-names',
  // Flight and Recovery share calculation announcements and chart data.
  'calculationNotice',
  // Shared solver inputs, observation optics and study calculations.
  'science',
]
const sharedFiles = new Set([
  'index.html',
  ...Object.keys(paths),
  ...styles.map((x) => x + '.css'),
  ...modules.map((x) => x + '.js'),
])

function localResource(raw: string, base: string, directory: string) {
  const path = raw.split(/[?#]/, 1)[0]!
  // Built filenames are plain ASCII. Reject ambiguous separators, encoded
  // paths, traversal and external origins before resolving any reference.
  if (!/^(?:\.?\/)?[\w-][\w.-]*(?:\/[\w-][\w.-]*)*$/.test(path))
    throw Error('Invalid production resource: ' + raw)
  if (!path.startsWith('/')) return directory + path.replace(/^\.\//, '')
  if (!path.startsWith(base)) throw Error('Resource outside public base: ' + raw)
  return path.slice(base.length)
}

export function entryLinks(html: string, base = '/') {
  validateBase(base)
  if (/<base\b/i.test(html)) throw Error('Unexpected base element in production HTML')
  const resources: string[] = []
  for (const [, raw] of html.matchAll(
    /<(?:script|link)\b[^>]*?\s(?:src|href)\s*=\s*["']([^"']+)["']/gi,
  )) {
    resources.push(localResource(raw!, base, ''))
  }
  if (
    !resources.includes('emberwane.png') ||
    !resources.some((f) => f.endsWith('.js')) ||
    !resources.some((f) => f.endsWith('.css'))
  )
    throw Error('Missing icon, entry script or stylesheet in HTML')
  return resources
}

// Vite emits base-relative preload table entries, module-relative imports,
// and absolute paths for workers, fonts, guides and astronomical assets.
export function bundleLinks(body: string, base = '/') {
  validateBase(base)
  const resources: string[] = []
  for (const match of body.matchAll(
    /\burl\(\s*["']?([^\s"'()]+)["']?\s*\)|["'`]((?:https?:\/\/|\/|\.\.?\/|assets\/)[\w./%:\\-]+\.[a-z0-9]+(?:[?#][^"'`()\s]*)?)["'`]/g,
  )) {
    const css = match[1] !== undefined
    const raw = match[1] ?? match[2]!
    if (css && /^(?:data:|#)/.test(raw)) continue
    // Scientific credits in the bundles include ordinary links to source data.
    if (!css && /^https?:/.test(raw) && !/\/assets\/|\.(?:js|css|woff2?)(?:[?#]|$)/.test(raw))
      continue
    const directory = css || raw.startsWith('./') ? 'assets/' : ''
    resources.push(localResource(raw, base, directory))
  }
  return resources
}

// Review changes to the set of shipped assets separately from changing hashes.
export function checkDistribution(
  root: string,
  reference: Inventory,
  base = '/',
  sourceRoot = process.cwd(),
) {
  validateBase(base)
  unchanged(root, reference)
  // The historical 9B.4 writer predates the lazy authoring dialog.
  const required = new Set(sharedFiles)
  // Historical sky dates can start the offline comet reconstruction worker.
  // Preserve the exact inventory for pre-comet upgrade fixtures.
  if (existsSync(join(sourceRoot, 'src/astronomy/comets/dustWorker.ts')))
    required.add('dustWorker.js')
  // Older upgrade fixtures predate the deferred aurora editor and renderer bundle.
  if (existsSync(join(sourceRoot, 'src/components/AuroraPanel.vue'))) {
    required.add('AuroraPanel.js')
    required.add('AuroraPanel.css')
    required.add('sky-renderer.js')
  }
  // The elapsed-time code moved into the shared transport in Carbon II.C.
  const transport = existsSync(join(sourceRoot, 'src/components/StudyTransport.vue'))
    ? 'StudyTransport'
    : 'TimelineAge'
  required.add(transport + '.js')
  required.add(transport + '.css')
  // E.1 introduced the lazy weather renderer before E.2 added the editor.
  // Check the candidate's sources so older scenario writers keep their own inventory.
  if (existsSync(join(sourceRoot, 'src/renderer/clouds/productionLayer.ts'))) {
    required.add('productionLayer.js')
    required.add('flashes.js')
  }
  if (existsSync(join(sourceRoot, 'src/components/CloudEditor.vue'))) {
    required.add('CloudEditor.js')
    required.add('CloudEditor.css')
    // Lucide icons now shared between the editor and other deferred controls.
    // In II.C the arrow is bundled with the shared summary.
    if (transport === 'TimelineAge') required.add('arrow-up.js')
    required.add('copy.js')
    // P3's shared controls now contain the dice icon used by both
    // deferred editors. Earlier builds shipped the icon by itself.
    if (existsSync(join(sourceRoot, 'src/components/LiveLayerHeader.vue'))) {
      required.add('LiveLayerHeader.js')
      required.add('LiveLayerHeader.css')
    } else required.add('dices.js')
  }
  if (existsSync(join(sourceRoot, 'src/components/ScenarioPanel.vue'))) {
    required.add('ScenarioPanel.js')
    required.add('ScenarioPanel.css')
  }
  if (existsSync(join(sourceRoot, 'src/components/SavedObservations.vue'))) {
    // R3 shares preview and flight code between deferred views. Photos
    // load separately, and the shared Lucide chunk is now named trash.
    required.delete('copy.js')
    required.add('trash.js')
    required.add('flightReadings.js')
    required.add('renderSavedPhoto.js')
    required.add('scenarioPreview.js')
  }
  if (existsSync(join(sourceRoot, 'src/components/MeteorReplay.vue'))) {
    // Guided shares the focus icon with the legacy inspector. The registry
    // still has its JS chunk, but its styles now ship with the main page.
    required.delete('registry.css')
    required.add('MeteorReplay.js')
    required.add('MeteorReplay.css')
    // Unified Guide uses Focus in observation details, so it moves into the main bundle.
    if (!existsSync(join(sourceRoot, 'src/components/discovery/UnifiedGuide.vue')))
      required.add('focus.js')
  }
  if (existsSync(join(sourceRoot, 'src/components/MeteorDialog.vue'))) {
    required.add('MeteorDialog.js')
    required.add('MeteorDialog.css')
  }
  if (existsSync(join(sourceRoot, 'src/components/LinkedTimeline.vue'))) {
    required.add('LinkedTimeline.js')
    required.add('LinkedTimeline.css')
  }
  // Carbon uses the meteor descriptions in the live observation bundle.
  // Earlier writers shared a separate chunk between the two deferred dialogs.
  const optionalAssets = new Map<string, string>()
  // The O1 study is development-only. O2 is the first application bundle
  // with the discovery worker and these specific renderer photographs.
  if (existsSync(join(sourceRoot, 'src/components/discovery/UnifiedGuide.vue'))) {
    required.add('discovery.worker.js')
    for (const subject of [
      'bright-moon-pair',
      'dawn',
      'dipper-bowl',
      'dusk',
      'galactic-dawn',
      'galactic',
      'geminids',
      'great-square',
      'hale-bopp',
      'lingering',
      'mars-jupiter',
      'mcnaught',
      'midnight-sun',
      'moon-jupiter',
      'moon-venus',
      'moonless',
      'moonlit',
      'neowise',
      'orion-belt',
      'perseids',
      'planets',
      'polar-night',
      'rising',
      'southern-cross',
      'summer-triangle',
      'trio',
      'winter-triangle',
    ]) {
      const image = subject + '.jpg'
      required.add(image)
      optionalAssets.set(image, 'src/assets/opportunities/' + image)
    }
  }
  // The eclipse browser and dock are lazy. Their shared photographic
  // controls, daylight calculations and icons ship as separate chunks.
  if (existsSync(join(sourceRoot, 'src/components/discovery/LunarGuide.vue'))) {
    for (const view of ['LunarGuide', 'LunarVisitDock', 'EclipsePhotos']) {
      required.add(view + '.js')
      required.add(view + '.css')
    }
    required.add('daylight.js')
    required.add('pencil.js')
    for (const subject of ['brief', 'copper', 'dawn', 'deep', 'partial', 'penumbral']) {
      const image = 'eclipse-' + subject + '.jpg'
      required.add(image)
      optionalAssets.set(image, 'src/assets/opportunities/' + image)
    }
  }
  if (existsSync(join(sourceRoot, 'src/exploration/places.ts'))) {
    required.add('places.bin')
    optionalAssets.set('places.bin', 'src/assets/places.bin')
  }
  if (existsSync(join(sourceRoot, 'src/components/carbon/CarbonHighlights.vue'))) {
    const examples = existsSync(join(sourceRoot, 'src/components/exampleArtwork.ts'))
      ? ['winter', 'perseids', 'moon', 'milky', 'train', 'fireball'].map(
          (name) => 'example-' + name + '.jpg',
        )
      : []
    for (const image of ['aurora.jpg', 'shower.jpg', ...examples]) {
      required.add(image)
      optionalAssets.set(image, 'src/assets/highlights/' + image)
    }
  } else if (existsSync(join(sourceRoot, 'src/observer/meteorSummary.ts')))
    required.add('meteorSummary.js')
  const names = new Map<string, string>()
  const sources = new Map<string, string>()
  const checkLinks = new Set<string>()
  for (const file of reference.files) {
    const key = file.path.replace(/^assets\/(.+)-[\w-]{8}(\.[a-z0-9]+)$/, '$1$2')
    if (
      !required.has(key) ||
      names.has(key) ||
      (key === file.path) !== (key === 'index.html' || publicFiles.has(key))
    )
      throw Error('Unreviewed or duplicate production file: ' + file.path)
    names.set(key, file.path)
    const source = paths[key] ?? optionalAssets.get(key)
    if (source) {
      if (sha256(readFileSync(join(sourceRoot, source))) !== file.sha256)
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
    const links = path === 'index.html' ? entryLinks(body, base) : bundleLinks(body, base)
    for (const url of links) visit(url)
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
