import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { once } from 'node:events'
import { inventory, sha256, validateBase, type Inventory } from './artifact.ts'

// Only ordinary files in the candidate are addressable. No directory browsing,
// source tree, SPA fallback, redirects, or paths into sibling evidence.
export async function serve(root: string, port = 0, base = '/', expectedDigest?: string) {
  validateBase(base)
  // Keep the verified bytes in memory. A later replacement on disk must
  // never let a request follow a symlink outside the distribution.
  const snapshot = inventory(root)
  if (expectedDigest && snapshot.digest !== expectedDigest)
    throw Error('Unexpected server inventory')
  const files = new Map(
    snapshot.files.map((file) => {
      const bytes = readFileSync(join(root, file.path))
      if (sha256(bytes) !== file.sha256) throw Error('Changed while serving: ' + file.path)
      return [base + file.path, { bytes, type: file.type }] as const
    }),
  )
  const server = createServer((request, response) => {
    const path = (request.url ?? '').split('?')[0]
    const file = files.get(path === base ? base + 'index.html' : (path ?? ''))
    if (!file) return response.writeHead(404, { 'Content-Type': 'text/plain' }).end('Missing file')
    response.writeHead(200, {
      'Content-Type': file.type,
      'Cache-Control': 'no-store',
      'Content-Length': file.bytes.length,
    })
    response.end(file.bytes)
  })
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
  return server
}
export async function verifyServed(root: string, expected: Inventory, base = '/') {
  const server = await serve(root, 0, base)
  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw Error('Missing local address')
    const origin = 'http://127.0.0.1:' + address.port
    for (const file of expected.files) {
      const result = await fetch(origin + base + file.path, { redirect: 'error' })
      if (
        result.status !== 200 ||
        result.headers.get('content-type') !== file.type ||
        sha256(new Uint8Array(await result.arrayBuffer())) !== file.sha256
      )
        throw Error('Unexpected served bytes or content type: ' + file.path)
    }
    const index = expected.files.find((file) => file.path === 'index.html')
    if (!index) throw Error('Missing entry HTML')
    for (const query of ['', '?demo']) {
      const result = await fetch(origin + base + query, { redirect: 'error' })
      if (
        result.status !== 200 ||
        sha256(new Uint8Array(await result.arrayBuffer())) !== index.sha256
      )
        throw Error('Bad directory entry: ' + base + query)
    }
    const unavailable = [
      'assets/retired.js',
      'assets/retired.css',
      'licenses/missing.txt',
      'src/main.ts',
      '@vite/client',
      'e2e/fixtures/shower.html',
      'tools/visual/index.html',
      'release-evidence/summary.md',
    ].map((path) => base + path)
    if (base !== '/')
      unavailable.push('/', base.slice(0, -1), ...expected.files.map((file) => '/' + file.path))
    for (const url of unavailable) {
      const response = await fetch(origin + url, { redirect: 'error' })
      if (response.status !== 404 || (await response.text()).includes('<!doctype'))
        throw Error('Bad missing resource response: ' + url)
    }
    return { verified: expected.files.length, unavailable }
  } finally {
    server.close()
  }
}
