import { defineConfig } from 'vitest/config'
import { lstatSync, readFileSync } from 'node:fs'
import vue from '@vitejs/plugin-vue'
import { publicFiles, validateBase } from './tools/release/artifact.ts'

export default defineConfig({
  base: validateBase(process.env.VITE_BASE_PATH ?? '/'),
  plugins: [
    vue(),
    {
      name: 'emberwane-public-files',
      apply: 'build',
      generateBundle() {
        if (this.environment.config.build.ssr) return
        // Finder metadata and local files in public/ must not travel with a
        // candidate. The release check independently verifies the final bytes.
        for (const directory of ['public', 'public/licenses']) {
          if (!lstatSync(directory).isDirectory()) throw Error('Invalid directory: ' + directory)
        }
        for (const fileName of publicFiles) {
          const path = 'public/' + fileName
          if (!lstatSync(path).isFile()) throw Error('Invalid public file: ' + path)
          this.emitFile({ type: 'asset', fileName, source: readFileSync(path) })
        }
      },
    },
    {
      name: 'emberwane-startup',
      apply: 'build',
      transformIndexHtml(html, context) {
        if (context.path !== '/index.html') return
        // Let the independent startup message paint during a slow CSS request.
        // The guard activates each sheet on load and mounts only after the last.
        return html
          .replace('<script type="module"', '<script data-startup-entry type="module"')
          .replaceAll('rel="stylesheet"', 'rel="stylesheet" data-startup-style media="not all"')
      },
    },
  ],
  build: {
    copyPublicDir: false,
    rolldownOptions: {
      output: {
        // Keep the two large, stable Three modules cacheable across app updates.
        codeSplitting: {
          groups: [
            // Cache the pinned figure and naming tables independently of the UI.
            {
              name: 'sky-names',
              test: /\/assets\/(stellar-identities\.csv|constellation-figures\.json)/,
            },
            { name: 'three-core', test: /\/three\/build\/three\.core\.js$/ },
            { name: 'three-webgl', test: /\/three\/build\/three\.module\.js$/ },
            // Keep the display and UI code out of the science bundle.
            {
              name: 'sky-renderer',
              test: /\/src\/renderer\/(shaders\/|aurora|landscape\.ts)/,
              includeDependenciesRecursively: false,
            },
            // Shared physics, illumination, sighting aggregation and reply validation stay
            // together. The Vue controls and prepared trajectories stay out.
            {
              name: 'science',
              test: /\/src\/(simulation\/solutions\/index|observer\/(authoredReports|skyValidation|landscape))\.ts$/,
            },
            // Checkpoint writes and explicit library actions share one lazy
            // reader. Keep these rules out of the ordinary observing code.
            {
              name: 'workspace',
              test: /\/src\/persistence\/(?!flightVersions|identity)[^/]+\.ts$/,
              includeDependenciesRecursively: false,
            },
            // Group the shared observer and UI code after reserving Three's
            // cacheable modules. Workspace validation and reconstruction stay lazy.
            { name: 'registry', minShareCount: 4 },
          ],
        },
      },
    },
  },
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/release-evidence/**'] },
    watch: { ignored: ['**/release-evidence/**'] },
  },
  test: {
    allowOnly: false,
    ...(process.env.EMBER_UNIT_REPORT
      ? { reporters: ['default', 'json'], outputFile: { json: process.env.EMBER_UNIT_REPORT } }
      : {}),
    environment: 'node',
    include: [
      'src/**/*.test.ts',
      'tools/visual/**/*.test.ts',
      'tools/perseids/**/*.test.ts',
      'tools/release/**/*.test.ts',
    ],
  },
})
