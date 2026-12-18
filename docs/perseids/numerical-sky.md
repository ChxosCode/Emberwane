# Perseid numerical sky and experiments

**Milestone 8B.4 verifies Classical and Thermal as experimental tools.** Empirical remains the observation default. The [solver checks](numerics.md) establish numerical convergence. The [material comparisons](materials.md) show where the predictions differ from the observations, particularly in atmospheric penetration and light-curve width.

## Inspect the same particle

From the opening sky, pause playback and open **Observation settings**. Choose **Perseids → Use Chicago preset**. Check **Show Perseid flights**, the original seed 837294, Empirical model, 0.022 mg minimum and Open Prairie. Choose **Restart observation**. The [guided Pegasus observation](observing.md) starts later. The [development fixture](../../e2e/fixtures/shower.ts) continues to load the 08:00 benchmark directly.

1. Open **Perseids**. The sky is paused over Chicago on August 13, 2026 at 08:00 UTC, with seed 837294 and a minimum of 0.022 mg. The local minute has 21 crossings.
2. Choose **Inspect flight**. The first particle enters at 08:00:02.184 UTC with 0.047822 mg of material. Select each model's **Emission peak**. Selecting the model itself keeps the absolute time fixed.
3. In **Experiment → Physical**, try a mass of 0.01 mg and a density of 100 kg/m³. The trial retains the original trajectory direction, time and entry identity. **Restore last experiment** recalculates the edited flight after a return to observation.
4. On Thermal, open **Emission → Composition**. The initial line contribution is zero. To compare colors, use **Spectrum → Material composition** and raise **Line limit**. The comparison yields originate in the existing Geminid study. PER has no calibrated elemental spectrum.
5. Use **Illumination** for the 1 kg trial, then **After flight** for Train and Recovery. These comparisons use the selected physical solution and their own assumptions about the trail, environment and observer.

| First entry | Peak time UTC | Peak km | Absolute mag at 100 km | Half-power width |
| ----------- | ------------- | ------: | ---------------------: | ---------------: |
| Empirical   | 08:00:02.511  |  104.80 |                  +5.50 |          61.6 ms |
| Classical   | 08:00:02.752  |   93.76 |                  +6.93 |         259.0 ms |
| Thermal     | 08:00:02.607  |  100.37 |                  +6.63 |         231.2 ms |

Neither numerical pulse reaches +6.5 in this example. Both are complete solutions. A brightness interval can be absent even when the physical body emits light. A solver that reaches its time or step budget instead reports an incomplete flight. The inspector rejects the incomplete replacement and preserves the last successful inputs for recovery.

## Version and domain

The [public definition](../../src/simulation/showers/perseidNumerical.ts) has key `PER.1.2`. It reuses the [8B.3 calibration](flights.md) and its arrival stream. The original `PER.1.1` still supports Empirical only, and its instrument comparison, model bytes and validation protocol remain frozen.

Both numerical models cover 0.022 mg to 1 kg and geocentric speeds of 55.35–62.17 km/s. The solver consumes the entry's Earth-fixed, air-relative velocity. Never apply the gravity or air correction again. Defaults remain an intact sphere at 2,000 kg/m³ with 0.7% luminous efficiency and a 1,210 W zero point. The 365 kg/m³ sensitivity case stays outside the material selector. CAMO is an optional photometric comparison on intact Thermal flights. It uses instantaneous speed and mass, and flags extrapolation below 0.17 mg even when entry speed is in range.

The [experiment limits](../../src/simulation/solutions/experiment.ts) apply to hypothetical Thermal trials in every supported shower. Mass can be 0.01 mg–1 kg, bulk density 100–8,000 kg/m³, air-relative speed 11–75 km/s, heat of ablation 2–30 MJ/kg and fixed efficiency 0–5%. The original sky thresholds and particle distributions stay unchanged. The mass slider uses logarithmic steps and preserves adjacent keyboard positions near the minimum. Typed values retain their precision across trial restoration.

## Fragmentation

