import type { assessment } from './fPerformance.ts'

type Data = ReturnType<typeof assessment>
const ms = (value: number | null) => (value === null ? '—' : value.toFixed(1))
const mib = (bytes: number) => (bytes / 1048576).toFixed(1)

// Keep raw samples and their matching inventory alongside rounded tables.
// The rendering probe records JS submission times, never display refreshes.
export function timingReport(data: Data) {
  const { flags, sustained, opening, initialBytes, latency, cycles, matrix } = data
  return [
    '# Comets · Local production measurements',
    '',
    flags.length ? '**Review required.** ' + flags.join(' · ') : '**Local timing targets met.**',
    '',
    'H1 is Hale-Bopp at Kelso Dunes, N4 is NEOWISE in Duluth and M2 is McNaught at The Entrance. All times below are milliseconds unless noted. [Raw results](performance.json) · [Build and browser](device.json)',
    '',
    '## Sustained playback',
    '',
    'The 1280 × 800 sky ran at 1× with Details expanded, at device pixel ratio 1. N4 used Scattered clouds. Each row combines the original submission timestamps across minute boundaries. The clock shows whole seconds.',
    '',
    '| Sky | Minutes | Stellar submissions | UTC drift (ms) | Long tasks | Textures (MiB) | Max heap sample (MiB) |',
    '| --- | ---: | --- | ---: | ---: | ---: | ---: |',
    ...sustained.map(({ scene, pace, minutes }) => {
      const samples = minutes.map((row) => row.textureBytes)
      return (
        '| ' +
        [
          scene,
          minutes.length,
          pace.detail.split(', UTC')[0],
          Math.round((pace.data as { drift: number }).drift),
          minutes.reduce((n, r) => n + r.longTasks, 0),
          mib(Math.min(...samples)) + '–' + mib(Math.max(...samples)),
          mib(Math.max(...minutes.map((r) => r.heapBytes))),
        ].join(' | ') +
        ' |'
      )
    }),
    '',
    'The settled M2 minute required zero draw calls and zero UTC movement. All 20 returns retired the dust worker. Warm returns 2–20 recorded the following combinations of workers, texture count, tracked texture bytes and live bitmap bytes.',
    '',
    ...cycles.states.map((state) => '- ' + state),
    '',
    '## Startup against Phase D',
    '',
    'At 4 Mbps desktop, median encoded startup bytes changed from ' +
      initialBytes.before.total +
      ' to ' +
      initialBytes.after.total +
      '. JavaScript across all initial bundles changed from ' +
      initialBytes.before.javascript +
      ' to ' +
      initialBytes.after.javascript +
      ' bytes. The dust worker loads on demand.',
    '',
    'Baseline `' +
      opening.baseline +
      '`. Three fresh browser contexts per profile and network rate, followed by a warm navigation in each. Values measure the first camera change submitted. Transfer sizes count completed same-origin subresources before controls appear. Local preview with 80 ms simulated network latency.',
    '',
    '| Profile | Mbps | Cache | Before median | Current median | Current worst | Current median transfer (kB) | Misses |',
    '| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |',
    ...opening.after.map(
      (s, i) =>
        '| ' +
        [
          s.profile,
          s.mbps,
          s.phase === 'P01' ? 'Cold' : 'Warm',
          ms(opening.before[i]!.medianMs),
          ms(s.medianMs),
          ms(s.worstMs),
          Math.round(s.medianBytes / 1000),
          s.misses,
        ].join(' | ') +
        ' |',
    ),
    '',
    '## First visit and date change',
    '',
    'One fresh visit per cell. The time from selecting the example includes acquiring the worker. A date change makes two uncached maps at the same site. These times record the first stellar submission with the head or dust uniforms active, including when the head is hard to see.',
    '',
    '| Sky | Mbps | First head | First dust | Next head | Next dust | Same worker |',
    '| --- | ---: | ---: | ---: | ---: | ---: | --- |',
    ...latency.map(
      ({ scene, mbps, cold, seek, sameWorker }) =>
        '| ' +
        [
          scene,
          mbps ?? 'Local',
          ms(cold.headMs),
          ms(cold.dustMs),
          ms(seek.headMs),
          ms(seek.dustMs),
          sameWorker ? 'Yes' : 'No',
        ].join(' | ') +
        ' |',
    ),
    '',
    '## Camera response and acceleration',
    '',
    'Three short ordinary samples per sky and pixel ratio. The last two columns measure submissions per second during acceleration and after returning to 1×. Acceleration is a stress case.',
    '',
    '| Sky | Ordinary playback | Drag p95 | 3,600× | 1× recovery |',
    '| --- | --- | ---: | ---: | ---: |',
    ...matrix.map(
      (row) =>
        '| ' +
        [
          row.label,
          row.ordinary.detail,
          ms(row.pan.inputP95),
          row.accelerated.frames.perSecond.toFixed(2),
          row.recovered.frames.perSecond.toFixed(2),
        ].join(' | ') +
        ' |',
    ),
    '',
    'Measurements exclude mobile hardware, displayed frame counts, power draw and total GPU memory. No pixel captures run during timing.',
    '',
  ].join('\n')
}
