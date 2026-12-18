import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// A change to the publish boundary must be reviewed alongside the workflow.
// Check the source as shipped, including job/step placement of the conditions.
const workflow = readFileSync('.github/workflows/deploy.yml', 'utf8').replaceAll('\r\n', '\n')
const validate = workflow.slice(workflow.indexOf('\n  validate:'), workflow.indexOf('\n  deploy:'))
const deploy = workflow.slice(workflow.indexOf('\n  deploy:'))
const manual = "github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'"

it('validates pushes and permits only a manual main run to upload and publish', () => {
  expect(workflow).toContain('on:\n  push:\n    branches: [main]\n  workflow_dispatch:\n')
  expect([...workflow.matchAll(/^  ([\w-]+):$/gm)].map((match) => match[1])).toEqual([
    'push',
    'workflow_dispatch',
    'validate',
    'deploy',
  ])
  expect(validate).toContain(
    '        if: ' + manual + '\n        uses: actions/upload-pages-artifact@',
  )
  expect(deploy).toContain('  deploy:\n    if: ' + manual + '\n    needs: validate\n')
  expect(deploy).toContain('    concurrency:\n      group: pages\n      cancel-in-progress: false')
  expect(deploy).toContain('      name: github-pages')
  expect(deploy).toContain('uses: actions/deploy-pages@')
  expect(deploy).not.toContain('run:')
})

it('only the isolated deploy job has Pages and OIDC permissions', () => {
  expect(workflow).toContain('\npermissions: {}\n')
  expect(validate).toContain('    permissions:\n      contents: read\n    steps:')
  expect(validate).not.toMatch(/\bwrite\b/)
  expect(validate).toContain('persist-credentials: false')
  expect(deploy).toContain(
    '    permissions:\n      pages: write\n      id-token: write\n    concurrency:',
  )
  const actions = [...workflow.matchAll(/^ +uses: (\S+)/gm)].map((match) => match[1])
  expect(actions).toHaveLength(4)
  for (const action of actions) expect(action).toMatch(/^actions\/[\w-]+@[\da-f]{40}$/)
})

it('uploads only the Pages files tested by the same run', () => {
  expect(validate).toContain('node-version-file: .nvmrc')
  expect(validate).toContain(
    'run: npm run check\n        env:\n          VITE_BASE_PATH: /Emberwane/',
  )
  expect(validate).toContain('id: verify\n        run: npm run check:pages')
  expect(validate).toContain('path: ${{ steps.verify.outputs.artifact }}')
  expect(validate.slice(validate.indexOf('run: npm run check:pages') + 1)).not.toContain('run:')
  const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts
  expect(scripts.prebuild).toBe('npm run licenses:check')
  expect(scripts['licenses:check']).toContain('--check')
  expect(scripts.check).toContain('npm run build')
})
