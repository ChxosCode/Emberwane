import { afterEach, expect, it, vi } from 'vitest'
import { maskFixture } from '../landscapes/maskFixture'
import { landscapes } from '../landscapes/registry'
import { createTerrainLoader } from './horizon'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('reacquires the wrong dimensions and blank strips but retries a failed read with its decoded image', async () => {
  const id = 'open-prairie'
  const mask = maskFixture(id)
  const request = vi.fn(async (_url: string, _init: RequestInit) => new Response(new Blob()))
  const revoke = vi.spyOn(URL, 'revokeObjectURL')
  vi.stubGlobal('fetch', request)
  vi.stubGlobal(
    'Image',
    class {
      naturalWidth = request.mock.calls.length === 1 ? mask.width - 1 : mask.width
      naturalHeight = mask.height
      async decode() {}
    },
  )
  let left = 0
  let temporary = true
  const context = {
    clearRect() {},
    drawImage(_: unknown, x: number) {
      left = x
    },
    getImageData(_x: number, _y: number, width: number, height: number) {
      if (request.mock.calls.length === 3 && temporary) {
        temporary = false
        throw new DOMException('Read interrupted')
      }
      const data = new Uint8ClampedArray(width * height * 4)
      if (request.mock.calls.length === 2 && left === 2048) return { data }
      for (let i = 0; i < width * height; i++) {
        const index = Math.floor(i / width) * mask.width + left + (i % width)
        if (mask.alpha[index >>> 3]! & (1 << (index & 7))) data[4 * i + 3] = 255
      }
      return { data }
    },
  }
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })
  const loader = createTerrainLoader()
  const signal = new AbortController().signal
  for (const reason of [
    'Invalid landscape mask dimensions',
    'Unexpected binary obstruction data',
    'Read interrupted',
  ]) {
    await expect(loader.load(id, signal)).rejects.toMatchObject({
      issue: 'horizon',
      cause: { message: reason },
    })
  }
  const recovered = await loader.load(id, signal)
  expect(recovered.stats).toEqual(mask.stats)
  expect(request).toHaveBeenCalledTimes(3)
  expect(revoke).toHaveBeenCalledTimes(3)
  expect(request.mock.calls.map(([, options]) => options.cache)).toEqual([
    'default',
    'reload',
    'reload',
  ])
  expect(request.mock.calls[0]![1].integrity).toBe(
    'sha256-' + Buffer.from(landscapes[id].mask.sha256, 'hex').toString('base64'),
  )
})