Run `npm run bench:fragmentation -- --perseids` to repeat this comparison of the 21 Chicago entries at 08:00 UTC. The [benchmark](../../src/simulation/fragmentation/fragmentation.bench.ts) uses the shared structure settings with the reference material. Assignment means the particle received a breakup rule. A trigger means it actually produced a structural event. Tracks include successive parent and remnant segments. The table reports the maximum track count and medians for compact knot storage, absolute peak magnitude and time from entry to peak.

| Structure      | Assigned | Triggered | Max tracks |   KiB | Peak mag | Peak ms |
| -------------- | -------: | --------: | ---------: | ----: | -------: | ------: |
| Intact         |        0 |         0 |          1 |  43.0 |   +6.351 |  433.76 |
| Single breakup |       21 |         2 |          2 |  43.0 |   +6.351 |  433.76 |
| Sudden dust    |       21 |        10 |          6 |  43.6 |   +6.351 |  433.76 |
| Erosion        |       21 |        21 |         13 | 228.3 |   +6.073 |  463.94 |
| Combined       |       21 |        12 |         15 | 258.0 |   +6.351 |  433.76 |
| Mixed          |        6 |         2 |          9 |  43.6 |   +6.351 |  435.62 |

These are consequences of prescribed triggers and one seed. They do not estimate real breakup frequencies. A low-mass particle can disappear before reaching its trigger. A 150 μm grain at 3,000 kg/m³ weighs about 0.00530 mg. In a forced 115 km erosion example with 0.022 mg at entry, each of four batches has only about 0.002475 mg to release. The grain sampler assigns a single smaller grain to each batch and accounts for its actual mass.

The [fragment tests](../../src/simulation/fragmentation/perseidBreakup.test.ts) check all six trigger types, including a split at 0.01% of original mass. They compare transfer timing after step refinement, continuity of position and speed, physical and optical budgets, unreachable releases, and branch identities and intensities in compact and diagnostic traces. A forced workload exceeding the shared 384,000-step fragment budget fails explicitly. Tests also cover [small user trials](../../src/simulation/solutions/perseidExperiment.test.ts) at both heat and efficiency extremes.

## Whole-sky correctness

[Regional tests](../../src/simulation/flights/perseidNumerical.test.ts) enumerate every entry from a full 1,000-second history through the first 1,000 seconds of activity on July 17, 2026. The 31 crossings are solved for Classical, intact Thermal and mixed-structure Thermal, using the mixture material profile. At four sites, all qualifying events at the sampled times were recovered by regional discovery, including earlier light requested for the 180 ms wake. A deliberately tiny cache forces eviction and verifies reconstruction.

Two peak-season examples explain why each numerical model must search independently.

- At 42° S, 23° W, entry `PER.1.v1.837294.stream.2ydbjy.10.-64.0` crosses at 07:59:48.716 UTC. The entry and Classical peak are hidden by Earth. The Classical trajectory rises into view by 08:00:00. The Thermal trajectory has already ended.
- Entry `PER.1.v1.837294.stream.2ydbk5.-37.-1.1` crosses at 08:00:59.514 UTC. Empirical peaks at 08:00:59.727, Thermal at 08:00:59.993 and Classical at 08:01:00.129. Reports count each model once in its own peak minute.

The [worker checks](../../src/observer/perseidNumerical.test.ts) cover interrupted report generation, revision mismatches, avoiding duplicate trace transfers for known entries and local ranking. The [browser fixture](../../e2e/perseids.spec.ts) checks model changes, time navigation, mass filters, compact layouts, replay and scientific tools.

## Performance

The [numerical-sky benchmark](../../src/simulation/flights/numericalSky.bench.ts) measures CPU work with Node 26.13.1 on Apple silicon. Each 10-second run starts cold with seed 837294 and the intact reference material. Each cell below gives the result at **0.022 mg / 0.2 mg**. The [sites](../../src/simulation/showers/perseidBench.ts) use August 13, 2026 UTC. The equator site is at 123° W, the southern site at 87.6298° W.

