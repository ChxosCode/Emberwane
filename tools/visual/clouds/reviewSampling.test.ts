import { expect, it, vi } from 'vitest'
import {
  samplingViews,
  samplingState,
  samplingScenes,
  samplingMotion,
  timingScenes,
  repeatSampling,
  timedSamplers,
} from './reviewSampling'
import { panResidual } from './panResidual'
import { gallery } from './gallery'
import { sequence } from './lightingSequence'

it('uses a shared Linear baseline and independent equal-budget pattern trials', () => {
  for (const id of ['CL02', 'CL18', 'CL24']) {
    const stills = samplingViews(id, true, false)
    const pan = samplingViews(id, true, true)
    expect(stills.map((v) => v.sampling!.march).slice(0, 5)).toEqual([
      'fixed',
      'combined',
      'distance',
      'adaptive',
      'skip',
    ])
    expect(new Set(stills.map((v) => v.label)).size).toBe(stills.length)
    expect(pan.map((v) => v.sampling!.march)).toEqual([
      'fixed',
      'combined',
      'fixed',
      'fixed',
      'fixed',
    ])
    expect(
      pan.filter((v) => v.sampling!.march === 'fixed').map((v) => v.sampling!.pattern),
    ).toEqual(['screen', 'midpoint', 'direction', 'world'])
    for (const v of stills) {
      expect(v.format).toBe('RGBA16F')
      expect(v.filter).toBe('linear')
      expect(samplingState(v.sampling!)).toMatchObject({
        marchLeft: v.sampling!.march,
        marchRight: v.sampling!.march,
        patternLeft: v.sampling!.pattern,
        patternRight: v.sampling!.pattern,
        filterLeft: 'linear',
        filterRight: 'linear',
        samplingDiagnostic: 'final',
      })
    }
  }
  expect(samplingViews('CL33', false, true).map((v) => v.format)).toEqual(['RGBA8', 'RGBA8'])
  expect(new Set(samplingViews('CL34', true, false).map((v) => v.sampling!.march))).toEqual(
    new Set(timedSamplers),
  )
})
it('includes both measured crossings and all five stress scenes without pre-roll before a scene opens', () => {
  expect(new Set(samplingScenes).size).toBe(samplingScenes.length)
  for (const id of ['CL31', 'CL32', 'CL33', 'CL34', 'CL35', ...timingScenes, ...repeatSampling])
    expect(samplingScenes).toContain(id)
  const clips = samplingMotion(12)
  expect(
    clips
      .filter((c) => 'crossing' in c && c.crossing)
      .map((c) => c.id)
      .sort(),
  ).toEqual(['CL06', 'CL22'])
  for (const clip of clips.filter((c) => ['CL33', 'CL34'].includes(c.id))) {
    const { positions, key } = sequence(clip, 8000, 128, 12, [])
    expect(positions[0]!.utcMs).toBe(0)
    expect(positions[key]!.utcMs).toBe(8000)
    expect(positions.at(-1)!.utcMs).toBeGreaterThan(8000)
  }
})
it('exposes a shared reference and lossless C.5.4.2 comparisons in the offline viewer', () => {
  const images = samplingViews('CL24', true, false).map((v, i) => ({
    label: v.label,
    file: i + '.png',
    difference: null,
  }))
  const html = gallery([{ id: 'CL24', name: 'Test', seed: 1, utcMs: 0, notes: '', images }], {
    edition: 'C.5.4.2',
    width: 1280,
    height: 800,
  })
  expect(html).toContain('common dense reference')
  expect(html).toContain('Fixed · Screen')
  expect(html).toContain('Combined · Screen')
  expect(html).toContain('C.5.4.2')
})
it('aligns additional placement trials independently with the same pan trajectory', async () => {
  try {
    vi.stubGlobal(
      'Image',
      class {
        naturalWidth = 1280
        naturalHeight = 800
        async decode() {}
      },
    )
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        getContext() {
          let current = ''
          return {
            drawImage(img: { src: string }) {
              current = img.src
            },
            getImageData() {
              return { data: new Uint8ClampedArray(1280 * 800 * 4).fill(Number(current)) }
            },
          }
        }
      },
    )
    const results = await panResidual({
      pairs: [
        ['0', '0', '0'],
        ['10', '20', '30'],
      ],
      altitude: 18,
      fov: 68,
      step: 0.5,
      crop: { x: 96, y: 554, width: 1088, height: 94 },
      lossless: true,
    })
    expect(results.standard.mean).toBeCloseTo(10)
    expect(results.reference.mean).toBeCloseTo(20)
    expect(results.additional?.[0]?.mean).toBeCloseTo(30)
  } finally {
    vi.unstubAllGlobals()
  }
})
