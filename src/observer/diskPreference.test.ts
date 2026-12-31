import { afterEach, expect, it, vi } from 'vitest'
import { createDiskPreference } from './diskPreference'

afterEach(() => vi.unstubAllGlobals())

it('opens at enhanced scale and ignores unknown and study-only settings', () => {
  const paint = vi.fn()
  const storage = { getItem: vi.fn<() => string | null>(), setItem: vi.fn() }
  vi.stubGlobal('window', { localStorage: storage })
  for (const invalid of [null, 'adaptive', 'strong', 'toString', '']) {
    storage.getItem.mockReturnValue(invalid)
    const scale = createDiskPreference(paint)
    expect(scale.value).toBe('enhanced')
    scale.choose(invalid ?? 'enhanced')
    expect(scale.value).toBe('enhanced')
  }
  expect(storage.setItem).not.toHaveBeenCalled()
  expect(paint).not.toHaveBeenCalled()
})

it.each(['astronomical', 'enhanced'])('honors an explicit %s preference on startup', (value) => {
  const storage = { getItem: () => value, setItem: vi.fn() }
  vi.stubGlobal('window', { localStorage: storage })
  const scale = createDiskPreference(vi.fn())
  expect(scale.value).toBe(value)
  expect(storage.setItem).not.toHaveBeenCalled()
})

it('redraws once per change and remembers the chosen scale independently of the sky', () => {
  const storage = { getItem: vi.fn(() => 'enhanced'), setItem: vi.fn() }
  vi.stubGlobal('window', { localStorage: storage })
  const paint = vi.fn()
  const scale = createDiskPreference(paint)
  expect(storage.getItem).toHaveBeenCalledWith('emberwane.diskScale')
  expect(scale.value).toBe('enhanced')
  scale.choose('astronomical')
  scale.choose('astronomical')
  expect(scale.value).toBe('astronomical')
  expect(storage.setItem).toHaveBeenCalledExactlyOnceWith('emberwane.diskScale', 'astronomical')
  scale.choose('enhanced')
  expect(paint).toHaveBeenCalledTimes(2)
  expect(storage.setItem).toHaveBeenLastCalledWith('emberwane.diskScale', 'enhanced')
  expect(scale.localOnly).toBe(false)
})

it('keeps the choice usable in one tab when storage fails, and clears the hint on recovery', () => {
  vi.stubGlobal('window', {
    get localStorage() {
      throw Error('Storage disabled')
    },
  })
  const paint = vi.fn()
  const scale = createDiskPreference(paint)
  expect(scale.value).toBe('enhanced')
  scale.choose('astronomical')
  expect(scale.value).toBe('astronomical')
  expect(scale.localOnly).toBe(true)
  vi.stubGlobal('window', { localStorage: { setItem: vi.fn() } })
  scale.choose('enhanced')
  expect(scale.localOnly).toBe(false)
  expect(paint).toHaveBeenCalledTimes(2)
})
