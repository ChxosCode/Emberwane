# Gold B.5.6 — Newcomer study

Use this protocol to find out whether five people who are new to Emberwane can watch, replay and inspect a meteor, visit another shower and recover their original sky. The [Gold B checklist](gold-b.md#completion-criteria) stays open until the results and fixes have been reviewed. This document contains no session results.

## Before inviting anyone

1. Review the B.5 engineering record. Require both automated checks to pass. Obtain separate owner approval for the exact tester update before running the [manual Pages workflow](verification.md#github-pages-testing).
2. Confirm the deployed files match the reviewed Pages artifact. Record the tested commit, artifact SHA-256, deployment ID and test date. Requalify if the build changed. Check the normal opening, direct demo, downloads and credits on the deployed site.
3. Recruit five people unfamiliar with this interface. Include phones and desktops and a mix of astronomy experience where possible. Use the same approved build for all five. Ask permission to take private notes. Avoid names, personal locations, account information and recordings.
4. Use a fresh browser session for each person with the default opening and no preexisting work. A participant should first see the sky when the first task begins. Read one prompt at a time. Keep this answer key out of view.

## Five tasks

Tell the visitor that they may use anything inside the app, may stop at any time and should say when they are unsure. Let them try each task independently before offering any help. Give no button names or directions beyond the prompts.

| Task       | Read to the participant                                                    | What counts as completion                                                                                                                                                                                                                       |
| ---------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Witness | Open Emberwane. What is happening in the sky?                              | Identifies the simulated shower and observes a meteor. Record whether they caught the opening streak on the first pass.                                                                                                                         |
| 2. Replay  | Can you watch that same meteor again?                                      | Replays the same event. The featured replay or a correctly timed rewind and view both count. Seeing a different meteor does not count.                                                                                                          |
| 3. Visit   | Temporarily visit the Perseids. We will come back to this sky later.       | Reaches a Perseid example while retaining the original Geminid observation. Replacing the observation through settings misses this goal.                                                                                                        |
| 4. Inspect | Find out how bright one of these meteors was from your observing location. | Opens a Perseid flight and identifies received magnitude at a stated instant. For the featured Empirical Perseid at its emission peak, the expected display is −1.24 mag. Check the actual reading if they choose another event, model or time. |
| 5. Return  | Return to the original sky you left before visiting the Perseids.          | Restores the original Geminid visit with its position and playback preference. Returning to the Perseid sky or starting a new Geminid example is only an intermediate step.                                                                     |

Observe the original time, view and play state at departure, without coaching the participant. Allow for elapsed playback after a successful return. If a missed task prevents the next attempt, privately prepare the required starting state, such as a fresh featured replay or a Perseid visit from Geminids. Do not demonstrate the next action. Note the reset and score the next task independently.

If time permits, invite the visitor to change a meteor and recover their work after leaving it. This optional exercise can reveal unexpected work loss. Keep it separate from the five scored tasks.

## Record outcomes privately

Keep the blank facilitator sheet and one copy per participant under `release-evidence/studies/`, outside build, verification and upload folders. Use anonymous codes. Keep timing, individual comments, device details and notes there. Never stage these files or paste them into workflow logs, public issues or the tracker. Git ignores the folder, but that cannot prevent manual disclosure.

Choose one result per person and task.

- **Independent** means they completed the task without hints or Help.
- **With Help** means they completed it independently by finding in-app guidance or a visitor guide.
- **Assisted** means they completed it after a hint or demonstration.
- **Missed** means they attempted it without completing it.
- **Blocked** means they could not attempt it even after a neutral reset. Record the cause and keep the denominator at five.

## Decide and report

Require at least **four of five unaided completions for each task**. Add Independent and With Help. Do not average across tasks. Investigate any critical failure or unexpected loss of work regardless of the score. The small study identifies problems to investigate and does not establish a success rate for the wider public.

Publish only the verified build identity, grouped task counts, recurring difficulties, fixes and retest decisions in the [Gold tracker](README.md). Review the summary for identifying details. Omit individual rows, raw quotations, screenshots and device or timing combinations. For each task report unaided completions out of five, how many of those used Help and the remaining counts by outcome.

Preserve the original results. Fix significant problems, verify a revised build, then retest the affected tasks with fresh newcomers under the same conditions and threshold. Keep each round separate. Returning participants can confirm a specific fix but cannot replace first attempts. Record the decision and remaining limitations before closing Gold B.
