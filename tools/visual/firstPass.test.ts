import { describe, expect, it } from 'vitest'
import { firstPassTrials, hasFirstPass } from './firstPass'
import { scenes } from './scenes'
import { movies } from './variants'

const recordings = scenes.map((scene) => ({
  scene,
  clips: [...movies(scene), ...(hasFirstPass(scene.id) ? ['empty'] : [])].map((variant) => ({
    variant,
    file: scene.id + '-' + variant + '.webm',
  })),
}))

describe('unlabeled playback sessions', () => {
  it('interleaves both lenses and matched sky controls without changing the source recordings', () => {
    const original = structuredClone(recordings)
    for (const pick of [() => 0, (limit: number) => limit - 1]) {
      const trials = firstPassTrials(recordings, pick)
      expect(trials).toHaveLength(15)
      expect(new Set(trials.map((t) => t.file)).size).toBe(15)
      expect(trials.filter((t) => t.expected === 'none')).toHaveLength(5)
      expect(trials.every((t, i) => !i || t.scene !== trials[i - 1]!.scene)).toBe(true)
      for (const scene of ['V02', 'V03', 'V04', 'V05', 'V08']) {
        const samples = trials.filter((t) => t.scene === scene)
        expect(samples.map((t) => t.variant).sort()).toEqual(['control', 'empty', 'glare'])
        expect(samples.find((t) => t.variant === 'empty')?.expected).toBe('none')
        expect(samples[0]!.file.startsWith(scene)).toBe(true)
      }
    }
    expect(firstPassTrials(recordings, () => 0)).not.toEqual(
      firstPassTrials(recordings, (n) => n - 1),
    )
    expect(recordings).toEqual(original)
  })

  it('supports partial and stills-only runs and rejects unpaired recordings', () => {
    const crossing = recordings.find((r) => r.scene.id === 'V04')!
    expect(firstPassTrials([crossing])).toHaveLength(3)
    expect(firstPassTrials([{ ...crossing, clips: [] }])).toEqual([])
    expect(firstPassTrials([recordings.find((r) => r.scene.id === 'V13')!])).toEqual([])
    expect(() =>
      firstPassTrials([
        { ...crossing, clips: crossing.clips.filter((c) => c.variant !== 'empty') },
      ]),
    ).toThrow('Missing empty')
  })
})
