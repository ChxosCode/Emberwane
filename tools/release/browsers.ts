import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { sha256 } from './artifact.ts'
import { checkEngine } from './browserEngine.ts'
import { deviceCandidate, engines, engineResult } from './deviceCandidate.ts'
import { createRun, pass } from './record.ts'
import { serve } from './server.ts'

const args = process.argv.slice(2)
const run = createRun(resolve('release-evidence'), 'browsers')
console.log('Evidence: ' + run.dir)
const servers: Awaited<ReturnType<typeof serve>>[] = []
const ports: NodeJS.ProcessEnv = {}

async function main() {
  const git = (...params: string[]) => execFileSync('git', params, { encoding: 'utf8' }).trim()
  const pair = deviceCandidate(args)
  const { report } = run
  report.commit = pair.release.commit
  report.tree = pair.release.tree
  report.lockSHA256 = pair.release.lock
  report.environment.runnerRevision = git('rev-parse', 'HEAD')
  report.environment.workingTree = git('status', '--porcelain') ? 'modified' : 'clean'
  report.environment.playwright = JSON.parse(
    readFileSync('node_modules/@playwright/test/package.json', 'utf8'),
  ).version
  if (
    git('rev-parse', report.commit + '^{tree}') !== report.tree ||
    sha256(readFileSync('package-lock.json')) !== report.lockSHA256
  )
    throw Error('Candidate tree or test toolchain mismatch')
  for (const [name, build] of Object.entries(pair)) {
    const server = await serve(build.root, 0, build.base, build.inventory.digest)
    servers.push(server)
    const address = server.address()
    if (!address || typeof address === 'string') throw Error('Missing local address')
    ports['EMBER_PORT_' + name] = String(address.port)
    await run.check(name + '-candidate', () =>
      pass(build.base + ' · ' + build.id + ' · SHA-256 ' + build.inventory.digest),
    )
  }
  for (const engine of engines)
    await checkEngine(run, engine, {
      config: 'playwright.browsers.config.ts',
      env: ports,
      inspect: engineResult,
    })
  await run.check('final-integrity', () => {
    const current = deviceCandidate(args)
    for (const name of ['release', 'pages'] as const)
      if (
        current[name].inventory.digest !== pair[name].inventory.digest ||
        current[name].commit !== report.commit
      )
        throw Error('Changed ' + name + ' build during verification')
    return pass('Both inventories still match their verified builds')
  })
}

try {
  await main()
} catch (error) {
  await run.check('browser-error', () => {
    throw error
  })
} finally {
  await run.check('cleanup', async () => {
    await Promise.all(
      servers.map((server) => new Promise<void>((done) => server.close(() => done()))),
    )
    return pass('Local servers stopped and temporary profiles retired')
  })
  const result = run.finish()
  console.log('Browser verification · ' + result.engineering + ' · ' + join(run.dir, 'summary.md'))
  process.exitCode = result.code
}
