import { afterEach, expect, it, vi } from 'vitest'
import { createCloudQuality } from './cloudQuality'

afterEach(() => vi.unstubAllGlobals())
const immediate = (apply: () => void) => apply()

it('restores a known local quality and ignores invalid or study-only values', () => {
  const localStorage = { getItem: vi.fn(() => 'high'), setItem: vi.fn() }
  vi.stubGlobal('window', { localStorage })
  const quality = createCloudQuality(immediate)
  expect(quality.value).toBe('high')
  quality.choose('linear')
  expect(localStorage.setItem).toHaveBeenCalledWith('emberwane.cloudQuality', 'linear')
  expect(quality.value).toBe('linear')
  for (const invalid of ['smooth', 'toString', '640', '']) {
    quality.choose(invalid)
    expect(quality.value).toBe('linear')
    localStorage.getItem.mockReturnValue(invalid)
    expect(createCloudQuality(immediate).value).toBe('balanced')
  }
})

it('applies a preference in the tab even when the browser denies storage', () => {
  vi.stubGlobal('window', {
    get localStorage() {
      throw Error('Storage disabled')
    },
  })
  const quality = createCloudQuality(immediate)
  expect(quality.value).toBe('balanced')
  quality.choose('detail')
  expect(quality.localOnly).toBe(true)
  expect(quality.value).toBe('detail')
})

it('saves only a successful verified choice, supports retry and records a deferred fallback', () => {
  const localStorage = { getItem: vi.fn(() => null), setItem: vi.fn() }
  vi.stubGlobal('window', { localStorage })
  let fail = true
  const quality = createCloudQuality((apply, undo) => {
    apply()
    if (fail) {
      undo()
      throw Error('Interrupted')
    }
  })
  quality.choose('high')
  expect(quality.value).toBe('balanced')
  expect(quality.unavailable).toBe('high')
  expect(localStorage.setItem).not.toHaveBeenCalled()
  fail = false
  quality.choose(quality.unavailable!)
  expect(quality.value).toBe('high')
  expect(quality.unavailable).toBeNull()
  quality.recovered('high', 'balanced')
  expect(quality.value).toBe('balanced')
  expect(quality.unavailable).toBe('high')
  expect(localStorage.setItem).toHaveBeenLastCalledWith('emberwane.cloudQuality', 'balanced')
})
