# 7G · Landscape art direction

**Both 7G.1 studies were approved.** The 7G.2 release uses these compositions in the [full-turn landscapes](panorama-production.md), including [optional prairie motion](prairie-motion.md).

Open `index.html` in the Emberwane-7G1 review folder. A local copy lives under `visual-baselines/7g1/`. Select **Earlier**, **Current** or **Proposed** to see the same camera framing. **Compare horizons** brings all three terrain crops together. Use **Full frame** to check how much attention the sky receives.

## Mountain Valley · Light between ridges

The 7F summit occupies the warmest part of the dawn. The proposal restores the low saddle in the [original ridgeline](../src/landscapes/fixtures/ridgeline-v1.png). Fine lines of snow describe the two mountain shoulders. Dark, uneven firs frame the sides. Toward the middle, alternating blue spurs and faint mist lead the eye to the light.

**Review question** — Does the opening feel deep enough while still leaving the dawn as the focal point?

## Open Prairie · A field under starlight

The 7C and 7F views already share the same low skyline and solitary oak. The proposal carries a finer texture across the foreground, with a common lean to the grasses. A few seed heads pick up cool light. A slight separation between the distant folds gives the oak room to stand out.

**Review question** — Are the foreground accents quiet enough for watching faint meteors, or should they sit closer to the darkness of 7C?

## Matched views

Both studies use the [fixed Chicago scenes](visual-baselines.md) from December 14, 2026. Each comparison holds the camera, sky settings and exposure constant at 1280 × 800, Natural sky, with no flights or grass motion.

| Scene                 | UTC          | Azimuth | Elevation | Vertical field | Clear sky pixels changed from 7C |
| --------------------- | ------------ | ------: | --------: | -------------: | -------------------------------: |
| V13 · Mountain Valley | 12:54:00.000 |    120° |       14° |            72° |                     0 of 630,040 |
| V11 · Open Prairie    | 08:03:48.871 |    180° |        8° |            72° |                     0 of 583,021 |

An isolated 7C render first reproduced both earlier PNGs byte for byte. The concept paintings supplied terrain color and texture at these two viewpoints. The renderer retained the earlier terrain coverage, including the openings in the branches. Every completely uncovered sky pixel matched the corresponding bare sky render. The gallery includes the capture settings and image hashes in `proofs.json` and the art prompts in `process.txt`.

## 7G.2 · Full panoramas

The approved paintings supply offline terrain detail. In the valley the original opening faces southeast. Two new painted ranges and three overlapping fir stands complete the turn. On the prairie the earlier oak, terrain folds and fine grasses supply the foundation. The angular projection places the painted foreground around the observer. The live renderer still computes the sky and responds to sunlight, moonlight and fireballs independently.

The [review tool](../tools/visual/landscapeReview.mjs) compares the approved studies with 1280 × 800 High captures at the original UTC, camera, observing conditions and lens settings. Choose **Compare approved** to move a divider or **All horizons** for matching crops. The original and previous frames are the 7C and 7F views.

| Mean absolute difference from the approved terrain, RGB levels out of 255 |   7C |    7F | 7G.2 |
| ------------------------------------------------------------------------- | ---: | ----: | ---: |
| Mountain Valley                                                           | 8.67 | 17.45 | 2.09 |
| Open Prairie                                                              | 6.02 |  7.13 | 1.02 |

This comparison uses the pixels with any terrain coverage in the approved frames, including partially covered edges. It measures fidelity to those views. It does not score artistic quality. A 640 × 160 upper sky sample matched exactly across all four versions in both scenes. Of 630,040 clear valley pixels in the proposal, 4,549 differ in the live scene, mainly where the reconstructed trees frame the opening. Every one of the 583,021 clear prairie pixels matched.

See the [source artwork](../tools/landscapes/README.md), [production and comparison commands](panorama-production.md), [live baseline](visual-7g2.csv) and [visibility changes](landscapes.md).
