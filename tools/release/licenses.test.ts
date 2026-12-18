import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterEach, expect, it } from 'vitest'

const cli = resolve('tools/generate-license-notices.mjs')
const policy = 'tools/release/licenses.json'
const lock = 'package-lock.json'
const digest = (value: string) => createHash('sha256').update(value).digest('hex')
const summary = 'public/THIRD_PARTY_NOTICES.txt'
const output = 'public/licenses/npm-dependencies.txt'
const preserved = 'licenses/oxlint-MIT.txt'
const darwin = '@oxlint/binding-darwin-arm64'
const linux = '@oxlint/binding-linux-x64-gnu'
const temporary: string[] = []
afterEach(() => {
  for (const root of temporary.splice(0)) rmSync(root, { recursive: true, force: true })
})

// Exercise the CLI without replacing real installations or generated notices.
function fixture(platform = darwin) {
  const root = mkdtempSync(join(tmpdir(), 'emberwane-licenses-'))
  temporary.push(root)
  const file = (name: string) => join(root, name)
  const read = (name: string) => readFileSync(file(name), 'utf8')
  const write = (name: string, data: unknown) => {
    mkdirSync(dirname(file(name)), { recursive: true })
    writeFileSync(file(name), typeof data === 'string' ? data : JSON.stringify(data))
  }
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [cli, ...args], {
      encoding: 'utf8',
      cwd: root,
      env: { ...process.env, EMBER_LICENSE_AUDIT_DIR: file('audit') },
    })
  const version = '1.0.0'
  const pkg = {
    name: 'test',
    version,
    dependencies: { runtime: '^1' },
    devDependencies: { helper: '^1', dev: '^1' },
  }
  const installed = { version, license: 'MIT' }
  const build = { ...installed, dev: true }
  const optional = { ...build, optional: true }
  const packages = {
    '': pkg,
    'node_modules/runtime': installed,
    'node_modules/helper': build,
    'node_modules/dev': build,
    ['node_modules/' + darwin]: optional,
    ['node_modules/' + linux]: optional,
  }
  const metadata = { lockfileVersion: 3, packages }
  const review = {
    shared: { 'runtime@1.0.0': 'MIT' },
    helpers: { 'helper@1.0.0': 'MIT' },
    development: { 'dev@1.0.0': 'MIT' },
    optional: { [darwin + '@1.0.0']: 'MIT', [linux + '@1.0.0']: 'MIT' },
    requiredFiles: { runtime: ['LICENSE', 'ThirdPartyNoticeText.txt'] },
    overrides: {
      '@oxlint/binding-*': {
        version,
        files: [preserved],
        reason: 'Parent license',
        verified: true,
      },
    },
    preserved: { [preserved]: digest('Override') },
  }
  write('THIRD_PARTY_NOTICES.md', '# Credits\n')
  write('public/' + preserved, 'Override')
  write('package.json', pkg)
  write(lock, metadata)
  write(policy, review)
  for (const name of ['runtime', 'helper', 'dev', platform])
    write('node_modules/' + name + '/package.json', { name, ...installed })
  write('node_modules/runtime/LICENSE', 'Copyright\r\nLicense\r\n')
  write('node_modules/runtime/ThirdPartyNoticeText.txt', 'runtime supplement')
  write('node_modules/helper/LICENCE.md', 'helper licenses')
  write('node_modules/dev/LICENSE', 'development license')
  write('node_modules/dev/THIRD-PARTY-NOTICES.md', 'development supplement')
  write('node_modules/dev/ThirdPartyNotices.txt', 'alternate supplement')
  return { run, read, write, file, metadata, review }
}

it('publishes identical public notices for Mac and Linux while auditing each installed development package', () => {
  const mac = fixture()
  const ci = fixture(linux)
  ci.write(lock, {
    ...ci.metadata,
    packages: Object.fromEntries(Object.entries(ci.metadata.packages).reverse()),
  })
  ci.write('node_modules/runtime/LICENSE', 'Copyright\nLicense\n')
  for (const [f, platform, skipped] of [
    [mac, darwin, linux],
    [ci, linux, darwin],
  ] as const) {
    expect(f.run('--write').status).toBe(0)
    expect(f.run('--check', '--audit').status).toBe(0)
    const content = f.read(output)
    expect(content).toContain('runtime supplement')
    expect(content).toContain('helper licenses')
    expect(content).not.toMatch(/\r|binding-|development license|Override/)
    const development = f.read('audit/development-notices.txt')
    expect(development).toContain('development supplement')
    expect(development).toContain('alternate supplement')
    expect(development).toContain(platform)
    expect(development).toContain('Override')
    const inventory = JSON.parse(f.read('audit/inventory.json'))
    expect(inventory.installed).toHaveLength(4)
    expect(inventory.skipped).toEqual([skipped + '@1.0.0'])
  }
  expect(mac.read(output)).toBe(ci.read(output))
  expect(mac.read(summary)).toBe(ci.read(summary))
})

it('checks tracked outputs without writing, then regenerates explicitly or through legacy strict mode', () => {
  const f = fixture()
  expect(f.run('--check').status).toBe(1)
  expect(f.run('--strict').status).toBe(0)
  for (const path of [output, summary]) {
    const original = f.read(path)
    f.write(path, 'out of date')
    expect(f.run('--check', '--strict').stderr).toContain('Stale or missing')
    expect(f.run().status).toBe(1)
    expect(f.read(path)).toBe('out of date')
    expect(f.run('--write').status).toBe(0)
    expect(f.read(path)).toBe(original)
  }
  expect(f.run('--check', '--write').status).toBe(1)
})

