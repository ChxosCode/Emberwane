import { once } from 'node:events'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { relative, resolve, sep } from 'node:path'
import { allowFault, expect, test as base } from '../tools/release/browser'
import { mediaType } from '../tools/release/media'

// Serve only real files from the two builds. Never expose the enclosing
// evidence directory or turn a missing script into a successful HTML page.
function inventory(root: string) {
  const files = new Map<string, string>()
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (entry.isSymbolicLink()) throw Error('Symbolic link in comparison build')
    if (!entry.isFile()) continue
    const path = resolve(entry.parentPath, entry.name)
    files.set('/' + relative(root, path).split(sep).join('/'), path)
  }
  return files
}

function incomplete(reason: string): never {
  base.info().annotations.push({ type: 'incomplete', description: reason })
  base.skip(true, reason)
  throw Error(reason)
}

type Build = 'prior' | 'candidate'
type Request = { build: Build; path: string; status: 200 | 404; source: Build | null }
type Target =
  | 'FlightInspector'
  | 'RecoveryInspector'
  | 'TrainInspector'
  | 'physics.worker'
  | 'visibility.worker'

interface Visit {
  switchToCandidate(target: Target): void
  expectMissing(): void
  expectReopened(): void
}

export const test = base.extend<{ visit: Visit }>({
  visit: async ({ page }, use, info) => {
    const priorDir = process.env.EMBER_PRIOR_DIST
    if (!priorDir) incomplete('No earlier build for update rehearsal')
    const prior = inventory(priorDir)
    const candidate = inventory(process.env.EMBER_DIST ?? 'dist')
    let build: Build = 'prior'
    const journal: Request[] = []
    let oldPath = '',
      newPath = ''
    let target: Target | undefined
    let reloading = false
    function script(files: Map<string, string>, stem: string) {
      const matches = [...files.keys()].filter(
        (path) => path.startsWith('/assets/' + stem + '-') && path.endsWith('.js'),
      )
      if (matches.length !== 1) incomplete('Expected one script for ' + stem)
      return matches[0]!
    }
    const server = createServer((req, res) => {
      const requested = req.url?.split('?')[0] ?? ''
      const path = requested === '/' ? '/index.html' : requested
      const retired = build === 'candidate' && !reloading && prior.has(path) && !candidate.has(path)
      // The old page normally needs Flight and the physics worker together.
      // Keep only its other old assets available in the worker-only exercise.
      const retained = retired && target === 'physics.worker' && path !== oldPath
      const source = build === 'prior' || retained ? 'prior' : 'candidate'
      const file = (source === 'prior' ? prior : candidate).get(path)
      journal.push({ build, path, status: file ? 200 : 404, source: file ? source : null })
      if (!file) {
        if (retired) allowFault(page, origin + path)
        res
          .writeHead(404, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' })
          .end('Missing file')
        return
      }
      const cache = path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'
      res
        .writeHead(200, { 'Content-Type': mediaType(file), 'Cache-Control': cache })
        .end(readFileSync(file))
    })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const address = server.address()
    if (!address || typeof address === 'string') throw Error('Missing loopback port')
    const origin = 'http://127.0.0.1:' + address.port
    const served = (version: Build, path: string, status = 200) =>
      journal.some((r) => r.build === version && r.path === path && r.status === status)
    try {
      await page.goto(origin + '/')
      await use({
        switchToCandidate(next) {
          target = next
          oldPath = script(prior, target)
          newPath = script(candidate, target)
          expect(served('prior', script(prior, 'index'))).toBe(true)
          if (candidate.has(oldPath) || prior.has(newPath))
            incomplete('No retired target for ' + target)
          if (served('prior', oldPath))
            incomplete(target + ' was already loaded before switching builds')
          build = 'candidate'
        },
        expectMissing() {
          expect(journal.filter((r) => r.path === '/index.html')).toHaveLength(1)
          if (!served('candidate', oldPath, 404)) incomplete('No retired request for ' + oldPath)
          expect(served('candidate', newPath)).toBe(false)
          reloading = true
        },
        expectReopened() {
          expect(journal.filter((r) => r.path === '/index.html')).toHaveLength(2)
          expect(served('candidate', '/index.html')).toBe(true)
          expect(served('candidate', script(candidate, 'index'))).toBe(true)
          expect(served('candidate', newPath)).toBe(true)
          const reload = journal.findIndex(
            (r) => r.build === 'candidate' && r.path === '/index.html',
          )
          expect(
            journal.slice(reload).filter((r) => r.status !== 200 || r.source !== 'candidate'),
          ).toEqual([])
        },
      })
    } finally {
      const closed = once(server, 'close')
      server.close()
      server.closeAllConnections()
      await closed
      const path = info.outputPath('update-requests.json')
      writeFileSync(path, JSON.stringify({ target, oldPath, newPath, journal }, null, 2) + '\n')
      await info.attach('update-requests.json', {
        contentType: 'application/json',
        path,
      })
    }
  },
})
