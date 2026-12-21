import { readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { guides, guideSource, guideTitles } from './artifact.ts'

interface Link {
  target: string
  line: number
}
interface Issue extends Link {
  guide: string
  reason: string
}

// The project uses ATX headings and inline Markdown links. Strip examples
// before scanning, retaining source line numbers for the verification report.
function markdown(path: string) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path))
  if (!text.trim() || text.includes('\0')) throw Error('Unreadable Markdown: ' + path)
  const links: Link[] = []
  const ids = new Set<string>()
  const lines: string[] = []
  const unsupported: Link[] = []
  const references: Link[] = []
  const definitions = new Set<string>()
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
    lines.push(prose)
    const definition = /^ {0,3}\[([^\]]+)\]:\s*\S/.exec(prose)
    if (definition) definitions.add(definition[1]!.toLowerCase())
    for (const [, label, id] of prose.matchAll(/\[([^\]]+)\]\[([^\]]*)\]/g))
      references.push({ target: id || label!, line: index + 1 })
    let remainder = prose
    for (const match of prose.matchAll(
      /\]\(\s*(?:<([^>]+)>|((?:[^()\s]|\([^()]*\))*))(?:\s+"[^"]*")?\s*\)|^ {0,3}\[[^\]]+\]:\s*<?([^\s>]+)>?|\b(?:href|src)=["']([^"']+)["']/gi,
    )) {
      links.push({ target: match[1] ?? match[2] ?? match[3] ?? match[4]!, line: index + 1 })
      remainder = remainder.replace(match[0], '')
    }
    // Keep the visitor format narrow. A malformed inline link, unquoted
    // HTML resource or bare URL must not evade the destination checks.
    if (/\]\(|\b(?:href|src)\s*=|\b(?:[a-z][\w+.-]*:\/\/|mailto:|www\.)/i.test(remainder))
      unsupported.push({ target: remainder.trim(), line: index + 1 })
  }
  for (const link of references)
    if (!definitions.has(link.target.toLowerCase())) unsupported.push(link)
  return { text, links, ids, lines, unsupported, fence }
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
  const [file, ...fragment] = target.split('#')
  return {
    path: decodeURIComponent(file!.split('?')[0]!),
    anchor: decodeURIComponent(fragment.join('#')),
  }
}

// All four visitor guides are self-contained. If a public URL is introduced,
// verify it separately and explicitly record it here. These checks run offline.
const verifiedPublicLinks = new Set<string>()

export function checkGuides(root: string, names: Map<string, string>) {
  const issues: Issue[] = []
  const checked = guides.map((name) => {
    const guide = name + '.md'
    const file = names.get(guide)
    if (!file) throw Error('Missing guide: ' + guide)
    const doc = markdown(join(root, file))
    const title = guideTitles[name]
    if (
      doc.text.split(/\r?\n/, 1)[0] !== '# ' + title ||
      doc.fence ||
      /<!doctype|<html\b/i.test(doc.text)
    )
      throw Error('Wrong title, HTML or unclosed code block: ' + file)
    if (!doc.lines.some((line) => /^1\.\s+\S/.test(line)))
      throw Error('Expected a numbered walkthrough: ' + file)
    for (const section of ['Protect your work', 'Troubleshooting', 'What the model can tell you']) {
      const start = doc.lines.indexOf('## ' + section)
      const body = doc.lines.slice(start + 1).find((line) => line.trim())
      if (start < 0 || !body || body.startsWith('#'))
        throw Error('Missing guide content for ' + section + ': ' + file)
    }
    for (const link of doc.unsupported)
      issues.push({ guide, ...link, reason: 'Malformed link or bare URL' })
    for (const link of doc.links) {
      const { target } = link
      try {
        const local = localTarget(target)
        if (!local) {
          if (verifiedPublicLinks.has(target)) continue
          throw Error('Unverified external reference')
        }
        if (!target.startsWith('#'))
          throw Error('Requires another file outside the standalone guide')
        if (!doc.ids.has(local.anchor)) throw Error('Missing guide heading')
      } catch (error) {
        issues.push({ guide, ...link, reason: (error as Error).message })
      }
    }
    return { guide, title, file, links: doc.links.length }
  })
  return { guides: checked, issues }
}

// Check source documents independently. A valid link here can still be a
// portability failure when a visitor downloads a guide to an empty folder.
export function checkDocumentation(root = process.cwd()) {
  const base = realpathSync(root)
  const files = [
    'README.md',
    'THIRD_PARTY_NOTICES.md',
    'INSTALL-LICENSING.md',
    ...guides.map(guideSource),
    'docs/inspection.md',
    'docs/numerical-sky.md',
    'docs/trains.md',
    'docs/recovery.md',
    'docs/milestone-9.md',
    'docs/roadmap.md',
    'docs/scenario-architecture.md',
    'docs/scenario-state.md',
    'docs/scenario-storage.md',
    'docs/scenario-composition.md',
    'docs/scenario-qualification.md',
    'docs/authored-meteors.md',
    'docs/aurora-controls.md',
    'docs/aurora.md',
    'docs/aurora-study.md',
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
