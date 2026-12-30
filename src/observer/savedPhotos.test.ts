import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { LocalScenario, Result } from '../persistence'
import { savedPhotos } from './savedPhotos'
import { winterSky } from './winterSky'

const { render, dispose } = vi.hoisted(() => ({ render: vi.fn(), dispose: vi.fn() }))
vi.mock('./renderSavedPhoto', () => ({ createPhotoRenderer: () => ({ render, dispose }) }))

const image = 'data:image/jpeg;base64,/9j/4AAQ'
const original: LocalScenario = {
  name: 'Private label',
  id: 'original',
  revision: 'first',
  createdAt: 1,
  modifiedAt: 1,
  scenario: winterSky(),
}
const revised = { ...original, revision: 'second' }
const start = original.scenario.sky.epochUtcMs
const peak = start + 3427.625
const load = vi.fn<(id: string) => Promise<Result<LocalScenario>>>()
const storage = new Map<string, string>()
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('localStorage', {
    get length() {
      return storage.size
    },
    getItem: (key: string) => storage.get(key) ?? null,
    key: (index: number) => Array.from(storage.keys())[index],
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  })
  load.mockResolvedValue({ ok: true, value: original })
  render.mockResolvedValue(image)
})
afterEach(() => {
  storage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

async function settle() {
  await vi.advanceTimersByTimeAsync(40)
  await vi.dynamicImportSettled()
  await vi.advanceTimersByTimeAsync(0)
}

it('shares one visible opening across tiles and restores just its JPEG after a reload', async () => {
  const photos = savedPhotos(load)
  const cancel = photos.preview(original)
  photos.preview(original)
  cancel()
  cancel()
  expect(load).not.toHaveBeenCalled()
  await settle()
  expect(render).toHaveBeenCalledExactlyOnceWith(original.scenario, expect.any(AbortSignal))
  expect(photos.src(original)).toBe(image)
  expect(photos.src(revised)).toBeUndefined()
  expect([...storage.values()]).toEqual(['first\n' + image])
  expect(dispose).toHaveBeenCalledOnce()
  photos.dispose()
  const visit = savedPhotos(load)
  load.mockClear()
  visit.preview(original)
  expect(visit.src(original)).toBe(image)
  expect(load).not.toHaveBeenCalled()
})

it('keeps the committed photo after dismissal, through rename and independent duplicate', async () => {
  const photos = savedPhotos(load)
  photos.save(original)
  photos.preview(original)()
  await settle()
  photos.save(revised, original)
  const copy = { ...revised, id: 'copy', revision: 'third' }
  photos.save(copy, revised)
  expect(photos.src(original)).toBeUndefined()
  expect(photos.src(revised)).toBe(image)
  photos.remove(original.id)
  expect(photos.src(revised)).toBeUndefined()
  expect(photos.src(copy)).toBe(image)
  expect([...storage.values()]).toEqual(['third\n' + image])
  expect(render).toHaveBeenCalledOnce()
})

it('renders a framed meteor at its fractional peak without changing the saved opening', async () => {
  const photos = savedPhotos(load)
  const before = JSON.stringify(original)
  photos.save(original, undefined, peak)
  expect(photos.peak(original)).toBe(peak)
  await settle()
  const rendered = render.mock.calls[0]![0]
  expect(rendered).toEqual({
    ...original.scenario,
    opening: { ...original.scenario.opening, time: { kind: 'absolute', utcMs: peak } },
  })
  expect(JSON.stringify(original)).toBe(before)
  expect(photos.peak(revised)).toBeUndefined()
  photos.dispose()
  const visit = savedPhotos(load)
  const { id, revision } = original
  expect(visit.peak({ id, revision })).toBe(peak)
  expect(visit.peak({ id, revision, openingUtcMs: start + 1 })).toBeUndefined()
  visit.preview(original)
  expect(visit.src(original)).toBe(image)
  expect(render).toHaveBeenCalledOnce()
})

it('carries a local poster through rename and duplicate but clears it on update and delete', async () => {
  const photos = savedPhotos(load)
  photos.save(original, undefined, peak)
  await settle()
  photos.dispose()
  const visit = savedPhotos(load)
  visit.save(revised, original)
  const copy = { ...revised, id: 'independent', revision: 'third' }
  visit.save(copy, revised)
  expect(visit.peak(original)).toBeUndefined()
  expect(visit.peak(revised)).toBe(peak)
  expect(visit.peak(copy)).toBe(peak)
  expect(render).toHaveBeenCalledOnce()
  const update = { ...revised, revision: 'fourth' }
  load.mockResolvedValue({ ok: true, value: update })
  visit.save(update)
  await settle()
  expect(render.mock.lastCall![0]).toBe(update.scenario)
  expect(visit.peak(update)).toBeUndefined()
  expect(visit.peak(revised)).toBeUndefined()
  expect(visit.peak(copy)).toBe(peak)
  visit.remove(copy.id)
  expect(visit.peak(copy)).toBeUndefined()
  expect([...storage.values()]).toEqual(['fourth\n' + image])
})

it.each([NaN, Infinity, start + 2999, start + 30001])(
  'falls back to the actual opening for an invalid poster time %s',
  async (time) => {
    const photos = savedPhotos(load)
    photos.save(original, undefined, time)
    await settle()
    expect(render.mock.lastCall![0]).toBe(original.scenario)
    expect(photos.peak(original)).toBeUndefined()
    expect([...storage.values()]).toEqual(['first\n' + image])
  },
)

it('rejects a cached peak that conflicts with the listed opening and regenerates the image', async () => {
  const photos = savedPhotos(load)
  storage.set('emberwane.photo.v1.original', ['first', start - 1, peak, image].join('\n'))
  const item = { id: original.id, revision: original.revision, openingUtcMs: start }
  expect(photos.peak(item)).toBeUndefined()
  photos.preview(item)
  await settle()
  expect(render.mock.lastCall![0]).toBe(original.scenario)
  expect(photos.peak(item)).toBeUndefined()
})

it('does not publish after cross-tab change, an offscreen cancellation or a deletion', async () => {
  const photos = savedPhotos(load)
  photos.preview(original)()
  await settle()
  expect(render).not.toHaveBeenCalled()
  load
    .mockResolvedValueOnce({ ok: true, value: original })
    .mockResolvedValue({ ok: true, value: revised })
  photos.preview(original)
  await settle()
  expect(render).toHaveBeenCalledOnce()
  expect(photos.src(original)).toBeUndefined()
  render.mockImplementationOnce(async (_, signal: AbortSignal) => {
    photos.remove(original.id)
    expect(signal.aborted).toBe(true)
    return image
  })
  photos.save(revised)
  await settle()
  expect(render).toHaveBeenCalledTimes(2)
  expect(photos.src(revised)).toBeUndefined()
  expect(storage.size).toBe(0)
})

it('can request a newer revision while an older commit is still rendering', async () => {
  const photos = savedPhotos(load)
  load.mockResolvedValue({ ok: true, value: revised })
  let finish!: (url: string) => void
  render.mockReturnValueOnce(new Promise<string>((done) => (finish = done)))
  photos.save(original)
  await settle()
  photos.preview(revised)
  finish(image + 'AA')
  await settle()
  expect(photos.src(original)).toBeUndefined()
  expect(photos.src(revised)).toBe(image)
  expect([...storage.values()]).toEqual(['second\n' + image])
  expect(dispose).toHaveBeenCalledOnce()
})

it('bounds the photo cache without evicting visible tiles or other site data', async () => {
  storage.set('emberwane.lastSite', 'prior')
  const photos = savedPhotos(load)
  const hide = photos.preview(original)
  await settle()
  for (let i = 0; i < 30; i++) photos.save({ ...original, id: String(i) }, original)
  expect(photos.src(original)).toBe(image)
  expect(photos.src({ ...original, id: '0' })).toBeUndefined()
  expect(storage.size).toBe(25)
  expect(storage.get('emberwane.lastSite')).toBe('prior')
  hide()
})

it('supersedes a slow save and aborts outstanding captures on unmount', async () => {
  const photos = savedPhotos(load)
  load.mockResolvedValue({ ok: true, value: revised })
  let finish!: (url: string) => void
  render.mockReturnValueOnce(new Promise<string>((done) => (finish = done)))
  photos.save(original)
  await settle()
  photos.save(revised)
  expect(render.mock.calls[0]![1].aborted).toBe(true)
  finish(image + 'AA')
  await settle()
  expect(photos.src(original)).toBeUndefined()
  expect(photos.src(revised)).toBe(image)
  photos.save(original)
  photos.dispose()
  await settle()
  expect(render).toHaveBeenCalledTimes(2)
  expect(photos.src(revised)).toBeUndefined()
})

it('treats untrusted cache values, readback failure and unavailable storage as optional', async () => {
  const photos = savedPhotos(load)
  storage.set('emberwane.photo.v1.original', 'first\nhttps://example.invalid/tracking')
  render.mockRejectedValueOnce(new Error('readback blocked'))
  photos.preview(original)
  await settle()
  expect(photos.src(original)).toBeUndefined()
  expect(dispose).toHaveBeenCalledOnce()
  vi.stubGlobal('localStorage', undefined)
  photos.preview(original)
  await settle()
  expect(photos.src(original)).toBe(image)
})
