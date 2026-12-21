import { createWriteStream, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { deepStrictEqual } from 'node:assert'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { unchanged, type Inventory } from './artifact.ts'

export type Status = 'pass' | 'fail' | 'review required' | 'incomplete' | 'not applicable'
export interface Outcome {
  status: Status
  detail: string
  // Older suites loaded by --ref still report their reviewed guide defects
  // as exit 2. The current suite treats all guide failures as exit 1.
  owner?: 'Gold B'
  data?: unknown
}
interface Step extends Outcome {
  id: string
  startedUtc: string
  durationMs?: number
  command?: string
  log?: string
  exit?: number | null
}
interface Report {
  schema: 1
  id: string
  mode: string
  startedUtc: string
  finishedUtc?: string
  environment: Record<string, string>
  commit?: string
  tree?: string
  lockSHA256?: string
  prior?: string
  artifact?: Pick<Inventory, 'digest' | 'bytes'> & { count: number }
  steps: Step[]
  warnings: string[]
}
export function conclusion(steps: Outcome[], finished: boolean) {
  const failed = steps.some((s) => s.status === 'fail' && s.owner !== 'Gold B')
  const review = steps.some((s) => s.status === 'review required')
  const incomplete =
    !finished ||
    !steps.some((s) => s.status === 'pass') ||
    steps.some((s) => s.status === 'incomplete')
  const blocked = steps.some((s) => s.status === 'fail' && s.owner === 'Gold B')
  const engineering: Status = failed
    ? 'fail'
    : incomplete
      ? 'incomplete'
      : review
        ? 'review required'
        : 'pass'
  const code = failed ? 1 : incomplete || review ? 3 : blocked ? 2 : 0
  return { engineering, release: code ? 'blocked' : 'automated checks passed', code }
}

export const pass = (detail: string, data?: unknown): Outcome => ({ status: 'pass', detail, data })
export function resultError(error: unknown): Outcome {
  return { status: 'fail', detail: error instanceof Error ? error.message : String(error) }
}
export function save(dir: string, name: string, body: string) {
  const path = join(dir, name)
  writeFileSync(path + '.tmp', body)
  renameSync(path + '.tmp', path)
}

export function createRun(base: string, mode: string) {
  const startedUtc = new Date().toISOString()
  const id = startedUtc.replaceAll(':', '-') + '-' + mode + '-' + randomUUID().slice(0, 8)
  const dir = join(base, id)
  mkdirSync(base, { recursive: true })
  mkdirSync(dir)
  const report: Report = {
    schema: 1,
    id,
    mode,
    startedUtc,
    environment: { platform: process.platform, arch: process.arch, node: process.version },
    steps: [],
    warnings: [],
  }
  let artifact: { root: string; expected: Inventory } | undefined
  function persist() {
    const result = conclusion(report.steps, !!report.finishedUtc)
    save(
      dir,
      'manifest.json',
      JSON.stringify(
        {
          ...report,
          ...result,
          launchAuthorized: false,
          outstanding: {
            'Gold B': 'First-time usability and newcomer testing',
            'Gold C': 'Motion review, devices and accessibility',
            'Gold D': 'Security, attribution, hosting and launch approval',
          },
        },
        null,
        2,
      ) + '\n',
    )
    const summary = [
      '# Emberwane · ' + id,
      '',
      '**' +
        (mode === 'release' ? 'Engineering verification' : 'Selected checks') +
        ' · ' +
        result.engineering +
        '**',
      mode === 'release'
        ? '**Release · ' + result.release + '**'
        : mode === 'browsers'
          ? 'Browser preparation only. Native browsers, physical devices and hosted delivery require separate checks.'
          : mode === 'qualification'
            ? 'Desktop performance qualification. Physical device and hosted checks remain separate.'
            : 'Standalone run. Full release verification remains outstanding.',
      '',
      'Exit code ' + result.code + ' · ' + (report.finishedUtc ?? 'Incomplete run'),
      '',
      'Revision `' + (report.commit ?? 'unresolved') + '`',
      ...(report.artifact
        ? [
            '',
            '[Candidate inventory](artifact/files.json) · ' +
              report.artifact.count +
              ' files · ' +
              report.artifact.bytes +
              ' bytes',
            '',
            'SHA-256 `' + report.artifact.digest + '`',
          ]
        : []),
      '',
      '| Stage | Result | Evidence |',
      '| --- | --- | --- |',
      ...report.steps.map(
        (s) =>
          '| ' +
          (s.log ? '[' + s.id + '](' + s.log + ')' : s.id) +
          ' | ' +
          s.status +
          ' | ' +
          s.detail.replaceAll('|', '/').replaceAll('\n', ' ').slice(0, 450) +
          ' |',
      ),
      '',
      ...report.warnings.map((w) => '- ' + w),
      ...((mode === 'transfer' || mode === 'persistence') &&
      report.steps.some((step) => step.id === 'exchange' && step.status === 'pass')
        ? [
            '[Shared skies and replay comparisons](transfer.md) · [Measurements](measurements.json)',
            '',
          ]
        : []),
      ...(mode === 'persistence' &&
      report.steps.some((s) => s.id === 'journeys' && s.status === 'pass')
        ? [
            '[Persistence, upgrades and transfer](persistence.md) · [Journey evidence](journeys.json)',
            '',
          ]
        : []),
      ...(mode === 'durability' &&
      report.steps.some((step) => step.id === 'measurements' && step.status === 'pass')
        ? ['[Workspace restarts](durability.md) · [Measurements](measurements.json)', '']
        : []),
      ...(mode === 'authored' &&
      report.steps.some((step) => step.id === 'authored-parity' && step.status === 'pass')
        ? [
            '[Authored references and images](authored.md) · [Measurement pairs](authored.json) · [Reference inventory](reference-files.json)',
            '',
          ]
        : []),
      ...(mode === 'm9' &&
      report.steps.some((s) => s.id === 'm9-performance' && s.status !== 'fail')
        ? [
            '[Combined sky timings and retention](m9.md) · [Per-window measurements](timing-data.json)',
            '',
          ]
        : []),
      ...(mode === 'replay'
        ? [
            '[Replay matrix and sky captures](replay.md) · [Measurement pairs](measurements.json)',
            '',
          ]
        : []),
      '',
      ...(report.steps.some((s) => s.id === 'download-links')
        ? ['[Guide findings](guides.json)', '']
        : []),
      'See [manifest.json](manifest.json) for environment, commands, timings and detailed findings.',
      '',
      '## Manual review and launch',
      '',
      'This report does not authorize publication.',
      '',
      '- Gold B requires a separate five-person study on the approved tester build.',
      '- Gold C owns motion review, physical devices, accessibility, resize notifications and performance budgets.',
      '- Gold D owns hosted verification, security, attribution and the release decision.',
      '',
    ]
    save(dir, 'summary.md', summary.join('\n'))
    return result
  }
  function begin(id: string, command?: string) {
    if (report.steps.some((s) => s.id === id)) throw Error('Repeated stage ' + id)
    const step: Step = {
      id,
      status: 'incomplete',
      detail: 'Interrupted or running',
      startedUtc: new Date().toISOString(),
    }
    if (command) {
      step.command = command
      step.log = id + '.log'
    }
    report.steps.push(step)
    persist()
    console.log('Starting ' + id)
    return step
  }
  function end(step: Step, result: Outcome) {
    Object.assign(step, result)
    step.durationMs = Date.now() - Date.parse(step.startedUtc)
    persist()
    console.log(step.id + ' · ' + step.status + ' · ' + step.detail)
    return step.status === 'pass'
  }
  async function check(id: string, action: () => Outcome | Promise<Outcome>) {
    const step = begin(id)
    try {
      return end(step, await action())
    } catch (error) {
      return end(step, resultError(error))
    }
  }
  function verify() {
    if (!artifact) return
    unchanged(artifact.root, artifact.expected)
    deepStrictEqual(
      JSON.parse(readFileSync(join(dir, 'artifact', 'files.json'), 'utf8')),
      artifact.expected,
      'The saved inventory is missing or altered',
    )
  }
  async function command(
    id: string,
    args: string[],
    options: {
      cwd?: string
      env?: NodeJS.ProcessEnv
      prerequisite?: boolean
      inspect?: (text: string, exit: number | null) => Outcome
    } = {},
  ) {
    const [bin, ...params] = args
    const step = begin(id, args.join(' '))
    const path = join(dir, step.log!)
    const output = createWriteStream(path, { flags: 'wx' })
    let result: Outcome
    try {
      verify()
      const child = spawn(bin!, params, {
        cwd: options.cwd ?? process.cwd(),
        env: { ...process.env, CI: '1', ...options.env },
        stdio: ['ignore', 'pipe', 'pipe'],
        detached: true,
      })
      child.stdout.pipe(output, { end: false })
      child.stderr.pipe(output, { end: false })
      const stop = () => {
        if (child.pid)
          try {
            process.kill(-child.pid, 'SIGTERM')
          } catch {
            /* already stopped */
          }
      }
      const interrupt = () => {
        interrupted = true
        stop()
      }
      process.once('SIGINT', interrupt)
      process.once('SIGTERM', interrupt)
      try {
        const [exit, signal] = await once(child, 'close')
        step.exit = exit
        if (signal || interrupted) throw Error('Interrupted ' + id)
      } finally {
        process.off('SIGINT', interrupt)
        process.off('SIGTERM', interrupt)
        output.end()
        await once(output, 'finish')
      }
      const text = readFileSync(path, 'utf8')
      if (options.inspect) result = options.inspect(text, step.exit ?? null)
      else if (step.exit === 0) result = pass('Completed')
      else if (
        options.prerequisite ||
        /WebGL2 with float buffers required|Executable doesn't exist|port .*already in use/i.test(
          text,
        )
      )
        result = { status: 'incomplete', detail: 'Missing prerequisite. See ' + step.log }
      else result = { status: 'fail', detail: 'Exit ' + step.exit + '. See ' + step.log }
      verify()
    } catch (error) {
      output.end()
      result = resultError(error)
      if (interrupted || options.prerequisite) result.status = 'incomplete'
    }
    const ok = end(step, result)
    if (interrupted) throw Error('Canceled by operator')
    return ok
  }
  let interrupted = false
  const required = [
    'environment',
    'candidate-clone',
    'candidate-checkout',
    'candidate-install',
    'inputs',
    'browser',
    'engineering',
    'unit-selection',
    'distribution',
    'delivery',
    'download-links',
    'integration',
    'activity',
    'calibration',
    'science-python',
    'materials',
    'documentation',
    'survey',
    'panoramas',
    'stellar-shaders',
    'survey-shader',
    'production',
    'history',
    'prior-clone',
    'prior-checkout',
    'prior-install',
    'prior-build',
    'upgrade',
    'capture',
    'visual-comparison',
    'cold-start',
    'runtime',
    'numerical',
    'fragmentation',
    'perception',
    'clean-source',
    'final-integrity',
    'cleanup',
  ]
  const pagesRequired = [
    'environment',
    'inputs',
    'browser',
    'licenses',
    'distribution',
    'delivery',
    'download-links',
    'documentation',
    'pages',
    'final-integrity',
  ]
  const browserRequired = [
    'release-candidate',
    'pages-candidate',
    'chromium-graphics',
    'chromium',
    'firefox-graphics',
    'firefox',
    'webkit-graphics',
    'webkit',
    'final-integrity',
    'cleanup',
  ]
  const graphicsStages = (stage: string) =>
    ['chromium', 'firefox', 'webkit'].flatMap((name) => [
      stage + '-' + name + '-graphics',
      stage + '-' + name,
    ])
  const packaged = [
    'environment',
    'inputs',
    'browser',
    'build',
    'distribution',
    'delivery',
    'download-links',
  ]
  const transfer = [
    ...packaged,
    ...graphicsStages('export'),
    ...graphicsStages('open'),
    'exchange',
    'source-integrity',
  ]
  const stages: Record<string, string[]> = {
    release: required,
    m9: [
      ...packaged,
      ...graphicsStages('combined'),
      'combined-parity',
      'timing',
      'm9-performance',
      'source-integrity',
      'final-integrity',
      'cleanup',
    ],
    pages: pagesRequired,
    authored: [
      ...packaged,
      'authored-science',
      'history',
      'prior-clone',
      'prior-checkout',
      'prior-install',
      'prior-build',
      'historical',
      ...graphicsStages('authored'),
      'authored-parity',
      'source-integrity',
      'final-integrity',
      'cleanup',
    ],
    transfer: [...transfer, 'final-integrity', 'cleanup'],
    persistence: [
      ...transfer,
      'storage',
      'replay',
      'history',
      'prior-clone',
      'prior-checkout',
      'prior-install',
      'prior-build',
      'historical',
      'downloads',
      'durability',
      'measurements',
      ...graphicsStages('journey'),
      'journeys',
      'persistence-integrity',
      'final-integrity',
      'cleanup',
    ],
    durability: [...packaged, 'durability', 'measurements', 'final-integrity', 'cleanup'],
    browsers: browserRequired,
    storage: [
      'environment',
      'fixture',
      'chromium-browser',
      'chromium',
      'firefox-browser',
      'firefox',
      'webkit-browser',
      'webkit',
      'source-integrity',
      'cleanup',
    ],
    replay: [
      'environment',
      'science',
      'fixture',
      'chromium-graphics',
      'chromium',
      'firefox-graphics',
      'firefox',
      'webkit-graphics',
      'webkit',
      'parity',
      'source-integrity',
      'cleanup',
    ],
  }
  persist()
  return {
    dir,
    report,
    get interrupted() {
      return interrupted
    },
    check,
    command,
    verify,
    bind(root: string, expected: Inventory) {
      artifact = { root, expected }
      report.artifact = {
        digest: expected.digest,
        bytes: expected.bytes,
        count: expected.files.length,
      }
    },
    finish() {
      if (stages[mode]) {
        const missing = stages[mode].filter(
          (id) => !report.steps.some((s) => s.id === id && s.status !== 'not applicable'),
        )
        if (missing.length)
          end(begin('coverage'), {
            status: 'incomplete',
            detail: 'Outstanding stages: ' + missing.join(', '),
          })
      }
      report.finishedUtc = new Date().toISOString()
      return persist()
    },
  }
}
export type Run = ReturnType<typeof createRun>