it('rejects invalid, missing, empty and incompatible lock data', () => {
  const f = fixture()
  rmSync(f.file(lock))
  expect(f.run('--write').status).toBe(1)
  for (const invalid of [
    '{',
    {},
    [],
    { lockfileVersion: 3, packages: {} },
    { ...f.metadata, lockfileVersion: 2 },
    { ...f.metadata, packages: { '': f.metadata.packages[''] } },
  ]) {
    f.write(lock, invalid)
    expect(f.run('--write').status).toBe(1)
  }
  f.write(lock, f.metadata)
  f.write('package.json', { ...f.metadata.packages[''], version: '2' })
  expect(f.run('--write').stderr).toContain('Stale package-lock')
})

it('requires review for changes to package identity, scope and license including absent optional packages', () => {
  const f = fixture()
  const bad = (name: string, entry: unknown) => {
    f.write(lock, {
      ...f.metadata,
      packages: { ...f.metadata.packages, ['node_modules/' + name]: entry },
    })
    expect(f.run('--write').status).toBe(1)
  }
  const entry = f.metadata.packages['node_modules/runtime']
  for (const change of [
    { license: 'UNLICENSED' },
    { license: 'ISC' },
    { license: '' },
    { license: undefined },
    { version: '2.0.0' },
    { dev: true },
  ])
    bad('runtime', { ...entry, ...change })
  bad('added', entry)
  bad(linux, { ...entry, dev: true, optional: true, license: 'UNLICENSED' })
  bad(linux, undefined)
})

it('checks installed package name, version and license and rejects missing installations', () => {
  const f = fixture()
  const entry = { ...f.metadata.packages['node_modules/runtime'], name: 'runtime' }
  for (const change of [
    { name: 'other' },
    { version: '2.0.0' },
    { license: undefined },
    { license: 'ISC' },
  ]) {
    f.write('node_modules/runtime/package.json', { ...entry, ...change })
    expect(f.run('--write').stderr).toContain('differs from lock')
  }
  f.write('node_modules/runtime/package.json', entry)
  rmSync(f.file('node_modules/dev'), { recursive: true })
  expect(f.run('--write').stderr).toContain('Missing or invalid installation')
})

it('requires the resolved name for aliases and reviews nested dependencies', () => {
  const f = fixture()
  const packages = {
    ...f.metadata.packages,
    'node_modules/runtime': { ...f.metadata.packages['node_modules/runtime'], name: 'original' },
  }
  f.write(lock, { ...f.metadata, packages })
  f.write(policy, { ...f.review, shared: { 'runtime@npm:original@1.0.0': 'MIT' } })
  expect(f.run('--write').stderr).toContain('differs from lock')
  f.write('node_modules/runtime/package.json', packages['node_modules/runtime'])
  expect(f.run('--write').status).toBe(0)
  expect(f.read(output)).toContain('original@1.0.0')
  f.write('node_modules/dev/node_modules/@test/unlocked/package.json', {})
  expect(f.run('--check').stderr).toContain('Untracked installation')
})

it('fails on missing, blank or symlinked notice files, even for secondary and development notices', () => {
  const f = fixture()
  const extra = 'node_modules/runtime/ThirdPartyNoticeText.txt'
  rmSync(f.file(extra))
  expect(f.run('--write').stderr).toContain('Missing required notice')
  symlinkSync(f.file('THIRD_PARTY_NOTICES.md'), f.file(extra))
  expect(f.run('--write').stderr).toContain('regular file')
  rmSync(f.file(extra))
  f.write(extra, 'restored')
  for (const path of [
    'node_modules/runtime/LICENSE',
    'node_modules/helper/LICENCE.md',
    'node_modules/dev/THIRD-PARTY-NOTICES.md',
  ]) {
    f.write(path, '   \r\n\t ')
    expect(f.run('--write').stderr).toContain('Empty or invalid')
    f.write(path, 'restored')
  }
  rmSync(f.file('node_modules/helper/LICENCE.md'))
  expect(f.run('--write').stderr).toContain('no notice')
})

it('requires reviewed, version-specific overrides and intact static texts before updating either output', () => {
  const f = fixture()
  f.write(output, 'original')
  f.write(summary, 'original')
  for (const change of [
    { verified: false },
    { version: '2.0.0' },
    { reason: '' },
    { files: [] },
    { files: ['untracked.txt'] },
  ]) {
    const override = { ...f.review.overrides['@oxlint/binding-*'], ...change }
    f.write(policy, { ...f.review, overrides: { '@oxlint/binding-*': override } })
    expect(f.run('--strict').status).toBe(1)
  }
  f.write(policy, f.review)
  for (const value of ['changed', '', ' ']) {
    f.write('public/' + preserved, value)
    expect(f.run('--write').status).toBe(1)
  }
  rmSync(f.file('public/' + preserved))
  expect(f.run('--write').status).toBe(1)
  expect(f.read(output)).toBe('original')
  expect(f.read(summary)).toBe('original')
})
