import type { SwitchResult } from './switches.ts'
import type { FlightSample } from './flight.ts'
import type { lateSurvey } from './lateSurvey.ts'
import type { StartupSample } from './startup.ts'
import type { Device } from './probe.ts'
import type { OpeningRun } from './capture.ts'
import { median, percentile, summarized, type options, type Reading } from './metrics.ts'

export interface Measurements {
  config: ReturnType<typeof options>
  startup: StartupSample[]
  flights: FlightSample[]
  switches: SwitchResult[]
  lateSurvey?: Awaited<ReturnType<typeof lateSurvey>>
  openings: OpeningRun[]
  readings: { reading: Reading; device: Device }[]
  gpuMs: number[]
}
const fmt = (n: number | null) => (n === null ? '—' : n.toFixed(1))
const mib = (n: number) => fmt(n / 2 ** 20)
export function report(results: Measurements, status: string) {
  const { config, startup, openings, readings, gpuMs, flights, lateSurvey } = results
  const device = openings[0]?.device ?? readings[0]?.device
  const lines = [
    '# Emberwane performance assessment',
    '',
    '**Measurement run · ' +
      status +
      '** · ' +
      config.only +
      ' · [Execution log](summary.md) · [Raw samples](measurements.json) · [Environment and build](manifest.json)',
    '',
    'Timing targets are review signals. This run cannot qualify a physical phone or authorize publication. Check the execution log before using partial results.',
    '',
    ...(['all', 'soak'].includes(config.only)
      ? [
          'Requested observation duration is ' +
            config.minutes +
            ' min. ' +
            (config.minutes < 30
              ? 'This short run exercises the recorder. The sustained reference requires 30 minutes.'
              : 'Compare the first, middle and last five minutes before judging stability.'),
          '',
        ]
      : []),
    ...(device
      ? [
          device.renderer +
            ' · Chromium. Desktop journeys use 1280 × 800 CSS pixels. The constrained opening uses desktop hardware with touch emulation.',
          '',
        ]
      : []),
  ]
  if (startup.length) {
    lines.push(
      config.only === 'tiers'
        ? '## Fixed viewport · 1280 × 800 at DPR 1, fine and coarse pointers'
        : '## Cold and warm visits',
      '',
      'Median milliseconds from navigation, including the first changed camera draw. Chromium uses a local cache and 80 ms simulated latency. The target applies to the changed draw.',
      '',
      '| Visit | Mbps | Tier | Runs | First draw | Controls | Changed draw | Input delay | Survey settled | Worst changed draw | Target |',
      '| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
    )
    const groups = new Map<string, StartupSample[]>()
    for (const s of startup) {
      const key = [s.phase, s.profile, s.mbps].join('/')
      groups.set(key, [...(groups.get(key) ?? []), s])
    }
    for (const group of groups.values()) {
      const first = group[0]!
      const target = first.phase === 'P02' ? 1000 : first.mbps === 10 ? 3000 : 5000
      const timings = [
        (s: StartupSample) => s.skyMs,
        (s: StartupSample) => s.controlsMs,
        (s: StartupSample) => s.usableMs,
        (s: StartupSample) => s.inputToDrawMs,
        (s: StartupSample) => s.settledMs,
      ].map((pick) => fmt(median(group.map(pick))))
      const misses = group.filter((s) => s.usableMs >= target).length
      lines.push(
        '| ' +
          [
            first.phase === 'P01' ? 'P01 Cold' : 'P02 Warm',
            first.mbps,
            first.tier,
            group.length,
            ...timings,
            fmt(Math.max(...group.map((s) => s.usableMs))),
            misses ? misses + ' at or above ' + target + ' ms' : 'Under ' + target + ' ms',
          ].join(' | ') +
          ' |',
      )
    }
    lines.push('')
  }
  if (startup.length) {
    lines.push(
      '## Startup resources',
      '',
      'Median times in ms from navigation. Decode and upload are durations. Upload covers CPU submission to WebGL. The raw record lists each resource and the memory sample after the survey settles.',
      '',
      '| Visit | Mbps | Tier | Initial transfer KiB | Horizon ready | Panorama received | Decode start | Decode | Upload |',
      '| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    )
    for (const tier of ['high', 'compact'])
      for (const mbps of [10, 4])
        for (const phase of ['P01', 'P02']) {
          const group = startup.filter(
            (s) => s.tier === tier && s.mbps === mbps && s.phase === phase,
          )
          if (!group.length) continue
          const timings = (
            [
              'maskReadyMs',
              'panoramaMs',
              'panoramaDecodeStartMs',
              'panoramaDecodeMs',
              'panoramaUploadMs',
            ] as const
          ).map((key) => fmt(median(group.map((s) => s[key]))))
          lines.push(
            '| ' +
              [
                phase === 'P01' ? 'Cold' : 'Warm',
                mbps,
                tier,
                fmt(median(group.map((s) => s.transferBytes)) / 1024),
                ...timings,
              ].join(' | ') +
              ' |',
          )
        }
    lines.push('')
  }
  if (lateSurvey)
    lines.push(
      'At 4 Mbps, the late survey stayed out of the opening crossing. The sky submitted ' +
        lateSurvey.peak.draws +
        ' catalog draws during the crossing second.',
      '',
    )
  if (flights.length) {
    lines.push(
      '## Flight readiness',
      '',
      'Median milliseconds from the actual selection. Module marks the script response. Controls and the complete draw must both be ready. Cancellations count requests across the group.',
      '',
      '| Route | Visit | Samples | Feedback | Module | Mount | Selected peak | Sky reply | Draw | Controls | Ready | Worst ready | Canceled |',
      '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    )
    for (const route of ['guided', 'live'])
      for (const visit of ['first', 'repeat']) {
        const group = flights.filter((f) => f.route === route && f.visit === visit)
        if (!group.length) continue
        const times = (
          [
            'feedbackMs',
            'moduleMs',
            'inspectorMs',
            'solutionMs',
            'skyMs',
            'drawMs',
            'controlsMs',
            'readyMs',
          ] as const
        ).map((key) => {
          const values = group.map((f) => f[key]).filter((t) => t !== null)
          return values.length ? fmt(median(values)) : '—'
        })
        lines.push(
          '| ' +
            [
              route,
              visit,
              group.length,
              ...times,
              fmt(Math.max(...group.map((f) => f.readyMs))),
              group.flatMap((f) => f.requests).filter((job) => job.cancelMs !== null).length,
            ].join(' | ') +
            ' |',
        )
      }
    lines.push('')
  }
  if (openings.length) {
    lines.push(
      '## Uninterrupted Geminid openings',
      '',
      'Submission intervals in ms with the interface visible. Each row covers one visit. The approach spans seconds 1–5 and the crossing spans seconds 7–8 after the first catalog draw.',
      '',
      '| Profile | Window | Draws/s | p95 | p99 | Largest gap | Gaps over 33.3 ms |',
      '| ---: | --- | ---: | ---: | ---: | ---: | ---: |',
    )
    for (const { device, windows, constrained } of openings) {
      for (const [label, w] of [
        ['P03 Approach', windows.approach],
        ['P04 Crossing', windows.peak],
      ] as const)
        lines.push(
          '| ' +
            [
              constrained ? '390 × 844 · DPR 2 · 4× CPU slowdown' : 'Desktop · DPR ' + device.dpr,
              label,
              fmt(w.perSecond),
              fmt(w.p95),
              fmt(w.p99),
              fmt(w.gapMs),
              w.over33,
            ].join(' | ') +
            ' |',
        )
    }
    lines.push('')
  }
  if (results.switches.length) {
    lines.push(
      '## Landscape switches',
      '',
      'Median milliseconds at the same paused view, from the selection event through the first new sky draw. The mask time includes canvas readback and validation. Panorama decode can overlap the mask. Upload covers WebGL submission. Gap measures the longest wait between browser frame callbacks in each switch.',
      '',
      '| Scene | Tier | Runs | Readback | Mask | Decode | Upload | First draw | Gap | Worst gap | Long tasks |',
      '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    )
    for (const scene of ['mountain-valley', 'open-prairie'])
      for (const tier of ['high', 'compact']) {
        const group = results.switches.filter((s) => s.scene === scene && s.tier === tier)
        if (!group.length) continue
        const mid = (pick: (s: SwitchResult) => number) => fmt(median(group.map(pick)))
        lines.push(
          '| ' +
            [
              scene,
              tier,
              group.length,
              mid((s) => s.readMs),
              mid((s) => s.maskEnd - s.maskStart),
              mid((s) => s.bitmapMs),
              mid((s) => s.uploadEnd - s.uploadStart),
              mid((s) => s.firstDraw),
              mid((s) => s.gapMs),
              fmt(Math.max(...group.map((s) => s.gapMs))),
              group.flatMap((s) => s.longTasks).length,
            ].join(' | ') +
            ' |',
        )
      }
    lines.push('')
  }
  if (readings.length) {
    lines.push(
      '## Playback and interaction',
      '',
      'Frame intervals use catalog submissions. Input delay runs from an input event to the next catalog draw. Read the speed changes and pause as individual actions. Use steady windows to compare rates. Wall time includes automation and UI waits. The clock is displayed in whole seconds.',
      '',
      '| Activity | Wall ms | Clock s | Draws/s | p95 ms | p99 ms | Worst ms | Input p95 ms | Callback p95 ms | Long tasks |',
      '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    )
    const rows = readings.map((r) => summarized(r.reading))
    for (const s of rows) {
      const w = s.frames
      if (!/^P(05|06|07|08|15|16)/.test(s.name) && s.name !== 'P10 Thermal playback') continue
      lines.push(
        '| ' +
          [
            s.name,
            fmt(s.wallMs),
            s.utcMs === null ? '—' : s.utcMs / 1000,
            fmt(w.perSecond),
            fmt(w.p95),
            fmt(w.p99),
            w.draws ? fmt(w.gapMs) : '—',
            fmt(s.inputP95),
            fmt(s.cpuP95),
            s.longTasks,
          ].join(' | ') +
          ' |',
      )
    }
    const fast = readings.filter(({ reading: r }) => r.name === 'P05 Chicago 02 · 3600×')
    if (fast.length)
      lines.push(
        '',
        'Chicago runs start at 02:00 UTC. The measured 3600× windows begin after the speed change. Compare fixed simulation instants with `npm run bench:flights`.',
        '',
        ...fast.map(
          ({ reading: r }, i) =>
            '- Run ' +
            (i + 1) +
            ' covered ' +
            r.raw.utc?.slice(11, 19) +
            ' to ' +
            r.raw.endUtc?.slice(11, 19) +
            ' UTC with ' +
            summarized(r).frames.over33 +
            ' gaps over 33.3 ms.',
        ),
      )
    if (gpuMs.length)
      lines.push(
        '',
        'Separate GPU timer run at DPR 2 with ' +
          gpuMs.length +
          ' valid samples. Median ' +
          fmt(median(gpuMs)) +
          ' ms, p95 ' +
          fmt(percentile(gpuMs, 0.95)) +
          ' ms.',
      )
    const repeated = new Set(rows.filter((s) => /^P(09|1[0-4])/.test(s.name)).map((r) => r.name))
    if (repeated.size) {
      lines.push(
        '',
        '## Workspace comparison',
        '',
        'Times include Playwright interaction and waiting for UI state. The first visit includes cold work. All timings are milliseconds.',
        '',
        '| Action | Count | First | Median | Worst | Long tasks |',
        '| --- | ---: | ---: | ---: | ---: | ---: |',
      )
      for (const name of repeated) {
        const group = rows.filter((s) => s.name === name)
        const times = group.map((s) => s.wallMs)
        lines.push(
          '| ' +
            [
              name,
              times.length,
              fmt(times[0]!),
              fmt(median(times)),
              fmt(Math.max(...times)),
              group.reduce((sum, s) => sum + s.longTasks, 0),
            ].join(' | ') +
            ' |',
        )
      }
    }
    const jobs = readings.filter(
      ({ reading }) => reading.raw.replies.length || reading.raw.waits.length,
    )
    if (jobs.length) {
      lines.push(
        '',
        '## Calculation activity',
        '',
        'Worker request to final reply, including queue and delivery. Response bytes count only packed trajectory arrays. Canvas waits cover visible numerical preparation.',
        '',
        '| Activity | Replies | Slowest reply ms | Received MiB | Canvas wait ms |',
        '| --- | ---: | ---: | ---: | ---: |',
      )
      for (const { reading: r } of jobs) {
        const replies = r.raw.replies
        lines.push(
          '| ' +
            [
              r.name,
              replies.length,
              fmt(
                percentile(
                  replies.map((reply) => reply.ms),
                  1,
                ),
              ),
              mib(replies.reduce((sum, reply) => sum + reply.knotBytes, 0)),
              fmt(summarized(r).waitsMs),
            ].join(' | ') +
            ' |',
        )
      }
    }
    lines.push(
      '',
      '## Workspaces and resources',
      '',
      'Each return marks a new comparison point. Tasks, heap and backing storage cover the main Chromium target. Workers have their own memory. Texture and bitmap sizes estimate requested storage in MiB. They exclude driver overhead and cannot establish total memory.',
      '',
      '| Activity | Wall ms | Task ms | Heap | Backing | Images | Image peak | Textures | Texture peak | Texture count | Workers |',
      '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    )
    for (const { reading } of readings) {
      const { raw: s } = reading
      lines.push(
        '| ' +
          [
            reading.name,
            fmt(s.end - s.start),
            fmt(reading.taskMs),
            mib(reading.heapBytes),
            reading.backingBytes === null ? '—' : mib(reading.backingBytes),
            mib(s.bitmapBytes),
            mib(s.peakBitmapBytes),
            mib(s.textureBytes),
            mib(s.peakTextureBytes),
            s.textures,
            reading.workers,
          ].join(' | ') +
          ' |',
      )
    }
    if (rows.some((s) => s.unknown))
      lines.push('', 'Some texture formats were unaccounted for. Check the raw unknown count.')
  }
  return lines.join('\n') + '\n'
}
