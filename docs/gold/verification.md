# Verifying an Emberwane candidate

[Gold tracker](README.md) · [Historical baseline](reproducibility.md) · [Scientific and visual references](pre-gold/manifest.json)

## Prepare a run

Use a local checkout with its Git history, the Node release in [`.nvmrc`](../../.nvmrc), npm 11, Python 3.9+ and the locked Playwright Chromium headless shell. The original reference environment used npm 11.20.0. From the project root, run these once to set up an ordinary checkout.

```sh
npm ci
npx playwright install chromium --only-shell
```

The release command starts with Node built-ins, installs dependencies from the lockfile in a temporary clean checkout and checks the browser before running suites. Installation can require access to the package registry. All simulation data is local. Preserve Git history back to Gold A.3 for the update rehearsal. Keep loopback addresses available for the development server on 5173, the production test server on 4193 and the startup benchmark on 4194. Verification never stops someone else's server. Run one suite at a time with the computer awake.

## Choose a check

| Command                      | Use                                                                                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`              | Routine lint, formatting, Vitest, strict TypeScript and production build.                                                                         |
| `npm run test:accessibility` | Build the root client, run the [focused accessibility checks](accessibility.md) and scan packaged screens with axe-core.                          |
| `npm run check:integration`  | Development Chromium suite on a dedicated server with three workers.                                                                              |
| `npm run check:science`      | Offline Perseid data and fit, Python tests, focused Vitest cases, both guided reference events and the checked-in material study.                 |
| `npm run check:assets`       | After building, check distribution files, delivery, guide links, source documents, survey, regenerated landscape previews and shaders.            |
| `npm run check:visual`       | Capture and compare the 15 desktop scenes and 77 images.                                                                                          |
| `npm run check:production`   | After building, exercise public journeys, actual guide downloads and resource interruptions on an isolated copy of the current distribution.      |
| `npm run check:browsers`     | [Cross-browser preparation](#cross-browser-preparation) on two retained builds. Supply both evidence directories.                                 |
| `npm run check:release`      | Verify one committed revision, including the above coverage, the two-version rehearsal, motion clips, timing, memory and computational workloads. |

Standalone commands help investigate a working directory. For a targeted browser test use `npm run test:e2e -- e2e/sky-resilience.spec.ts`. A filtered run or diagnostic retry cannot qualify a release.

### Performance assessment

Run [the C.5.1 benchmark](performance.md) separately from browser tests and captures. It exercises a copy of a root production build. Its network profiles, clock comparisons, resource estimates and GPU timing pass have a different purpose from the single cold visits and controlled visual comparisons in `check:release`. Keep both records. An assessment can finish successfully with timings that warrant investigation.

### Performance qualification

Use the same clean commit and lockfile for all three input directories. Run each command to completion before starting the next. Keep the computer awake and leave the test browser undisturbed. Use the full local directory paths printed by each run in place of the three placeholders.

```sh
npm run check:release
VITE_BASE_PATH=/Emberwane/ npm run check
npm run check:pages
npm run check:browsers -- <release> <pages>
npm run bench:performance -- --cycles=20 --minutes=30 --repeats=3
npm run check:performance -- <release> <pages> <performance>
```

The benchmark rebuilds the root app after the Pages checks. [Browser preparation](#cross-browser-preparation) is an independent functional check. Keep that report alongside the timed evidence. No command publishes the app.

[The qualification runner](../../tools/release/performance/qualify.ts) verifies both mounts, the benchmark distribution against the root inventory, the scientific and visual checks and the full [measurement sequence](performance.md#reproduce-the-assessment). A later tooling revision may review a retained build with the same lockfile. The report identifies the candidate separately from the runner. Short or filtered benchmarks cannot substitute for the extended run.

The runner serves the recorded root files on loopback for a separate Thermal erosion observation, paused seeks, graphics recovery and five minutes of Perseids with a one-minute settled pause. Keep the new `summary.md`, `manifest.json`, `recovery.json` and `perseids.json` together under `release-evidence/`. The original benchmark retains its detailed `performance.md` and `measurements.json`.

An exit of 0 means the local checks met their thresholds. Exit 1 indicates a failed assertion or invalid evidence. Exit 3 requires review of a timing or resource signal or incomplete evidence. Record the reason and any repeat alongside the original run. Physical phone performance, energy use and real background behavior require [separate device checks](device-journeys.md). See the [C.5.5 findings](qualification.md) for the limits of this assessment.

### Accessibility evidence

Keep the [manual review record](accessibility.md#decision-record) with the identified build. The development and production suites cover complementary journeys. In the release evidence directory, check `integration.log` for the keyboard, touch and accessibility tree cases and `production.log` for the packaged app. The corresponding Playwright JSON reports include individual steps. Review the [scanner evidence](accessibility.md#scanner-results) in the production and Pages reports. Device checks remain separate. VoiceOver was skipped for C.3.5.

### Resize diagnostics

The [browser fixture](../../tools/release/browser.ts) installs a [window error listener](../../tools/release/resizeDiagnostics.ts) before application code in each scripted document. It records both loop messages without canceling the event. Each test keeps its count across navigation. The development, production, upgrade and Pages summaries use direct events, so a server echo cannot count twice. An event fails the case. Unexpected browser and server errors remain failures independently.

Check the `resize-events` annotation in each suite’s Playwright JSON file. On failure, the **Browser diagnostics** JSON attachment includes the route, elapsed time, viewport, workspace, editor, focus, calculation status and measured heights when available. The stage summary identifies affected test files and lines. A successful case missing its diagnostic count cannot qualify a release. Scripting-disabled cases have no application script to observe.

To repeat the paired calculation checks locally, build the root client and run the following from the project root. Keep the normal ports available. These filtered commands help diagnosis and do not qualify a release.

```sh
npm run build
npm run test:e2e -- e2e/solver-limits.spec.ts
npm run test:e2e -- --config=playwright.production.config.ts e2e-production/journeys.spec.ts -g 'fragmentation limit|real solver limit|Thermal failure and retry'
```

## GitHub Pages testing

The [tester site](https://chxoscode.github.io/Emberwane/) uses the case-sensitive project path `/Emberwane/`. Run the following after setup. The environment override applies only to the first command.

```sh
VITE_BASE_PATH=/Emberwane/ npm run check
npm run check:pages
```

1. The build checks notices against the lockfile and the [reviewed package inventory](../../INSTALL-LICENSING.md). Only `npm run licenses:generate` is intended to update the public notices. Check the generated diff before committing it.
2. The verifier inspects the existing build, makes a copy in a new evidence directory and serves it at the project path on port 4193. It checks file hashes, content types, missing paths, links and browser requests. Desktop and touch Chromium journeys exercise both showers, the demo, scientific workspaces, credits and all four downloads.
3. Require zero guide defects. The Pages, root asset, production and release checks all use the same [guide rules](#visitor-guides). A broken link blocks publication, including any of the 49 references retired in Gold B.5. Run `npm run build` without the override before standalone root checks. Full release verification sets its own root base.

The [workflow](../../.github/workflows/deploy.yml) checks every push to `main` without uploading or deploying. To publish **only when a tester update is approved**, confirm the intended revision is at the tip of `main`. Choose **Actions → Validate and publish Emberwane → Run workflow** on `main`. This reruns validation and publishes the verified copy from that run. Only the deploy job has Pages and identity-token write permissions. Keep the `github-pages` environment restricted to `main`.

Record the run URL, commit, artifact digest and deployment ID. Verify both the normal and `?demo` URLs, credits and guide downloads on the host. If a check fails, keep the current deployment and inspect the failing stage before trying another run. Never rerun an old automatic deployment workflow to test a fix. Production approval remains a separate [Gold D decision](gold-d.md).

## Cross-browser preparation

Run this separate check after both the root release and the local Pages checks pass for one clean revision. The standard release and GitHub workflow keep their existing Chromium requirements. [Playwright browser builds](https://playwright.dev/docs/browsers) give reproducible engine coverage. Verify native desktop browsers, page zoom and real touch devices separately using the [device sheet](device-journeys.md).

Use the local Playwright version from `npm ci`. Install the additional browser binaries once per Playwright version. The Firefox check on macOS uses an isolated temporary home to avoid the [profile startup issue](https://github.com/microsoft/playwright/issues/42768). It requires no changes to personal profiles or macOS security settings.

```sh
./node_modules/.bin/playwright install --only-shell chromium
./node_modules/.bin/playwright install firefox webkit
npm run check:browsers -- release-evidence/ROOT_RUN release-evidence/PAGES_RUN
```

Replace the two placeholders with the directories printed by `npm run check:release` and `npm run check:pages`, in that order. Each directory must still contain its manifest, inventory and packaged files. When preparing a new pair, run both from the same clean revision with the locked dependencies. A build from another checkout can be used if its revision and lockfile match. A current `dist/` folder alone is insufficient.

1. The [candidate reader](../../tools/release/deviceCandidate.ts) verifies the revision, tree, lockfile, successful checks, mount path and inventory on both builds. The [runner](../../tools/release/browsers.ts) serves the selected files on two temporary loopback ports at `/` and `/Emberwane/`. It checks both inventories again before finishing.
2. Each engine first attempts a WebGL 2 context with a texture limit of at least 4,096 px. Float buffer extensions are recorded for diagnosis. Application startup and actual rendering are checked independently. Missing engines and failed environment probes leave the run incomplete. An application or evidence failure blocks a pass.
3. The [journeys](../../e2e-browsers/journeys.spec.ts) check both showers, both landscapes, chart readings, worker output, Train and Recovery, a demo return and a draft through reflow. Each must run exactly once on each mount in each engine. After the chart updates, allow two animation frames before capturing the screen. For the reference peaks, check that the saved image contains a bright core inside the projected marker. For the occluded flight, require a hidden marker. No filters, retries, skipped cases or unexpected resize events qualify.
4. Review the new local `release-evidence/*-browsers-*/` summary, engine logs and JSON reports. Inspect each engine's workspace screenshots and browser diagnostics. The run records the application commit and the verification runner revision separately. Keep the referenced root and Pages runs alongside it. A pass authorizes no publication.

## Visitor guides

Each download should work as the only file in an empty folder. Visitor guides live in `docs/guides/`. Keep the longer repository documents for technical readers. Both sets are checked for valid local links and anchors.

| Workspace                                        | Source                                              | Suggested filename         |
| ------------------------------------------------ | --------------------------------------------------- | -------------------------- |
| Observation, either shower or the fictional demo | [Observing the sky](../guides/observation.md)       | `Emberwane-Observation.md` |
| Flight                                           | [Inspecting a meteor](../guides/flight.md)          | `Emberwane-Flight.md`      |
| Train                                            | [Following a persistent train](../guides/train.md)  | `Emberwane-Train.md`       |
| Recovery                                         | [Studying observer recovery](../guides/recovery.md) | `Emberwane-Recovery.md`    |

- Check the first heading, numbered walkthrough, **Protect your work**, **Troubleshooting** and **What the model can tell you** sections. The artifact must contain the exact source bytes for each guide, including short guides.
- Use inline Markdown links to headings in the same file. The guides currently have no dependencies on external resources. Before adding an optional public link, check its destination separately and record the verified URL in [the verifier](../../tools/release/guides.ts). Automated checks run offline. They do not confirm availability of public sites.
- In each workspace open **Help → Using this view** and download the matching guide. The browser checks verify the request for a fingerprinted Markdown file under the correct mount, its response type and bytes, and the saved file’s name, heading and contents. Review **All guides** and confirm a missing file or HTML response keeps the session intact. A retry can recover from a temporary failure. Keep the original tab open when following the new-tab option.

## Verify a committed revision

Start with a clean checkout. The optional reference must identify a trusted local commit with the release tooling. By default the source is HEAD.

```sh
git status --short
npm run check:release
```

The runner clones locally and checks out the requested commit in isolation. It never fetches a missing revision or modifies the operator's app. The development check builds the candidate once. The harness verifies a copy of those exact files. Its separate visual build adds an instrumented capture entry and never becomes the candidate. The previous build is created exclusively for comparison.

For example, `npm run check:release -- --ref gold-a-complete` uses that commit’s suite and distribution rules. The earlier `pre-gold` tag predates the runner. Follow its [historical instructions](reproducibility.md) instead.

The release run executes Vitest once. Its scientific stage runs the additional offline checks without repeating the focused tests. Research re-derivation from raw archives remains a [separate procedure](reproducibility.md#install-and-verify). The development suite retains synthetic fixtures. Production tests use public controls, including a real custom observation, editing and restoring work, the fictional demo, both showers, both landscapes and all four Help downloads.

Each upgrade case opens the earlier build on one loopback origin, switches the files served under that origin, verifies a real request for a missing retired file and checks recovery. The physics-only case deliberately retains the earlier inspector so its worker can be isolated. The earlier target must have a distinct hash and be cold at the switch. A rehearsal that cannot exercise that transition remains incomplete. Gold D repeats this on the actual host.

## Read the evidence

Each aggregate command prints the path of a fresh `release-evidence/<attempt>/` directory in the invoking checkout. Do not run cleanup commands that discard ignored files if you need to keep these records. The folder stays local and is excluded from the development server, formatting, lint and Git. The verifier preserves earlier attempts, including failures. It removes only its temporary checkouts.

- `summary.md` gives the disposition and links to stage logs. `manifest.json` records the source, tool versions, commands, elapsed times, results and warnings. Interrupted attempts retain their last written status.
- A current full candidate records the local package inventory and development notices in `licenses/`. Standalone builds write a separate ignored audit directory. Public notice bytes are checked independently of which optional platform tools were installed.
- `artifact/dist/` contains the candidate. Its sibling `files.json` lists paths, bytes, media types and SHA-256 values. The combined SHA-256 covers the compact JSON encoding of sorted [path, byte length, file SHA-256] tuples. No report is included in this digest.
- Unit and browser JSON reports accompany the suite logs. Each browser suite owns a separate results directory, including failure screenshots, downloaded files and update journals.
- `guides.json` records each visitor guide’s asset, title and link count. Its `issues` list must be empty. For any unresolved references, inspect the reported file, line, target and reason. A missing or unreadable guide can fail the stage before the file is written.
- `visual/` contains the capture manifest, images and measurements. The full run also records motion clips for V02, V04 and V08. Review movement, trail evolution and frame pacing separately. The motion files vary by recording and are never compared by hash.

| Exit | Meaning                                                                | Action                                                                                               |
| ---: | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
|    0 | All applicable automated checks passed.                                | Review outstanding manual and hosted obligations before considering publication.                     |
|    1 | A required assertion failed, including any guide defect.               | Inspect the affected stage and retain the attempt.                                                   |
|    2 | A historical revision passed engineering with reviewed guide blockers. | Keep launch blocked. Only older suites run through `--ref` can return this result.                   |
|    3 | Required evidence is incomplete or requires review.                    | Resolve the prerequisite or review the differing hardware, then repeat the applicable qualification. |

Failures take precedence over missing evidence, which takes precedence over historical guide blockers. A different graphics environment cannot reset the visual reference. A matched-environment change must be investigated before approval. Full verification uses the original Apple M5 Metal, Chromium and viewport reference for exact image comparisons. Gold C compares performance observations with device-specific budgets.

## Release decision

For a correction to a failed candidate, commit the correction and run the complete process again. Keep the previous evidence intact. Record the verified source and artifact digest separately in the tracker so documentation can refer to a commit that already exists. After pushing the verification record, check that the Pages digest still matches the reviewed build, upload and deploy were skipped, and the live deployment and tags are unchanged. A green report leaves publication subject to separate approval.

Gold B owns visitor journeys and downloads. A separate [five-person study](gold-b.md#completion-criteria) on the approved tester build establishes newcomer usability. Keep individual notes private and publish only aggregate findings. Gold C owns human motion review, assistive technology, physical devices, resize notifications and hardware budgets. Gold D owns actual hosting behavior, security, attribution, rollback rehearsal and explicit launch approval. Only the verified artifact directory can be considered for that later handoff.
