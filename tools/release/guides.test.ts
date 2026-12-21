import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, expect, it } from 'vitest'
import { guides, guideSource, guideTitles, type GuideName } from './artifact.ts'
import { checkDocumentation, checkGuides } from './guides.ts'
import { createRun } from './record.ts'
import { guideOutcome } from './suite.ts'

const temporary: string[] = []
afterEach(() => {
  for (const root of temporary.splice(0)) rmSync(root, { recursive: true, force: true })
})

function documentFor(name: GuideName) {
  return [
    '# ' + guideTitles[name],
    '1. Choose a shower.',
    '## Protect your work',
    'Stay in the current tab.',
    '## Troubleshooting',
    'Use Retry.',
    '## What the model can tell you',
    'The sky is simulated.',
  ].join('\n')
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'emberwane-guides-'))
  temporary.push(root)
  mkdirSync(join(root, 'docs/gold'), { recursive: true })
  mkdirSync(join(root, 'docs/guides'))
  writeFileSync(join(root, 'README.md'), '# Docs\n\n[Visit](docs/gold/README.md#release-overview)')
  writeFileSync(join(root, 'THIRD_PARTY_NOTICES.md'), '# Credits')
  writeFileSync(join(root, 'INSTALL-LICENSING.md'), '# Notices')
  writeFileSync(join(root, 'docs/gold/README.md'), '# Release overview\n\n[Help](../inspection.md)')
  for (const name of [
    'numerical-sky',
    'inspection',
    'trains',
    'recovery',
    'milestone-9',
    'roadmap',
    'scenario-architecture',
    'scenario-state',
    'scenario-storage',
    'scenario-composition',
    'scenario-qualification',
    'authored-meteors',
    'aurora-controls',
    'aurora',
    'aurora-study',
  ])
    writeFileSync(
      join(root, 'docs', name + '.md'),
      '# Technical guide\n\n[Source](https://example.org/a_(b))',
    )
  const names = new Map<string, string>()
  const edit = (name: GuideName, content: string | Uint8Array) =>
    writeFileSync(join(root, guideSource(name)), content)
  for (const name of guides) {
    names.set(name + '.md', guideSource(name))
    edit(name, documentFor(name))
  }
  return { root, names, edit }
}

it('keeps the four published guide sources portable without sibling documents', () => {
  const names = new Map(guides.map((name) => [name + '.md', guideSource(name)]))
  const report = checkGuides('.', names)
  expect(report.guides.map((guide) => guide.guide)).toEqual([
    'observation.md',
    'flight.md',
    'train.md',
    'recovery.md',
  ])
  expect(report.issues).toEqual([])
})

it('checks the sources and independently flags links lost during a standalone download', () => {
  const { root, names, edit } = fixture()
  edit(
    'flight',
    documentFor('flight') + '\n[Other](train.md#troubleshooting)\n[Here](#protect-your-work)',
  )
  expect(checkDocumentation(root)).toEqual({ files: 23, links: 19, anchors: 3 })
  expect(checkGuides(root, names).issues).toEqual([
    {
      guide: 'flight.md',
      target: 'train.md#troubleshooting',
      line: 9,
      reason: expect.any(String),
    },
  ])
  writeFileSync(join(root, 'docs/inspection.md'), '# Technical guide\n\n[Other](missing.md)')
  expect(() => checkDocumentation(root)).toThrow('inspection.md:3 → missing.md')
})

it.each(['release', 'pages'])('blocks a formerly reviewed guide target on %s', async (mode) => {
  const { root, names, edit } = fixture()
  const link = '[Buffer](../src/observer/skyBuffer.ts)'
  edit('observation', documentFor('observation') + '\n' + link + ' ' + link)
  edit('recovery', documentFor('recovery') + '\n[Flight](inspection.md#restore-last-experiment)')
  const result = checkGuides(root, names)
  expect(result.issues.map((i) => [i.guide, i.line])).toEqual([
    ['observation.md', 9],
    ['observation.md', 9],
    ['recovery.md', 9],
  ])
  const run = createRun(root, mode)
  expect(await run.check('download-links', () => guideOutcome(result))).toBe(false)
  expect(run.finish()).toMatchObject({ code: 1, engineering: 'fail', release: 'blocked' })
  expect(run.report.warnings).toEqual([])
})

it('checks anchors, image paths and reference-style links while ignoring code samples', () => {
  const { root, names, edit } = fixture()
  edit(
    'train',
    [
      documentFor('train'),
      '## A.1 — Start',
      '## A.1 — Start',
      '[Internal](#a1--start) [Same heading](#a1--start-1)',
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
  expect(() => checkDocumentation(root)).toThrow('train.md:16 → #absent')
  expect(() => checkDocumentation(root)).toThrow('train.md:17 → sample.png')
})

it.each([
  '[Malformed](#troubleshooting',
  '[Undefined][missing]',
  '[Invalid](#troubleshooting#missing)',
  '[Local](http://localhost:8000/readme)',
  '[External](https://example.org/guide)',
  'See https://example.org/guide',
  '<img src=sample.png>',
  '<a href="missing.md">other</a>',
  '[Computer](file:///private/reader.md)',
])('rejects unresolved or unreviewed visitor references: %s', (text) => {
  const { root, names, edit } = fixture()
  edit('recovery', documentFor('recovery') + '\n' + text)
  expect(checkGuides(root, names).issues).toMatchObject([{ guide: 'recovery.md', line: 9 }])
})

it('requires valid UTF-8, the right guide title, usable sections and all four files', () => {
  const { root, names, edit } = fixture()
  const valid = checkGuides(root, names)
  expect(valid.issues).toEqual([])
  expect(guideOutcome(valid).status).toBe('pass')
  for (const content of [
    new Uint8Array([255]),
    '',
    '# Title only\n',
    '# Title\n\n\0',
    '<html>fallback</html>',
    documentFor('train') + '\n<html>fallback</html>',
    documentFor('flight'),
    documentFor('train').replace('1. ', ''),
    documentFor('train').replace('Use Retry.', ''),
    documentFor('train') + '\n```',
  ]) {
    edit('train', content)
    expect(() => checkGuides(root, names)).toThrow()
  }
  names.delete('train.md')
  expect(() => checkGuides(root, names)).toThrow('Missing guide')
})
