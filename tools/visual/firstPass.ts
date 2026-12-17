import { randomInt } from 'node:crypto'

// Screen directions in the five fixed camera views (see scenes.ts).
// V05 spans only about 0.3° in total and can look stationary.
const directions: Readonly<Record<string, string>> = {
  V02: 'down',
  V03: 'down',
  V04: 'down-left',
  V05: 'near-stationary',
  V08: 'down',
}

export function hasFirstPass(id: string) {
  return Object.hasOwn(directions, id)
}

type Recorded = {
  scene: { id: string }
  clips: readonly { variant: string; file: string }[]
}

/** The sky and flight seeds are fixed. Vary presentation order alone and
 * record it with the study, so a session can be reviewed exactly. */
export function firstPassTrials(
  results: readonly Recorded[],
  pick: (limit: number) => number = randomInt,
) {
  function shuffled<T>(items: T[]) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = pick(i + 1)
      const t = items[i]!
      items[i] = items[j]!
      items[j] = t
    }
    return items
  }
  const groups = results
    .filter((r) => hasFirstPass(r.scene.id) && r.clips.length)
    .map(({ scene, clips }) =>
      shuffled(
        (['control', 'glare', 'empty'] as const).map((variant) => {
          const clip = clips.find((c) => c.variant === variant)
          if (!clip) throw Error('Missing ' + variant + ' recording for ' + scene.id)
          return {
            scene: scene.id,
            variant,
            file: clip.file,
            expected: variant === 'empty' ? 'none' : directions[scene.id]!,
          }
        }),
      ),
    )
  const trials = []
  for (let round = 0; round < 3; round++) {
    shuffled(groups)
    if (groups.length > 1 && groups[0]![round]!.scene === trials.at(-1)?.scene)
      groups.push(groups.shift()!)
    for (const group of groups) trials.push(group[round]!)
  }
  return trials
}
