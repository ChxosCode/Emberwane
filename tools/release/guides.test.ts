import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, expect, it } from 'vitest'
import { guides } from './artifact.ts'
import { checkDocumentation, checkGuides } from './guides.ts'

const temporary: string[] = []
afterEach(() => {
  for (const root of temporary.splice(0)) rmSync(root, { recursive: true, force: true })
})

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'emberwane-guides-'))
  temporary.push(root)
  mkdirSync(join(root, 'docs/gold'), { recursive: true })
  writeFileSync(join(root, 'README.md'), '# Docs\n\n[Visit](docs/gold/README.md#release-overview)')
  writeFileSync(join(root, 'THIRD_PARTY_NOTICES.md'), '# Credits')
  writeFileSync(join(root, 'INSTALL-LICENSING.md'), '# Notices')
  writeFileSync(join(root, 'docs/gold/README.md'), '# Release overview\n\n[Help](../inspection.md)')
  const names = new Map<string, string>()
  for (const name of guides) {
    names.set(name + '.md', 'docs/' + name + '.md')
    writeFileSync(join(root, 'docs', name + '.md'), '# Help\n\n[This page](#help)')
  }
  const edit = (name: string, content: string | Uint8Array) =>
    writeFileSync(join(root, 'docs', name + '.md'), content)
  return { root, names, edit }
}

it('reports relative links found in source but missing from a standalone download', () => {
  const { root, names, edit } = fixture()
  edit('inspection', '# Guide\n\n[Other](trains.md#help)\n\n[Here](#guide)')
  expect(checkDocumentation(root)).toEqual({ files: 8, links: 7, anchors: 6 })
  expect(checkGuides(root, names).issues).toEqual([
    {
      guide: 'inspection.md',
      target: 'trains.md#help',
      line: 3,
      known: false,
      reason: expect.any(String),
    },
  ])
})

it('tracks a reviewed target only in its own guide and for the original number of occurrences', () => {
  const { root, names, edit } = fixture()
  const link = '[Buffer](../src/observer/skyBuffer.ts)'
  edit('numerical-sky', '# Guide\n' + link + ' ' + link + '\n' + link)
  edit('recovery', '# Recovery\n' + link)
  const { issues, baseline } = checkGuides(root, names)
  expect(baseline).toMatch(/^65a5f24/)
  expect(issues.map((i) => [i.guide, i.line, i.known])).toEqual([
    ['numerical-sky.md', 2, true],
    ['numerical-sky.md', 2, true],
    ['numerical-sky.md', 3, false],
    ['recovery.md', 2, false],
  ])
})

it('checks anchors, image paths and reference-style links while ignoring code samples', () => {
  const { root, names, edit } = fixture()
  edit(
    'trains',
    [
      '# Train',
      '## A.1 — Start',
      '## A.1 — Start',
      '[Internal](#a1--start) [Same heading](#a1--start-1) [Public](https://example.org/a_(b))',
      '`[Ignored](example.md)`',
      '```sh',
      '[Ignored](missing)',
      '```',
      '[Missing](#absent)',
      '![Image](sample.png)',
      '[Example][ref]',
      '[ref]: other.md',
    ].join('\n'),
  )
  expect(checkGuides(root, names).issues.map((i) => i.target)).toEqual([
    '#absent',
    'sample.png',
    'other.md',
  ])
  expect(() => checkDocumentation(root)).toThrow('trains.md:9 → #absent')
  expect(() => checkDocumentation(root)).toThrow('trains.md:10 → sample.png')
})

it('requires valid UTF-8, content, and all four guide files', () => {
  const { root, names, edit } = fixture()
  expect(checkGuides(root, names).issues).toEqual([])
  for (const content of [
    new Uint8Array([255]),
    '',
    '# Title only\n',
    '# Title\n\n\0',
    '<html>fallback</html>',
  ]) {
    edit('trains', content)
    expect(() => checkGuides(root, names)).toThrow()
  }
  names.delete('trains.md')
  expect(() => checkGuides(root, names)).toThrow('Missing guide')
})
