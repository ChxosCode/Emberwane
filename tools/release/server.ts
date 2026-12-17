import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { once } from 'node:events'
import { inventory, sha256, type Inventory } from './artifact.ts'

// Only ordinary files in the candidate are addressable. No directory browsing,
// source tree, SPA fallback, redirects, or paths into sibling evidence.
export async function serve(root: string, port = 0) {
  const files = new Map(inventory(root).files.map((f) => ['/' + f.path, f] as const))
  const server = createServer((request, response) => {
    const path = (request.url ?? '').split('?')[0]
    const file = files.get(path === '/' ? '/index.html' : (path ?? ''))
    if (!file) return response.writeHead(404, { 'Content-Type': 'text/plain' }).end('Missing file')
    try {
      const bytes = readFileSync(join(root, file.path))
      response.writeHead(200, {
        'Content-Type': file.type,
        'Cache-Control': 'no-store',
        'Content-Length': bytes.length,
      })
      response.end(bytes)
    } catch {
      response.writeHead(500).end()
    }
  })
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
  return server
}
export async function verifyServed(root: string, expected: Inventory) {
  const server = await serve(root)
  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw Error('Missing local address')
    const origin = 'http://127.0.0.1:' + address.port
    for (const file of expected.files) {
      const result = await fetch(origin + '/' + file.path)
      if (
        result.status !== 200 ||
        result.headers.get('content-type') !== file.type ||
        sha256(new Uint8Array(await result.arrayBuffer())) !== file.sha256
      )
        throw Error('Unexpected served bytes or content type: ' + file.path)
    }
    const unavailable = [
      '/assets/retired.js',
      '/assets/retired.css',
      '/src/main.ts',
      '/@vite/client',
      '/e2e/fixtures/shower.html',
      '/tools/visual/index.html',
      '/release-evidence/summary.md',
    ]
    for (const url of unavailable) {
      const response = await fetch(origin + url)
      if (response.status !== 404 || (await response.text()).includes('<!doctype'))
        throw Error('Bad missing resource response: ' + url)
    }
    return { verified: expected.files.length, unavailable }
  } finally {
    server.close()
  }
}
