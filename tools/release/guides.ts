import { readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { guides } from './artifact.ts'

// Gold B owns these existing *download* defects. Keep each occurrence
// separately so a removed link cannot excuse a new one, even in another guide.
const baseline = '65a5f248d735761ef619f4367e3e570456137925'
const reviewed: Record<string, string[]> = {
  'inspection.md': [
    'perseids/observing.md',
    'numerical-sky.md',
    'sky-navigation.md',
    'landscapes.md',
    'emission.md',
    'composition.md',
    'appearance.md',
    'entry.md',
    'thermal.md',
    'photometry.md',
    'observed-thermal.md',
    'fragmentation.md',
    'fragmentation-observer.md',
    'materials.md',
    'solutions.md',
    'observer-solutions.md',
  ],
  'numerical-sky.md': [
    'perseids/observing.md',
    'flight-model.md',
    'entry.md',
    'thermal.md',
    'materials.md',
    'observed-thermal.md',
    'population.md',
    'landscapes.md',
    'sightings.md',
    'numerical-region.md',
    '../src/simulation/flights/numericalSky.ts',
    'numerical-motion.md',
    '../src/observer/skyTasks.ts',
    '../src/observer/visibility.worker.ts',
    '../src/observer/skyBuffer.ts',
    '../src/observer/skyBuffer.ts',
    'inspection.md',
    'perseids/numerical-sky.md',
    '../src/simulation/flights/numericalSky.bench.ts',
    '../e2e/numerical.spec.ts',
    'material-study.md',
  ],
  'recovery.md': [
    'illumination.md',
    'inspection.md#restore-last-experiment',
    'sightings.md',
    'catalog.md',
    'trains.md',
    'perception-model.md',
    'perception-rendering.md',
    'perception-validation.md',
  ],
  'trains.md': [
    'train-physics.md',
    'inspection.md#restore-last-experiment',
    'train-validation.md',
    'train-rendering.md',
  ],
}

interface Link {
  target: string
  line: number
}
interface Issue extends Link {
  guide: string
  known: boolean
  reason: string
}

// The project uses ATX headings and inline Markdown links. Strip examples
// before scanning, retaining source line numbers for the verification report.
function markdown(path: string) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path))
  if (!text.trim() || text.includes('\0')) throw Error('Unreadable Markdown: ' + path)
  const links: Link[] = []
  const ids = new Set<string>()
  let fence: string | undefined
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    if (fence) {
      if (marker?.startsWith(fence) && line.trim() === marker) fence = undefined
      continue
    }
    if (marker) {
      fence = marker
      continue
    }
    const heading = /^ {0,3}#{1,6}\s+(.+)/.exec(line)?.[1]
    if (heading) {
      const slug = heading
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .toLowerCase()
        .trim()
        .replace(/[^\p{L}\p{N}_ -]/gu, '')
        .replaceAll(' ', '-')
      let id = slug
      for (let n = 1; ids.has(id); n++) id = slug + '-' + n
      ids.add(id)
    }
    const prose = line.replace(/(`+).*?\1/g, '')
    for (const match of prose.matchAll(
      /\]\(\s*(?:<([^>]+)>|((?:[^()\s]|\([^()]*\))*))(?:\s+"[^"]*")?\s*\)|^ {0,3}\[[^\]]+\]:\s*<?([^\s>]+)>?|\b(?:href|src)=["']([^"']+)["']/gi,
    )) {
      links.push({ target: match[1] ?? match[2] ?? match[3] ?? match[4]!, line: index + 1 })
    }
  }
  return { text, links, ids }
}

function localTarget(target: string) {
  if (!target || /^[\\/]/.test(target)) throw Error('Invalid or nonportable link')
  if (/^[a-z][a-z0-9+.-]*:/i.test(target)) {
    const url = new URL(target)
    if (
      !['https:', 'http:', 'mailto:'].includes(url.protocol) ||
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    )
      throw Error('Nonpublic link')
    return null
  }
  const [file, fragment] = target.split('#', 2)
  return {
    path: decodeURIComponent(file!.split('?')[0]!),
    anchor: decodeURIComponent(fragment ?? ''),
  }
}

export function checkGuides(root: string, names: Map<string, string>) {
  const issues: Issue[] = []
  const checked = guides.map((name) => {
    const guide = name + '.md'
    const file = names.get(guide)
    if (!file) throw Error('Missing guide: ' + guide)
    const doc = markdown(join(root, file))
    if (!/^# \S[^\n]*\n\s*\S/.test(doc.text))
      throw Error('Expected a titled guide with content: ' + file)
    const remaining = [...(reviewed[guide] ?? [])]
    for (const link of doc.links) {
      const { target } = link
      try {
        const local = localTarget(target)
        if (!local) continue
        if (local.path) throw Error('Requires another file outside the standalone guide')
        if (!doc.ids.has(local.anchor)) throw Error('Missing guide heading')
      } catch (error) {
        const match = remaining.indexOf(target)
        if (match >= 0) remaining.splice(match, 1)
        issues.push({ guide, ...link, known: match >= 0, reason: (error as Error).message })
      }
    }
    return { guide, file, links: doc.links.length }
  })
  return { baseline, guides: checked, issues }
}

// Check source documents independently. A valid link here can still be a
// portability failure when a visitor downloads a guide to an empty folder.
export function checkDocumentation(root = process.cwd()) {
  const base = realpathSync(root)
  const files = [
    'README.md',
    'THIRD_PARTY_NOTICES.md',
    'INSTALL-LICENSING.md',
    ...guides.map((name) => 'docs/' + name + '.md'),
    ...readdirSync(join(base, 'docs/gold'))
      .filter((f) => f.endsWith('.md'))
      .map((f) => 'docs/gold/' + f),
  ]
  const docs = new Map<string, ReturnType<typeof markdown>>()
  function read(path: string) {
    const doc = docs.get(path) ?? markdown(path)
    docs.set(path, doc)
    return doc
  }
  let links = 0,
    anchors = 0
  const errors: string[] = []
  for (const file of files) {
    const current = join(base, file)
    for (const { target, line } of read(current).links) {
      links++
      try {
        const local = localTarget(target)
        if (!local) continue
        const path = local.path ? resolve(dirname(current), local.path) : current
        if (!realpathSync(path).startsWith(base + sep) || !statSync(path).isFile()) throw Error()
        if (local.anchor) {
          anchors++
          if (!path.endsWith('.md') || !read(path).ids.has(local.anchor)) throw Error()
        }
      } catch {
        errors.push(file + ':' + line + ' → ' + target)
      }
    }
  }
  if (errors.length) throw Error('Broken documentation links\n' + errors.join('\n'))
  return { files: files.length, links, anchors }
}
