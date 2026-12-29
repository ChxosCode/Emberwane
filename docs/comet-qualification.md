# Comets · Phase F — Historical comparison and integrated verification

The [historical comparison](comet-historical-comparison.md) covers directions, brightness and numerical evolution. This guide covers the production sky, replay, recovery and performance. The [observation guide](comet-observation.md) describes the visitor experience.

## Local verdict

See the [Milestone 14 retrospective](milestone-14-retrospective.md) for the product decisions, evidence limits and follow-up recommendations.

The original one-arcminute local-direction criterion is unchanged. All 187 sampled positions through 89° N and S met it. All 15 at 89.98° S missed it. The [raw observations and pole-motion diagnostic](comet-historical-comparison.md#why-the-extreme-south-differs) remain in the science results. The project accepts this specific limitation for local comet qualification. The automated check still flags the raw misses for review. No universal latitude cutoff, hidden correction or change to other sky objects is implied.

The cold desktop opening at 4 Mbps is a separate accepted miss for this milestone. Retain current loading behavior until [release preparation](gold/gold-d.md). The raw gates keep both findings visible and produce a review result. Local acceptance does not qualify native Safari, physical phones, battery use or hosted performance.

## Integration results

The 81-file production build is identified by inventory digest `e3665c681e8232675772ed58fcbfaa5aff68bc17509a217fa5f0a822dc78d47c`. The same digest was required when combining the separately timed data with the final browser and science assessment. The application checks passed 2,297 unit tests in 337 files. All seven production journeys passed on each of Chromium 160, Firefox 162 and WebKit 27.2. A separate WebKit touch check tapped NEOWISE on the same production build at 390 × 844, opened Details, rotated to 568 × 320 and canceled the observing-time proposal without losing the original sky.

At the same camera and instant, the three 48-hour accelerated playbacks and three delayed, superseded seeks each reproduced the direct production frame. A rewind and return retained the match. All six supported-date edges retired the worker, removed the unavailable position and recovered on return. The electronic clock used for accelerated comparison is independent of the real-time tests.

All 20 matched stills and 62 time-lapse frames agreed with the Integrated study at 1280 × 800 in Chromium. Both sequences also matched their directly opened endpoints and the result of rewinding and returning. With the source absent as a control, count pixels whose mean positive RGB increase is at least five code levels. These counts check a visible contribution under controlled conditions. They do not measure human detectability or the length of a historical tail.

| Comparison at 32°        | Earlier or baseline | Later or changed | Interpretation                                     |
| ------------------------ | ------------------: | ---------------: | -------------------------------------------------- |
| NEOWISE · Duluth         |               1,916 |           17,042 | More of the plume emerges through twilight.        |
| Hale-Bopp · Kelso        |              38,971 |           13,811 | An urban background obscures part of the tails.    |
| McNaught · Paranal       |              52,173 |           66,369 | Dust remains after setting as the sky darkens.     |
| McNaught · The Entrance  |             184,958 |          162,804 | A valley ridge removes part of the fan.            |
| NEOWISE · manual weather |              16,533 |           16,752 | A clearing restores some signal through the cloud. |

## Local measurement results

The revised root build ran on an Apple M5 with Chromium 160 using ANGLE Metal at 1280 × 800. The three real-time observations totaled 72,035 catalog submissions. No interval exceeded 33.3 ms. Each session retained a stable worker count and tracked texture allocation. The one-minute pause after McNaught recorded zero draws and zero clock movement.

| Sky                 | Minutes | Submissions/s | p95 interval | Worst interval | Displayed UTC minus elapsed |
| ------------------- | ------: | ------------: | -----------: | -------------: | --------------------------: |
| Hale-Bopp · clear   |       5 |         60.00 |      18.1 ms |        21.3 ms |                     −134 ms |
| NEOWISE · scattered |       5 |         60.00 |      18.2 ms |        24.2 ms |                     −136 ms |
| McNaught · clear    |      10 |         60.00 |      18.1 ms |        24.2 ms |                     −262 ms |

All 20 returns to the original sky retired the dust worker. Warm returns 2–20 each held nine tracked textures totaling 96,587,001 bytes, no active workers and 53,673,984 live bitmap bytes. Six shorter ordinary cases at pixel ratios 1 and 2 had median rates of 59.88–59.95 submissions/s. Camera drag p95 was at most 4.5 ms. The 3,600× stress samples exceeded 59 submissions/s and returned to ordinary playback.

### Startup finding for release preparation

The initial desktop payload at 4 Mbps rose from 2,178,885 to 2,258,718 encoded bytes compared with Phase D. Initial JavaScript across the entire request set accounted for 79,156 of the 79,833 additional bytes. Measuring the entry chunk by itself would hide changes to the preloaded registry. The dust worker was never requested during these ordinary openings.

| Profile |    Rate | Phase D cold median | Phase F cold median | Phase F warm median |
| ------- | ------: | ------------------: | ------------------: | ------------------: |
| Desktop |  4 Mbps |             4.905 s |             5.078 s |             0.180 s |
| Desktop | 10 Mbps |             2.271 s |             2.365 s |             0.195 s |
| Compact |  4 Mbps |             2.913 s |             3.076 s |             0.122 s |
| Compact | 10 Mbps |             1.426 s |             1.472 s |             0.122 s |

All three cold desktop trials at 4 Mbps missed the five-second target (5.078, 5.089 and 5.073 seconds). The other 21 candidate trials met their limits. Keep the current loading behavior. The decision is to revisit the payload during [Gold D release preparation](gold/gold-d.md). The raw performance check continues to flag the miss.

The nine first-visit samples measured 16–18 ms to the first head submission. At 4 Mbps the complete dust pair appeared in 566–599 ms. Each separate change to the preceding day reused the same worker with two new maps, taking 66–100 ms to submit the dust. The site, local landscape and illustrated lighting still determine whether the object can actually be seen.

## Run locally

From the repository root, with the project toolchain and Playwright Chromium, Firefox and WebKit installed, use one command.

```sh
npm run qualify:comets
```

Each invocation creates a fresh ignored `release-evidence/` directory with a timestamped name inside it. Follow the printed path to `summary.md` and `manifest.json`. The full command runs the project check, validates a root-mounted production build, serves its files on loopback, exercises the browser journeys, compares the sky with the study, and runs the measurements on their own. Keep the Mac awake, on power, with other graphics workloads idle. Allow at least 21 minutes for playback and the settled pause alone. A full assessment also needs the comparison captures, startup trials, stress cases and switches.

Use a focused selection to investigate one question. Flags can be combined.

| Command suffix     | Coverage                                                                                             |
| ------------------ | ---------------------------------------------------------------------------------------------------- |
| `-- --science`     | Offline archived observations, sampled hours and handoffs. No browser or production build needed.    |
| `-- --visual`      | Matched application and study captures, offline field book and two silent time-lapse recordings.     |
| `-- --integration` | Seven journeys on each available Playwright engine and Chromium clock comparisons across two nights. |
| `-- --performance` | Production timing, startup comparison, stress and resource checks.                                   |

Exit 0 means all selected checks passed. Exit 1 means a check failed. Exit 3 means incomplete coverage or review required. Read individual results even when the command completes. Selecting a subset does not qualify the other groups. A local qualification never authorizes deployment.

### Reproducible timing

The [performance runner](../tools/visual/comets/fPerformance.ts) builds the pre-integration reference at `6eef117` in a temporary directory. It reuses the installed packages after checking the lockfile and never switches the working branch. A shallow clone without that object needs a local Phase D production build supplied with `--baseline-dist <path>`. Supply `--evidence-root <directory>` to keep all reports elsewhere.

To run the timed work before other verification, build at the default root, choose a new directory outside the source tree for the raw measurements, and use:

```sh
npm run build
node tools/visual/comets/fPerformance.ts --out /path/to/fresh-measurements
npm run qualify:comets -- --measured /path/to/fresh-measurements
```

The last command still runs the remaining checks. It requires the matching production digest and platform, copies the local measurement files into the new evidence package and recomputes the assessment. Use only your own local evidence. Measurements must describe the full candidate. A different production bundle requires a new run.

## What is compared

- **[History](comet-historical-comparison.md).** The comet direction among the stars, its horizontal bearing, the estimated integrated coma and the light received at a particular site answer different questions. Compare like with like. An approximate photographic site or an instrument-dependent report cannot establish an exact pixel target.
- **[Production versus Integrated](../tools/visual/comets/fVisual.ts).** The controlled study and production share the adopted light response. Matching their images tests integration. Agreement alone cannot establish the accuracy of the artistic interpretation. Locked camera, sky, display, foreground and UTC isolate rendering changes. A sky-only control ensures an absent comet cannot pass simply by producing two empty images.
- **[Continuous playback](../tools/visual/comets/fReplay.ts).** A Playwright clock advances ordinary transport at 3,600× over 48 simulated hours for each comet. Pause holds the last submitted frame, so the last animation callback lands at the target instant. Compare against opening there directly and against a ten-second rewind and return. Separately hold a reconstruction request for the intermediate night, move on, verify that the old dust has disappeared, release the delayed work and require the correct final frame. Cross both catalog edges in both directions. Timing measurements use real elapsed time instead of the virtual clock.
- **[Browser journeys](../e2e-production/comets.spec.ts).** Import a pinned version-one historical file, save, reopen and transfer the actual exported bytes to a fresh context. Restore the selected object and a private invalid draft. Check meteor priority over a coma and return through the scientific workspaces. Exercise a failed worker, retry, graphics interruption, clouds and an aurora. The December 2006 Geminids and August 2020 Perseids share a sky with McNaught and NEOWISE respectively. The generated showers and authored crossing are simulations.

### Read the visual evidence

Open `visual/Comets.html` directly. The embedded copies work offline. External observation links require a connection. Compare Phase A illustrations, Refined Hybrid II, the production sky and sky-only views. The wide, standard and magnified fields are 72°, 32° and 12° vertical. Additional controls cover urban brightness, Mountain Valley, a positioned cloud and a clearing.

The two sequences sample NEOWISE at 90-second intervals through 45 minutes of twilight and McNaught at 60-second intervals through 30 minutes around setting. Each of the 31 instants per sequence uses the same UTC on both sides. The interactive slider and separate WebM files are review aids. Use the full-size PNGs and `visual/visual.json` for numerical comparisons. The recordings do not measure frame pacing.

## Performance interpretation

The measurements reuse [Gold’s submission and resource probes](gold/qualification.md). Chromium on the reference Mac counts stellar draws submitted to WebGL. Separate the visitor’s first sky, a comet’s first dust-worker acquisition and a date change with new maps on an already-running worker. A first head submission can precede a complete dust pair. Compare the full initial resource set, including preloaded JavaScript, when investigating startup.

- Ordinary 1× observation uses the 60 Hz reference criteria. Investigate fewer than 58 submissions/s, p95 above 20 ms, repeated gaps over 33.3 ms or over 1.5 seconds of displayed UTC drift. Compare keyboard and pointer response separately from accelerated stress.
- The two device pixel ratios use 1280 × 800 CSS pixels. The [sustained checks](../tools/visual/comets/fSoak.ts) keep the selected comet’s Details open. Each minute retains submission timestamps, CPU duration, long tasks, worker counts, heap and explicit texture allocations. A settled minute requires zero redraws and no clock movement.
- Look for accumulated resources over 20 round trips. The dust cache holds at most four returned pixel maps totaling 4 MiB. GPU copies, celestial data, scratch buffers, heap and weather resources are separate. Texture counts alone do not establish total memory use.
- The [first visit probe](../tools/visual/comets/fResponse.ts) watches uniforms, worker requests and submissions. It checks that two new maps arrived before a dust draw. It does not infer whether a person saw the object. Startup uses three pairs for each profile and network, with thresholds of 3 seconds at 10 Mbps, 5 seconds at 4 Mbps and 1 second warm. The local cache policy and network emulation differ from a hosted site.

### Corrected cloud reading cost

The initial five-minute NEOWISE observation with Scattered clouds averaged 60 submissions/s but included **207 gaps over 33.3 ms**, reaching 40.0 ms. Most delays coincided with the once-per-second catalog update. The selected coma uses 15 rings of 12 samples. Each clear line of sight through the weather can require a 320-step column and a separate background calculation.

During ordinary cloudy playback at 1× or slower, [one pending assessment](../src/observer/cometPreview.ts) now advances by a ring on an existing sky draw. The [same integrator](../src/astronomy/comets/visibility.ts) remains synchronous for direct requests. Only a complete match for the comet, time, site, terrain and atmospheric settings can be used. A seek, a changed sky or insufficient lead time falls back to direct calculation. There is no additional worker, history, animation timer or reduction of sample count. The [regression check](../src/observer/cometPreview.test.ts) compares the prepared result with a direct reading and rejects partial or mismatched work.

Over the corrected five minutes the worst gap was 24.2 ms, with zero gaps over 33.3 ms. The 18.2 ms p95 and 60.00 submissions/s averages alone would have hidden the improvement.
