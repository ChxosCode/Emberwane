import { createHash, randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual, parseArgs } from 'node:util'

const policyPath = 'tools/release/licenses.json'
const summaryPath = 'public/THIRD_PARTY_NOTICES.txt'
const aggregatePath = 'public/licenses/npm-dependencies.txt'
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const groups = ['shared', 'helpers', 'development', 'optional']

function isObject(data) {
  return data && typeof data === 'object' && !Array.isArray(data)
}

function text(path) {
  if (!lstatSync(path).isFile()) throw Error('Expected a regular file at ' + path)
  const content = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path))
  if (!content.trim() || content.includes('\0'))
    throw Error('Empty or invalid notice or metadata at ' + path)
  return content.replace(/\r\n?/g, '\n')
}

function json(path) {
  const data = JSON.parse(text(path))
  if (!isObject(data)) throw Error('Invalid metadata at ' + path)
  return data
}

function readLock() {
  const lock = json('package-lock.json')
  const root = json('package.json')
  if (
    lock.lockfileVersion !== 3 ||
    !isObject(lock.packages) ||
    !isObject(lock.packages['']) ||
    Object.keys(lock.packages).length < 2
  )
    throw Error('Expected a populated npm v3 package lock')
  for (const key of [
    'name',
    'version',
    'dependencies',
    'devDependencies',
    'optionalDependencies',
  ]) {
    if (!isDeepStrictEqual(lock.packages[''][key], root[key]))
      throw Error('Stale package-lock.json root ' + key)
  }
  for (const name of Object.keys({ ...root.dependencies, ...root.devDependencies })) {
    if (!Object.hasOwn(lock.packages, 'node_modules/' + name))
      throw Error('Missing direct lock entry for ' + name)
  }
  return lock.packages
}

// npm installs ordinary and scoped folders, sometimes nested. Ignore its
// hidden caches and .bin links, but never silently omit an extra package.
function checkTree(packages, dir = 'node_modules') {
  const folder = lstatSync(dir, { throwIfNoEntry: false })
  if (!folder) return
  if (!folder.isDirectory()) throw Error('Invalid package directory ' + dir)
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    if (item.name.startsWith('.')) continue
    const path = dir + '/' + item.name
    if (item.isSymbolicLink()) throw Error('Unexpected package link at ' + path)
    if (!item.isDirectory()) continue
    if (item.name.startsWith('@')) checkTree(packages, path)
    else {
      if (!Object.hasOwn(packages, path)) throw Error('Untracked installation at ' + path)
      checkTree(packages, path + '/node_modules')
    }
  }
}

// Include ThirdPartyNoticeText.txt, THIRD-PARTY-NOTICES.md and THIRD-PARTY-LICENSE.
const noticePattern =
  /^(?:licen[cs]es?|copying|notices?|copyright|ofl|third[-_ ]?party[-_ ]?(?:licen[cs]es?|notices?)(?:[-_ ]?text)?)(?:[._-].*)?$/i

function preservedTexts(policy) {
  const files = new Map()
  for (const [path, hash] of Object.entries(policy.preserved)) {
    if (!/^(?:colour-LICENSE|licenses\/[\w.-]+)\.txt$/.test(path))
      throw Error('Invalid notice path ' + path)
    const file = 'public/' + path
    const content = text(file)
    if (sha256(readFileSync(file)) !== hash) throw Error('Unreviewed notice changes in ' + file)
    files.set(path, content)
  }
  for (const name of readdirSync('public/licenses')) {
    const path = 'licenses/' + name
    if (!files.has(path) && 'public/' + path !== aggregatePath)
      throw Error('Unreviewed file in public/' + path)
  }
  return files
}

function collectNotices(location, name, version, policy, preserved) {
  const notices = readdirSync(location)
    .filter((file) => noticePattern.test(file))
    .sort()
    .map((file) => ({ file, content: text(join(location, file)) }))
  for (const file of policy.requiredFiles[name] ?? []) {
    if (!notices.some((notice) => notice.file === file))
      throw Error('Missing required notice ' + location + '/' + file)
  }
  if (notices.length) return { notices }

  // Wildcards cover only platform suffixes. Each exact binding and version
  // must independently pass the reviewed package inventory below.
  const key = name.replace(/^(@(?:oxlint|rolldown)\/binding-).+$/, '$1*')
  const override = policy.overrides[key]
  if (
    override?.verified !== true ||
    override.version !== version ||
    !override.reason?.trim() ||
    !Array.isArray(override.files) ||
    !override.files.length
  )
    throw Error(name + '@' + version + ' has no notice or reviewed override')
  for (const file of override.files) {
    const content = preserved.get(file)
    if (!content) throw Error('Unreviewed override file ' + file)
    notices.push({ file, content })
  }
  return { notices, override: override.reason }
}

