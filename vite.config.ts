import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  base: '/Emberwane/',
  plugins: [
    vue(),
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
