import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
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
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tools/visual/**/*.test.ts', 'tools/perseids/**/*.test.ts'],
  },
})
