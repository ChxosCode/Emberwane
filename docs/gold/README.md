# Emberwane — Gold MVP release plan

**Current decision · December 16, 2026.** Gold A.2 is complete. The single restore record now retains the original edit baseline, latest valid request and last successful settings. Gold A.3 awaits discussion and separate approval. No deployment has been authorized.

The goal is a first hosted release that a newcomer can open, enjoy and understand, and that an experienced observer can trust. A visitor should be able to catch the opening meteor, replay it, inspect the science, recover from mistakes and return to the sky with their work intact.

## Release sequence

| Phase                                                                 | Objective                                                           | Relative effort | Evidence needed to finish                                                                                   |
| --------------------------------------------------------------------- | ------------------------------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------- |
| [Gold A — Engineering quality and reliability](gold-a.md)             | Make the existing simulator reproducible and resilient.             | Large           | A clean source build, verified recovery paths and repeatable scientific and browser checks.                 |
| [Gold B — User experience and discoverability](gold-b.md)             | Help visitors understand the sky and navigate the scientific tools. | Medium–large    | First-time task results, predictable navigation and working public guidance.                                |
| [Gold C — Visual polish, accessibility and device quality](gold-c.md) | Refine the existing interface and verify it on real hardware.       | Medium–large    | Visual comparisons, accessible workflows and measured device performance.                                   |
| [Gold D — Release engineering and hosted launch](gold-d.md)           | Prepare, verify and rehearse a reversible hosted release.           | Medium          | A reviewed candidate, hosted preview, distribution checks, recovery rehearsal and separate launch decision. |

Discuss and refine each phase before implementing it. Test changes as they land. Each phase should leave a working version that can be verified independently. If work crosses phases, keep the responsibilities explicit. For example, Gold A verifies downloadable links, Gold B owns the guide content, Gold C checks readability, and Gold D checks the files served by the host.

## Progress tracker

This table is the current status record. The linked plans contain the detailed acceptance checklists. An unchecked item describes proposed work. Earlier review results are evidence for planning and do not close a Gold task.

