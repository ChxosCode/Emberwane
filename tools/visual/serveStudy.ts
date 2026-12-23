import { mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { parseArgs } from 'node:util'
import vue from '@vitejs/plugin-vue'
import { build } from 'vite'
import { serve } from '../release/server.ts'
import type { Plugin } from 'vite'

export async function serveStudy(
  name: string,
  defaultPort: number,
  plugin: Plugin,
  overlay = false,
) {
  const { values } = parseArgs({
    options: { port: { type: 'string', default: String(defaultPort) } },
  })
  const port = Number(values.port)
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('Invalid local port')
  const dir = mkdtempSync(join(tmpdir(), 'emberwane-study-'))
  try {
    const entry = 'tools/visual/' + name + '/index.html'
    const controls = 'e2e/fixtures/scenario.html'
    await build({
      configFile: false,
      logLevel: 'error',
      publicDir: false,
      plugins: [vue(), plugin],
      build: {
        outDir: dir,
        rollupOptions: { input: overlay ? [resolve(entry), resolve(controls)] : [resolve(entry)] },
      },
    })
    const root = join(dir, 'study')
    mkdirSync(root)
    renameSync(join(dir, 'assets'), join(root, 'assets'))
    renameSync(join(dir, entry), join(root, 'index.html'))
    if (overlay) renameSync(join(dir, controls), join(root, 'overlay.html'))
    // Snapshot only compiled files into memory. No source or local drafts.
    const server = await serve(root, port)
    const address = server.address()
    if (!address || typeof address === 'string') throw Error('No local URL')
    console.log(name + ' study · http://127.0.0.1:' + address.port + '/')
    console.log('Leave this command running while reviewing. Press Ctrl+C to stop.')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
