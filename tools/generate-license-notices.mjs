
import fs from 'node:fs'
import path from 'node:path'

const lock = JSON.parse(
  fs.readFileSync('package-lock.json', 'utf8'),
)

const outputDir = 'public/licenses'
const outputFile = path.join(outputDir, 'npm-dependencies.txt')

const sections = [
  'Emberwane — Third-Party Software Notices',
  '',
  'This document contains license notices for installed npm dependencies.',
  'Each dependency remains subject to its respective upstream license.',
  '',
]

const missing = []
const review = []

// Explicitly preserved upstream license files.
const overrides = [
  {
    pattern: /^astronomy-engine$/,
    version: '2.1.19',
    files: ['astronomy-engine-MIT.txt'],
    verified: true,
    reason: 'MIT license extracted from the upstream JavaScript header.',
  },
  {
    pattern: /^@oxlint\/binding-/,
    version: '1.97.0',
    files: ['oxlint-MIT.txt'],
    verified: true,
    reason: 'MIT metadata and upstream repository verified; parent license preserved.',
  },
  {
    pattern: /^@rolldown\/binding-/,
    version: '1.4.0',
    files: [
      'rolldown-MIT.txt',
      'rolldown-THIRD-PARTY-LICENSE.txt',
    ],
    verified: true,
    reason: 'MIT metadata and upstream repository verified; parent notices preserved.',
  },
]

const licensePattern =
  /^(licen[cs]e|copying|notice|copyright|ofl|third[-_ ]party[-_ ]licen[cs]e)([._-].*)?$/i

let processed = 0
let overrideCount = 0
let skipped = 0

for (const [location, meta] of Object.entries(lock.packages ?? {})) {
  if (!location.startsWith('node_modules/')) continue

  const name = location.split('node_modules/').at(-1)
  const version = meta.version ?? 'UNKNOWN'
  const identifier = `${name}@${version}`
  const category = meta.dev
    ? 'Development'
    : 'Production / shared'

  if (!fs.existsSync(location)) {
    if (meta.optional) {
      skipped++
      continue
    }

    missing.push(`${identifier}: package not installed`)
    continue
  }

  processed++

  const notices = fs
    .readdirSync(location)
    .filter((filename) => {
      const file = path.join(location, filename)

      return (
        licensePattern.test(filename) &&
        fs.statSync(file).isFile()
      )
    })
    .sort()
    .map((filename) => ({
      filename,
      content: fs.readFileSync(
        path.join(location, filename),
        'utf8',
      ),
    }))

  if (notices.length === 0) {
    const override = overrides.find(
      (entry) => entry.pattern.test(name),
    )

    if (override && override.version === version) {
      const files = override.files.map((filename) =>
        path.join(outputDir, filename),
      )

      if (files.every((file) => fs.existsSync(file))) {
        overrideCount++

        for (const file of files) {
          notices.push({
            filename: path.basename(file),
            content: fs.readFileSync(file, 'utf8'),
          })
        }

        if (!override.verified) {
          review.push(`${identifier}: ${override.reason}`)
        }
      } else {
        missing.push(`${identifier}: override files missing`)
      }
    } else if (override) {
      missing.push(
        `${identifier}: override requires version review`,
      )
    } else {
      missing.push(`${identifier}: no license or notice found`)
    }
  }

  sections.push(
    '',
    '='.repeat(72),
    identifier,
    `Location: ${location}`,
    `Category: ${category}`,
    `Declared license: ${meta.license ?? 'UNKNOWN'}`,
    '',
  )

  if (!meta.license) {
    review.push(`${identifier}: missing license metadata`)
  }

  if (notices.length === 0) {
    sections.push('LICENSE NOTICE REQUIRES MANUAL REVIEW')
  }

  for (const notice of notices) {
    sections.push(
      `--- ${notice.filename} ---`,
      '',
      notice.content.trimEnd(),
      '',
    )
  }
}

if (review.length || missing.length) {
  sections.push(
    '',
    '='.repeat(72),
    'OUTSTANDING LICENSE REVIEW',
    '',
    ...review,
    ...missing,
  )
}

fs.mkdirSync(outputDir, { recursive: true })

fs.writeFileSync(
  outputFile,
  sections.join('\n') + '\n',
  'utf8',
)

console.log('')
console.log('Emberwane license notice generation')
console.log('-----------------------------------')
console.log(`Packages processed:     ${processed}`)
console.log(`Manual overrides:       ${overrideCount}`)
console.log(`Optional packages skipped: ${skipped}`)
console.log(`Pending verification:   ${review.length}`)
console.log(`Missing notices:        ${missing.length}`)
console.log(`Output: ${outputFile}`)

if (review.length) {
  console.warn('\nPending upstream verification:')

  for (const entry of review) {
    console.warn(`  - ${entry}`)
  }
}

if (missing.length) {
  console.error('\nManual review required:')

  for (const entry of missing) {
    console.error(`  - ${entry}`)
  }
}

const strict = process.argv.includes('--strict')

if (missing.length || (strict && review.length)) {
  process.exitCode = 1
} else if (!review.length) {
  console.log('\nAll installed dependency notices collected.')
}