| Work                                                                                              | Status              | Next decision or evidence                                                      |
| ------------------------------------------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------ |
| [Initial review](review.md)                                                                       | Complete            | Findings recorded for follow-up.                                               |
| [A.1 — Source control and reproducibility](gold-a.md#a1-source-control-and-reproducibility)       | Complete            | [Recovery and verification record](reproducibility.md#verification-record).    |
| [A.2 — Architecture and state integrity](gold-a.md#a2-architecture-and-state-integrity)           | Complete            | [Session semantics and regression evidence](gold-a.md#a2-regression-evidence). |
| [A.3 — Resource loading and failure recovery](gold-a.md#a3-resource-loading-and-failure-recovery) | Awaiting discussion | Review essential resources, fallback behavior and recovery paths.              |
| [A.4 — Computational and runtime reliability](gold-a.md#a4-computational-and-runtime-reliability) | Proposed            | Review worker guarantees, stress cases and scientific references.              |
| [A.5 — Testing and release verification](gold-a.md#a5-testing-and-release-verification)           | Proposed            | Agree on verification levels and retain a clean run.                           |
| [Gold B](gold-b.md)                                                                               | Awaiting discussion | Review first use, navigation, science explanations and Help.                   |
| [Gold C](gold-c.md)                                                                               | Awaiting discussion | Agree on devices, accessibility criteria and performance targets.              |
| [Gold D](gold-d.md)                                                                               | Awaiting discussion | Review the candidate, hosting, security and distribution plan.                 |
| Initial public release                                                                            | On hold             | Explicit owner approval of the verified candidate.                             |

### Keeping progress current

Update this table and the affected phase checklist together whenever work starts, a decision changes scope, a blocker appears or verification finishes. Use **In progress**, **Blocked**, **Ready for review** and **Complete** as work advances. Record the blocker or next action in the last column. Check an acceptance item only against evidence. If a check regresses, reopen it and record why.

Add a dated entry below for each material change. Include the phase, decision or outcome, relevant source revision when available, checks run, remaining gaps and next step. Link to durable evidence or give a reproducible command. Keep the historical [review findings](review.md) intact so later work can be compared with the starting point.

### Progress log

| Date       | Work              | Outcome and evidence                                                                                                                                                                                                | Next step                                                                 |
| ---------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 2026-12-16 | Release review    | Reviewed the current build, source, scientific checks, user journeys and failure cases. [Baseline evidence and limitations](review.md).                                                                             | Prioritize release readiness ahead of feature expansion.                  |
| 2026-12-16 | Planning          | Documented A–D and the Gold A findings. Verified formatting, local links, section anchors, reference event IDs and command names. No implementation started.                                                        | Owner reads Gold A and decides when to begin.                             |
| 2026-12-16 | A.1 baseline      | Reviewed 740 files and verified staged bytes. Tagged `560c5de` as `pre-gold`. Clean local clone passed the locked install, engineering and Perseid checks.                                                          | Verify browser workflows, visual references and private backup.           |
| 2026-12-16 | A.1 recovery      | Verified private [ChxosCode/Emberwane](https://github.com/ChxosCode/Emberwane) and restored the tag from GitHub. Both clones matched all 39 built files and 77 images. Each passed 10 production checks.            | Address the daylight test setup in a follow-up.                           |
| 2026-12-16 | A.1 browser       | Both clones of the original tag passed 228 of 229. The daylight test tried to center the Sun with the conditions panel closed. Reopening it after verifying the new UTC passed three consecutive targeted runs.     | Rerun all browser tests without changing the tag.                         |
| 2026-12-16 | A.1 complete      | The isolated follow-up passed all 229 browser tests, 923 unit tests, the Perseid checks and all three asset checks. All 39 production files matched the baseline. [Guide and measurements](reproducibility.md).     | Discuss Gold A.2 before implementation.                                   |
| 2026-12-16 | A.2.1 contracts   | Added browser regressions for all six confirmed defects. Against the A.1 build, seven cases failed and three controls passed.                                                                                       | Verify each affected path after the fixes.                                |
| 2026-12-16 | A.2.2 time        | Separated configured UTC and temporary history. Tested marker selection, both Recovery exits, midnight, aligned minutes, search bounds and bookmarks at 3600×.                                                      | Preserve exact replay under interruption.                                 |
| 2026-12-16 | A.2.3 restoration | Saved original, requested and successful inputs separately. Covered swaps, pending and failed Thermal changes, the 316/322 mg fallback and both shutter restore paths.                                              | Confirm no unrelated edits or graph choices consume the restore slot.     |
| 2026-12-16 | A.2.4 transitions | Consolidated Flight and study return state. Verified the 10× landscape hold on cancel and retry. All ten initial browser cases passed after correction.                                                             | Run the isolated suite and compare the A.1 references.                    |
| 2026-12-16 | A.2.5 complete    | Passed 942 Vitest and 239 Playwright tests, the Perseid checks and 10 production checks. Verified both event identities, six peak times and 77 identical images against the [A.1 manifest](pre-gold/manifest.json). | Discuss A.3. Review recurring development resize notifications in Gold C. |

## Release scope

Preserve the feature set through [8B.5](../perseids/observing.md). Keep the Geminids over Open Prairie at startup, the Perseids, Mountain Valley, the fictional demo, astronomical navigation, both guided and custom observations, Flight, Train and Recovery. Keep the unobstructed sky and existing amber-and-teal visual language. Preserve scientific calibration, experimental labels and deterministic replay.

The project remains client-side. Retain Vue, strict TypeScript, Vite, Three.js, WebGL 2, GLSL and the worker boundary. Keep local resources and the current account-free workflow. Firebase Hosting is the intended release destination.

Defer [8C–8E](../milestone-8.md) and [Milestones 9–14](../roadmap.md). Exclude new showers and sporadics, creation tools, new scientific models, environments and atmospheric effects, audio, capture and export, WebGPU migration, accounts, persistent experiments, a backend or a wholesale redesign. Limit structural changes to demonstrated problems. A discovered scientific discrepancy needs its own documented review before changing a reference result.

## Launch decision

- [ ] Gold A–C have evidence for their agreed checks. The release scope and known limitations are recorded.
- [ ] Gold D has verified the exact candidate on the intended host, including security, notices, browser support, updates and recovery.
- [ ] No critical or high-severity release defects remain open. Lower-priority exceptions have a recorded rationale and follow-up.
- [ ] The owner explicitly approves the identified candidate for public release.
- [ ] After publication, verify the live opening, both showers, inspection and downloads. Record the outcome or recovery action.

After the initial release, review user feedback and stabilize the published build before deciding whether to resume the product roadmap.
