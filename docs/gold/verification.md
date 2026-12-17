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

| Command                     | Use                                                                                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`             | Routine lint, formatting, Vitest, strict TypeScript and production build.                                                                         |
| `npm run check:integration` | Development Chromium suite on a dedicated server with three workers.                                                                              |
| `npm run check:science`     | Offline Perseid data and fit, Python tests, focused Vitest cases, both guided reference events and the checked-in material study.                 |
| `npm run check:assets`      | After building, check distribution files, delivery, guide links, source documents, survey, regenerated landscape previews and shaders.            |
| `npm run check:visual`      | Capture and compare the 15 desktop scenes and 77 images.                                                                                          |
| `npm run check:production`  | After building, exercise public journeys, actual guide downloads and resource interruptions on an isolated copy of the current distribution.      |
| `npm run check:release`     | Verify one committed revision, including the above coverage, the two-version rehearsal, motion clips, timing, memory and computational workloads. |

Standalone commands help investigate a working directory. For a targeted browser test use `npm run test:e2e -- e2e/sky-resilience.spec.ts`. A filtered run or diagnostic retry cannot qualify a release.

## Verify a committed revision

Start with a clean checkout. The optional reference must identify a trusted local commit with the release tooling. By default the source is HEAD.

```sh
git status --short
npm run check:release
```

The runner clones locally and checks out the requested commit in isolation. It never fetches a missing revision or modifies the operator's app. The development check builds the candidate once. The harness verifies a copy of those exact files. Its separate visual build adds an instrumented capture entry and never becomes the candidate. The previous build is created exclusively for comparison.

The release run executes Vitest once. Its scientific stage runs the additional offline checks without repeating the focused tests. Research re-derivation from raw archives remains a [separate procedure](reproducibility.md#install-and-verify). The development suite retains synthetic fixtures. Production tests use public controls, including a real custom observation, editing and restoring work, the fictional demo, both showers, both landscapes and all four Help downloads.

Each upgrade case opens the earlier build on one loopback origin, switches the files served under that origin, verifies a real request for a missing retired file and checks recovery. The physics-only case deliberately retains the earlier inspector so its worker can be isolated. The earlier target must have a distinct hash and be cold at the switch. A rehearsal that cannot exercise that transition remains incomplete. Gold D repeats this on the actual host.

## Read the evidence

Each aggregate command prints the path of a fresh `release-evidence/<attempt>/` directory in the invoking checkout. Do not run cleanup commands that discard ignored files if you need to keep these records. The folder stays local and is excluded from the development server, formatting, lint and Git. The verifier preserves earlier attempts, including failures. It removes only its temporary checkouts.

- `summary.md` gives the disposition and links to stage logs. `manifest.json` records the source, tool versions, commands, elapsed times, results and warnings. Interrupted attempts retain their last written status.
- `artifact/dist/` contains the candidate. Its sibling `files.json` lists paths, bytes, media types and SHA-256 values. The combined SHA-256 covers the compact JSON encoding of sorted [path, byte length, file SHA-256] tuples. No report is included in this digest.
- Unit and browser JSON reports accompany the suite logs. Each browser suite owns a separate results directory, including failure screenshots, downloaded files and update journals.
- `guides.json` identifies each unresolved link by file, line and destination. Only the reviewed 49 occurrences from A.4 are classified as existing Gold B blockers. Replacing one with a different broken link is a new failure.
- `visual/` contains the capture manifest, images and measurements. The full run also records motion clips for V02, V04 and V08. Review movement, trail evolution and frame pacing separately. The motion files vary by recording and are never compared by hash.

| Exit | Meaning                                                      | Action                                                                                               |
| ---: | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
|    0 | All applicable automated checks passed.                      | Review outstanding manual and hosted obligations before considering publication.                     |
|    1 | A required assertion failed, including any new guide defect. | Inspect the affected stage and retain the attempt.                                                   |
|    2 | Engineering passed but reviewed guide blockers remain.       | Keep launch blocked. Repair the guides in Gold B and run a fresh candidate.                          |
|    3 | Required evidence is incomplete or requires review.          | Resolve the prerequisite or review the differing hardware, then repeat the applicable qualification. |

Failures take precedence over missing evidence, which takes precedence over known downstream blockers. A different graphics environment cannot reset the visual reference. A matched-environment change must be investigated before approval. Full verification uses the original Apple M5 Metal, Chromium and viewport reference for exact image comparisons. Gold C compares performance observations with device-specific budgets.

## Release decision

For a correction to a failed candidate, commit the correction and run the complete process again. Keep the previous evidence intact. Record the verified source and artifact digest separately in the tracker so documentation can refer to a commit that already exists. Neither a green report nor an annotated engineering tag authorizes publication.

Gold B owns visitor journeys and downloadable content. Gold C owns human motion review, assistive technology, physical devices, resize notifications and hardware budgets. Gold D owns actual hosting behavior, security, attribution, rollback rehearsal and explicit launch approval. Only the verified artifact directory can be considered for that later handoff.
