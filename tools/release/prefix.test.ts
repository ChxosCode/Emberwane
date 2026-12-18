import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { bundleLinks, checkDistribution, entryLinks, inventory, validateBase } from './artifact.ts'

const mount = '/Emberwane/'
const html = (base: string) =>
  '<!doctype html><link rel="icon" href="' +
  base +
  'emberwane.png">' +
  '<link rel="stylesheet" href="' +
  base +
  'assets/index-12345678.css">' +
  '<script type="module" src="' +
  base +
  'assets/index-12345678.js"></script>'

it('keeps the mount exact and rejects ambiguous paths', () => {
  for (const base of ['/', mount, '/parent/test-v1.2/']) expect(validateBase(base)).toBe(base)
  for (const base of [
    '',
    'test/',
    '/test',
    '//host/',
    '/a/../b/',
    '/a/./',
    '/x//',
    '/%2f/',
    '/x?y/',
    '/x#y/',
    '/x\\y/',
    'https://test/',
  ])
    expect(() => validateBase(base), base).toThrow(/public base/)
})

it.each(['/', mount])('resolves startup and bundled resources mounted at %s', (base) => {
  const expected = ['emberwane.png', 'assets/index-12345678.css', 'assets/index-12345678.js']
  expect(entryLinks(html(base), base)).toEqual(expected)
  expect(entryLinks(html('./'), base)).toEqual(expected)
  const body = [
    'const preload=["assets/Flight-abcd1234.js"];',
    'import("./Chart-abcd1234.js");',
    'new Worker("' + base + 'assets/physics.worker-abcd1234.js");',
    'url(' + base + 'assets/outfit-abcd1234.woff2?#font)',
    'url("' + base + 'assets/outfit-abcd1234.woff2")',
    'const guide="' + base + 'assets/inspection-abcd1234.md"',
    'const credit="' + base + 'licenses/npm-dependencies.txt"',
    'const source="https://example.org/catalog.csv"',
  ].join('\n')
  expect(bundleLinks(body, base)).toEqual([
    'assets/Flight-abcd1234.js',
    'assets/Chart-abcd1234.js',
    'assets/physics.worker-abcd1234.js',
    'assets/outfit-abcd1234.woff2',
    'assets/outfit-abcd1234.woff2',
    'assets/inspection-abcd1234.md',
    'licenses/npm-dependencies.txt',
  ])
})

it('rejects a wrong prefix even when the same asset also has a valid reference', () => {
  for (const prefix of [
    '/',
    '/other/',
    '/emberwane/',
    '/Emberwane2/',
    '../',
    '//host/',
    'https://host/',
    '/Emberwane/../Emberwane/',
    '/Emberwane/%2e%2e/',
    '/Emberwane//',
  ]) {
    const path = prefix + 'assets/worker.js'
    expect(
      () => entryLinks(html(mount) + '<script src="' + path + '"></script>', mount),
      path,
    ).toThrow()
    expect(() => bundleLinks('["assets/worker.js","' + path + '"]', mount), path).toThrow()
  }
  expect(() => entryLinks(html(mount))).toThrow(/Missing icon/)
  expect(() => entryLinks('<base href="/">' + html(mount), mount)).toThrow(/base element/)
  expect(() => bundleLinks('url(/assets/old.woff2)', mount)).toThrow(/outside/)
  expect(() => bundleLinks('import("https://host/outside.js")', mount)).toThrow()
  expect(() => bundleLinks('url(https://host/outside.woff2)', mount)).toThrow()
})

it('resolves relative CSS from the stylesheet and Vite preload entries from the mount', () => {
  expect(
    bundleLinks('url("font.woff2") url(assets/font.woff2) ["assets/style.css"]', mount),
  ).toEqual(['assets/font.woff2', 'assets/assets/font.woff2', 'assets/style.css'])
})

const temporary: string[] = []
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'emberwane-notices-'))
  temporary.push(root)
  writeFileSync(join(root, 'index.html'), html('/'))
  return root
}
afterEach(() => {
  for (const root of temporary.splice(0)) rmSync(root, { recursive: true, force: true })
})

it('can inventory a prior artifact but requires the current public notices for release', () => {
  const root = fixture()
  const earlier = inventory(root)
  expect(earlier.files.map((file) => file.path)).toEqual(['index.html'])
  expect(() => checkDistribution(root, earlier)).toThrow(
    /THIRD_PARTY_NOTICES\.txt.*licenses\/npm-dependencies\.txt/,
  )
  mkdirSync(join(root, 'licenses'))
  const notice = 'licenses/npm-dependencies.txt'
  writeFileSync(join(root, notice), readFileSync(join('public', notice)))
  const current = inventory(root)
  expect(current.files.find((file) => file.path === notice)?.type).toBe('text/plain')
  writeFileSync(join(root, notice), 'truncated')
  expect(() => checkDistribution(root, current)).toThrow()
  expect(() => checkDistribution(root, inventory(root))).toThrow(/Incorrect distributed bytes/)
  writeFileSync(join(root, notice), '  \n')
  expect(() => inventory(root)).toThrow(/Empty file/)
})

it('retains a closed list of license files and rejects symlinks even under approved names', () => {
  const root = fixture()
  mkdirSync(join(root, 'licenses'))
  const link = join(root, 'licenses/OFL-1.1.txt')
  symlinkSync(join(root, 'index.html'), link)
  expect(() => inventory(root)).toThrow(/symlink/)
  rmSync(link)
  writeFileSync(join(root, 'licenses/extra.txt'), 'not reviewed')
  expect(() => inventory(root)).toThrow(/Unreviewed/)
})
