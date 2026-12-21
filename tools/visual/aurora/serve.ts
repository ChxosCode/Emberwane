import { mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { parseArgs } from 'node:util'
import vue from '@vitejs/plugin-vue'
import { build } from 'vite'
import { serve } from '../../release/server.ts'
import { auroraStudy } from './plugin.ts'

const { values } = parseArgs({ options: { port: { type: 'string', default: '5195' } } })
const port = Number(values.port)
if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('Invalid local port')
const dir = mkdtempSync(join(tmpdir(), 'emberwane-aurora-'))
try {
  const entry = 'tools/visual/aurora/index.html'
  const controls = 'e2e/fixtures/scenario.html'
  await build({
    configFile: false,
    logLevel: 'error',
    publicDir: false,
    plugins: [vue(), auroraStudy()],
    build: { outDir: dir, rollupOptions: { input: [resolve(entry), resolve(controls)] } },
  })
  const root = join(dir, 'study')
  mkdirSync(root)
  renameSync(join(dir, 'assets'), join(root, 'assets'))
  renameSync(join(dir, entry), join(root, 'index.html'))
  renameSync(join(dir, controls), join(root, 'overlay.html'))
  // Snapshot only compiled files into memory. No source or local drafts.
  const server = await serve(root, port)
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('No local URL')
  console.log('Aurora study · http://127.0.0.1:' + address.port + '/')
  console.log('Leave this command running while reviewing. Press Ctrl+C to stop.')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
