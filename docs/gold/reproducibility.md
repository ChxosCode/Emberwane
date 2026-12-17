# Reproducing the pre-Gold baseline

[Gold A.1 checklist](gold-a.md#a1-source-control-and-reproducibility) · [Verification status](README.md#progress-tracker) · [Reference manifest](pre-gold/manifest.json) · [Desktop measurements](pre-gold/measurements.csv)

Use [candidate verification](verification.md) for the current release procedure. The steps below describe the historical comparison.

The annotated tag `pre-gold` identifies the simulator through Milestone 8B.5, before stabilization. The follow-up on `main` contains this guide, the reference measurements, one browser test correction and three changes to offline tools. Keep this guide open when checking out the tag.

| Git object    | Full identifier                            |
| ------------- | ------------------------------------------ |
| Annotated tag | `8457c552d7923e50df4ef08f5b73704a1d78be64` |
| Source commit | `560c5de0124eb2e6c029cdfa90f7d0b4754b16d6` |
| Source tree   | `a5da1d2a180fb948bb6fa148cb244e151625da0f` |

## Verification record

The initial revision contains 740 reviewed files. All staged bytes matched the source. On December 16, 2026, independent local and private GitHub clones resolved the same annotated tag, commit and tree. The GitHub clone passed `git fsck --full`. The source backup is separate from Firebase Hosting.

| Pre-Gold check            | Result                                                                                                                                                                                                                                    |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clean installation        | Both clones installed from the unchanged lockfile. npm 11 warned that the optional macOS dependency `fsevents` has an install script without an explicit approval rule. Installation and verification succeeded with the existing policy. |
| Engineering               | Formatting, lint, strict type checking, 923 Vitest tests and production build passed.                                                                                                                                                     |
| Perseids                  | Seven offline artifacts, the fit from 63,790 trajectories, 23 Python tests and 225 focused Vitest tests passed. The focused Vitest tests overlap the 923.                                                                                 |
| Production                | All 39 files matched between builds. Both passed the 10 local browser checks described below, including both workers.                                                                                                                     |
| Visual                    | Both sets of 77 image hashes and both measurement files matched the earlier 8B.5 desktop capture.                                                                                                                                         |
| Development browser suite | Both clones of the unchanged tag passed 228/229 with one [daylight test timeout](#install-and-verify). The corrected test passed three targeted reruns and the isolated follow-up passed 229/229 in 7.6 minutes.                          |
| Follow-up                 | The three asset checks, lint, formatting, type checks, unit tests and Perseid checks passed. All 39 files in the resulting production build matched the baseline byte for byte.                                                           |

The production checks used Playwright Chromium at 1280 × 800 and emulated touch at 390 × 844. The development server logged ResizeObserver notifications during the regression runs. The production smoke checks saw WebGL readback warnings during captures and no application errors. Physical device testing and hosted behavior remain with Gold C and D.

## Get a clean copy

Use a new destination for every independent check. Leave any current work in its original directory. The local recovery path below works from the root of a clone that already contains the tag.

```sh
git clone --no-local --single-branch --branch pre-gold . ../Emberwane-pre-gold
cd ../Emberwane-pre-gold
```

For remote recovery, use [ChxosCode/Emberwane](https://github.com/ChxosCode/Emberwane). Access requires an authorized GitHub account. On a new Mac, install [GitHub CLI](https://formulae.brew.sh/formula/gh) if needed. Skip login if `gh auth status` already shows the correct account. If prompted during login, decline global Git configuration to keep the helper local to this repository.

```sh
brew install gh
gh auth login --hostname github.com --git-protocol https --web
gh api user --jq .login
git -c credential.https://github.com.helper= -c 'credential.https://github.com.helper=!gh auth git-credential' clone https://github.com/ChxosCode/Emberwane.git Emberwane-restore
cd Emberwane-restore
git config --local --replace-all credential.https://github.com.helper ''
git config --local --add credential.https://github.com.helper '!gh auth git-credential'
git switch --detach pre-gold
```

In either copy, verify the three identifiers above in order. The working tree should be clean. Detached HEAD is expected. Use `git switch -c codex/recover-pre-gold` in the recovery copy if you intend to make changes.

```sh
git rev-parse refs/tags/pre-gold
git rev-parse HEAD
git rev-parse 'HEAD^{tree}'
git status --short
```

Author settings are local to each clone. For work as the repository owner, first verify that `gh api user --jq .login` prints `ChxosCode`. Then configure the [ID-based no-reply address](https://docs.github.com/en/account-and-profile/reference/email-addresses-reference). Other contributors should use their own identity.

```sh
git config --local user.name ChxosCode
git config --local user.email "$(gh api user --jq .id)+ChxosCode@users.noreply.github.com"
```

## Install and verify

The reference machine used Apple silicon macOS, Git 2.54.0, Node 26.13.1, npm 11.20.0 and Python 3.9.6. Use the Node version in [`.nvmrc`](../../.nvmrc). The Perseid tools require Python 3.9+ and its standard library. The locked Playwright dependency selects the Chromium headless shell. The browser needs WebGL 2.

Run from the fresh checkout. The first install may download packages and the browser. The normal build uses versioned local inputs. Keep the [pinned source table bytes](../../.gitattributes), generated calibrations, landscape art and runtime assets intact.

```sh
node --version
npm --version
python3 --version
npm ci
npx playwright install chromium --only-shell
npm run check
npm run check:perseids
CI=1 npm run test:e2e -- --workers=3
git status --short
```

The [browser configuration](../../playwright.config.ts) starts a development server on `127.0.0.1:5173`. Setting `CI=1` prevents reuse of another checkout's server. If that address is occupied, resolve the conflict before testing. Run one full browser suite at a time. A concurrent run exceeded the default screenshot timeout in the 2× detector test. A run should leave no tracked changes.

**Known difference at the tag.** The historical daylight test waits for **Center Sun** on a newly opened map. The map starts with **Observing conditions** closed, so that step times out. The [updated test](../../e2e/visibility.spec.ts) on `main` checks 17:00 UTC and opens the panel before centering the Sun. The brightness and pixel comparisons are unchanged. To run the corrected suite, use a separate clean checkout of `main`. Keep the tag intact.

For full research re-derivation, see the [GMN trajectory archive procedure](../perseids/flights.md#reproduce), [Milky Way EXR processing](../milky-way.md) and [historical landscape gallery](../panorama-production.md). The original archives, EXR and 7G.1 proof gallery are optional inputs for those tasks. Generated builds, credentials, dependencies, test output and local captures stay outside source control.

On `main`, the three asset checks import Chromium from the declared `@playwright/test` dependency. Run them separately from the browser suite.

```sh
npm run check:panoramas -- --verify
npm run check:stars
npm run check:galaxy-shader
```

## Verify the public build

Serve the `dist/` created by `npm run check` separately from the development suite. Start in a new browser context and stop the preview with Control+C after verification.

```sh
npm run preview -- --host 127.0.0.1 --port 4195 --strictPort
```

1. Open the printed URL. Confirm Geminids over Open Prairie at 1×, 349° azimuth, 45° altitude and 72° vertical field of view. Select the opening meteor or rewind to replay it.
2. Exercise both **Watch** and **Inspect** choices for each shower. Compare the same crossing and model peak using the table below. In the Perseid example, rewind ten seconds just after the crossing. Tap the replayed meteor to open Flight.
3. From Geminid inspection open **After flight → Study recovery**, then return to Flight. In **Explore → Follow a persistent train**, verify the one-minute reading and return.
4. In **Compare landscapes**, change Open Prairie to Mountain Valley and back. The same meteor at 08:03:48.871 UTC changes from Seen to Obscured and back to Seen.
5. Open a custom sky and request **All sky**. Verify the report completes. Check both workers, dynamic inspectors, catalog, fonts, survey and landscape resources load without application errors or external data requests.
6. Inspect the build contents. Confirm no development client, fixture entry, visual capture stage, source maps or raw study archives ship. A local Vite preview may return the app shell for an unknown URL. Inspect the body and files rather than relying on status alone. Check actual hosted missing-file responses in Gold D.

## Scientific references

Both examples use Chicago at 41.8781° N, 87.6298° W, elevation 180 m, seed 837294 and the intact reference material for numerical comparisons. Times below are UTC with milliseconds as displayed. The [manifest](pre-gold/manifest.json) records full event IDs, versions, start times, mass thresholds, unrounded mass and air-relative speed.

| Shower and date              | Entry at 120 km | Empirical peak | Classical peak | Thermal peak |
| ---------------------------- | --------------- | -------------- | -------------- | ------------ |
| Geminids · December 14, 2026 | 08:01:26.533    | 08:01:27.462   | 08:01:27.919   | 08:01:27.711 |
| Perseids · August 13, 2026   | 08:18:21.488    | 08:18:22.000   | 08:18:22.357   | 08:18:22.207 |

The guided Geminid inspection starts on Thermal. The Perseid opens on Empirical. Compare identical models before diagnosing a difference. The [Geminid identity test](../../src/simulation/showers/index.test.ts) and [Perseid example test](../../src/observer/perseidExamples.test.ts) exercise these reference particles in the normal test suite.

## Visual comparison

The reference covers 15 scenes, 42 stills and 35 corresponding sky-only images. It uses Chromium 160.0.8195.19 with ANGLE Metal on Apple M5, 1280 × 800 at DPR 1. Mountain Valley uses appearance revision 5 and obstruction revision 4. Open Prairie uses revisions 4 and 1. V01 and V02 intentionally use the valley. The public opening and Perseid checks above cover different views.

Use a fresh output directory. The example below assumes the recovery copy is a sibling of the original `Emberwane` checkout on `main`, where the reviewed CSV lives. Adjust the comparison path if needed.

```sh
npm run baseline -- --stills --profile desktop --out visual-baselines/recheck
shasum -a 256 visual-baselines/recheck/measurements.csv
diff -u ../Emberwane/docs/gold/pre-gold/measurements.csv visual-baselines/recheck/measurements.csv
```

The [compact manifest](pre-gold/manifest.json) records the source, toolchain, capture environment and settings. Reconstruct a scene's settings by starting with `capture.defaultSettings` and replacing the top-level keys present in `capture.scenes[sceneId].settings`. Row names in the [measurements](pre-gold/measurements.csv) start with the scene ID. Each row includes UTC, pointing, quality, landscape revisions, measurements, the image digest and, when present, the digest for its `-sky.png` control.

The original capture is in the ignored directory `visual-baselines/pre-gold-560c5de0124e/` on the reference machine. A completed capture writes its full `manifest.json` last. The repository keeps the portable measurements and settings. Exact hash comparisons require matched browser, GPU, rendering configuration and inputs. On different hardware, review scene settings, images and measurements using the [visual protocol](../visual-baselines.md) before interpreting differences. Preserve historical references.