| Site and model       | First second, ms | Subsequent second p95, ms | Light integration p95 per frame, ms | Cold minute report, s | Positive candidates |
| -------------------- | ---------------: | ------------------------: | ----------------------------------: | --------------------: | ------------------: |
| Chicago 02 Classical |      1,124 / 736 |                   53 / 15 |                         1.32 / 0.32 |           3.18 / 1.18 |               5 / 5 |
| Chicago 02 Thermal   |      1,042 / 760 |                   43 / 20 |                         1.05 / 0.28 |           3.68 / 1.52 |               6 / 6 |
| Chicago 08 Classical |        269 / 119 |                   47 / 10 |                         1.12 / 0.22 |           2.85 / 0.63 |             29 / 23 |
| Chicago 08 Thermal   |        374 / 145 |                   81 / 15 |                         0.80 / 0.19 |           4.98 / 1.16 |             35 / 25 |
| Equator 08 Classical |      1,451 / 712 |                   21 / 11 |                         0.29 / 0.08 |           1.96 / 0.83 |               0 / 0 |
| Equator 08 Thermal   |      1,182 / 760 |                   20 / 14 |                         0.19 / 0.08 |           1.79 / 0.90 |               0 / 0 |
| 40° S 08 Classical   |        475 / 473 |                     5 / 5 |                       <0.01 / <0.01 |           0.49 / 0.49 |               0 / 0 |
| 40° S 08 Thermal     |        425 / 548 |                     4 / 5 |                       <0.01 / <0.01 |           0.48 / 0.51 |               0 / 0 |

Minute reports start with their own fresh cache, default sky conditions and level horizon. The p95 of nine subsequent one-second pages is the slowest sample. Increasing the mass filter reduces the number of integrations. The conservative region search still has to find incoming particles first. A hidden radiant can therefore cost significant CPU time even without a visible meteor.

At Chicago 08 with Thermal and the full 0.022 mg sample, 70 seconds required 2,423 solves and 163 cache evictions. The worker finished with 95.96 MiB of knots under its 96 MiB budget. The largest one-second page occupied 3.77 MiB. A six-hour seek took 496 ms and rewind took 154 ms. Reintegrating the first exposure recovered exactly the same light.

At 10×, sampling six frames per simulated second over 30 seconds took 3.21 CPU seconds, including the initial page. Later Thermal pages reached 134 ms at p95 against a 100 ms playback allowance. With continuous erosion, even the 1× five-second stress run took 5.89 CPU seconds including 2.99 seconds cold, and the largest page reached 16.38 MiB. The browser keeps the current and following pages even if they exceed the 16 MiB history target. Large diagnostic solutions are separate allocations.

These are individual runs. Page sizes exclude retained neighbors and cache measurements precede seeking. The benchmark omits browser scheduling, worker transfers, UI, GPU work and transient allocations. Check buffering and memory on physical devices before drawing conclusions about sustained mobile playback. The results support keeping Empirical as the default.

## Reproduce

Run from the repository root. Use the [numerical sweep](numerics.md#reproduce) and [material comparison](materials.md#reproduce) separately for physical validation.

```sh
npm run check:perseids
npm run test:e2e -- e2e/perseids.spec.ts
npm run bench:fragmentation -- --perseids
npm run bench:population -- --perseids --seconds=3
npm run bench:materials -- --perseids --seconds=1 --draws=1
npm run bench:numerical-sky -- --perseids --reports
npm run bench:numerical-sky -- --perseids --reports --minimum=0.2
npm run bench:numerical-sky -- --perseids --reports --classical
npm run bench:numerical-sky -- --perseids --reports --classical --minimum=0.2
npm run bench:numerical-sky -- --perseids --chicago --seconds=70
npm run bench:numerical-sky -- --perseids --chicago --seconds=30 --rate=10
npm run bench:numerical-sky -- --perseids --chicago --seconds=5 --structure=erosion
```

The numerical benchmark accepts 1×, 2×, 5×, 10×, 30× and 60× sampling. The `--chicago` shortcut uses 08:00 UTC. Omitting `--perseids` keeps the original benchmark inputs. The original 8B.3 study can still be reproduced with [its frozen inputs and protocol](flights.md#reproduce).