function collect() {
  const packages = readLock()
  checkTree(packages)
  const policy = json(policyPath)
  const preserved = preservedTexts(policy)
  const remaining = new Set(
    groups.flatMap((group) => Object.keys(policy[group]).map((id) => group + '/' + id)),
  )
  const installed = []
  const skipped = []
  for (const location of Object.keys(packages).sort()) {
    if (!location) continue
    const meta = packages[location]
    if (
      !/^node_modules\/(?:@[\w.-]+\/)?[\w-][\w.-]*(?:\/node_modules\/(?:@[\w.-]+\/)?[\w-][\w.-]*)*$/.test(
        location,
      ) ||
      !isObject(meta) ||
      ('name' in meta && (typeof meta.name !== 'string' || !meta.name.trim())) ||
      typeof meta.version !== 'string' ||
      !meta.version ||
      typeof meta.license !== 'string' ||
      !meta.license.trim() ||
      ['dev', 'optional'].some((key) => key in meta && typeof meta[key] !== 'boolean')
    )
      throw Error('Invalid package metadata in lock at ' + location)

    const { version, license } = meta
    const name = meta.name ?? location.split('node_modules/').at(-1)
    // Keep the installation path to distinguish nested copies and include
    // the resolved name for npm aliases.
    const id =
      location.slice('node_modules/'.length) + (meta.name ? '@npm:' + name : '') + '@' + version
    const group = !meta.dev
      ? 'shared'
      : meta.optional
        ? 'optional'
        : Object.hasOwn(policy.helpers, id)
          ? 'helpers'
          : 'development'
    if (!remaining.delete(group + '/' + id) || policy[group][id] !== license)
      throw Error('Review ' + id + ' (' + group + ', ' + license + ') in ' + policyPath)

    const directory = lstatSync(location, { throwIfNoEntry: false })
    if (!directory && group === 'optional') {
      skipped.push(id)
      continue
    }
    if (!directory?.isDirectory()) throw Error('Missing or invalid installation at ' + location)
    const actual = json(join(location, 'package.json'))
    if (actual.name !== name || actual.version !== version || actual.license !== license)
      throw Error('Installed name, version or license differs from lock at ' + location)

    installed.push({
      location,
      name,
      version,
      license,
      group,
      ...collectNotices(location, name, version, policy, preserved),
    })
  }
  if (remaining.size) throw Error('Missing reviewed lock entries: ' + [...remaining].join(', '))
  if (!installed.some((p) => p.group === 'shared')) throw Error('No shared dependencies')
  return { installed, skipped }
}

function render(packages, publicNotice) {
  const sections = publicNotice
    ? [
        'Emberwane — Third-party software notices',
        'Includes the production and shared dependency tree and the build tools',
        'whose helpers may be bundled with the application. Some packages are',
        'listed conservatively. Each component retains its upstream terms.',
      ]
    : ['Emberwane — Installed development packages and build helpers']
  for (const p of packages) {
    sections.push(
      '',
      '='.repeat(72),
      p.name + '@' + p.version,
      'Location: ' + p.location,
      'Declared license: ' + p.license,
    )
    if (p.group === 'helpers') sections.push('Build helper')
    if (p.override) sections.push('Preserved notice: ' + p.override)
    for (const { file, content } of p.notices)
      sections.push('', '--- ' + file + ' ---', '', content.trimEnd())
  }
  return sections.join('\n') + '\n'
}

function audit(installed, skipped) {
  const folder =
    process.env.EMBER_LICENSE_AUDIT_DIR ||
    join(
      'release-evidence',
      new Date().toISOString().replaceAll(':', '-') + '-licenses-' + randomUUID().slice(0, 8),
    )
  const inventory = installed.map(({ notices, ...pkg }) => ({
    ...pkg,
    notices: notices.map(({ file, content }) => ({ file, sha256: sha256(content) })),
  }))
  mkdirSync(folder, { recursive: true })
  writeFileSync(
    join(folder, 'inventory.json'),
    JSON.stringify({ installed: inventory, skipped }, null, 2) + '\n',
    { flag: 'wx' },
  )
  writeFileSync(
    join(folder, 'development-notices.txt'),
    render(
      installed.filter((p) => p.group !== 'shared'),
      false,
    ),
    { flag: 'wx' },
  )
  console.log('License audit: ' + folder)
}

function main() {
  const { values } = parseArgs({
    options: {
      check: { type: 'boolean' },
      write: { type: 'boolean' },
      strict: { type: 'boolean' },
      audit: { type: 'boolean' },
    },
  })
  if (values.check && values.write) throw Error('Choose either --check or --write')
  // Validation always fails closed. Keep the former --strict generation command.
  const write = values.write || (values.strict && !values.check)
  const { installed, skipped } = collect()
  const distributed = installed.filter((p) => p.group === 'shared' || p.group === 'helpers')
  const notices = [
    [aggregatePath, render(distributed, true)],
    [summaryPath, text('THIRD_PARTY_NOTICES.md')],
  ]
  for (const [file, content] of notices) {
    const existing = lstatSync(file, { throwIfNoEntry: false })
    if (existing && !existing.isFile()) throw Error('Expected a regular file at ' + file)
    if (!write && (!existing || !readFileSync(file).equals(Buffer.from(content))))
      throw Error(
        'Stale or missing ' + file + '. Review the sources and run npm run licenses:generate.',
      )
  }
  if (write) for (const [file, content] of notices) writeFileSync(file, content)
  if (values.audit) audit(installed, skipped)
  console.log(
    'Checked ' +
      installed.length +
      ' installed packages, including ' +
      installed.filter((p) => p.override).length +
      ' preserved overrides. Skipped ' +
      skipped.length +
      ' absent optional development packages.',
  )
  console.log(
    (write ? 'Generated' : 'Verified') +
      ' both public notices covering ' +
      distributed.length +
      ' packages.',
  )
}

try {
  main()
} catch (error) {
  console.error('License validation failed: ' + error.message)
  process.exitCode = 1
}
