import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createDiscovery } from './client'
import type { DiscoveryRequest, DiscoveryResult } from './types'

const request: DiscoveryRequest = {
  site: { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 },
  place: { name: 'Chicago', zone: 'America/Chicago' },
  utcMs: Date.parse('2026-05-19T02:00Z'),
  horizon: 'night',
}
const result: DiscoveryResult = {
  items: [],
  horizon: request.horizon,
  startUtcMs: request.utcMs,
  endUtcMs: request.utcMs + 3600000,
}
const cancelled = { name: 'AbortError' }

const workers: StubWorker[] = []
class StubWorker {
  constructor() {
    workers.push(this)
  }
  postMessage = vi.fn((data: DiscoveryRequest) => structuredClone(data))
  terminate = vi.fn()
  onmessage!: (event: { data: unknown }) => void
  onerror!: (event: Event) => void
  onmessageerror!: () => void
  succeed() {
    this.onmessage({ data: { result: structuredClone(result) } })
  }
}
const latest = () => workers.at(-1)!
beforeEach(() => vi.stubGlobal('Worker', StubWorker))
afterEach(() => {
  vi.unstubAllGlobals()
  workers.length = 0
})

it('starts lazily, cancels superseded work and ignores late replies even after a cache hit', async () => {
  const client = createDiscovery()
  expect(workers).toHaveLength(0)
  const first = client.search(request)
  const previous = latest()
  const other = { ...request, family: 'planets' } as const
  const second = client.search(other)
  await expect(first).rejects.toMatchObject(cancelled)
  expect(previous.terminate).toHaveBeenCalledOnce()
  previous.succeed()
  latest().succeed()
  await expect(second).resolves.toEqual(result)
  const retry = client.search(request)
  expect(workers).toHaveLength(3)
  const hit = client.search(other)
  await expect(retry).rejects.toMatchObject(cancelled)
  expect(latest().terminate).toHaveBeenCalledOnce()
  await expect(hit).resolves.toEqual(result)
  expect(workers).toHaveLength(3)
  client.dispose()
})

it('respects abort before and during work, and retires the client on disposal', async () => {
  const client = createDiscovery()
  await expect(client.search(request, AbortSignal.abort())).rejects.toMatchObject(cancelled)
  expect(workers).toHaveLength(0)
  const controller = new AbortController()
  const pending = client.search(request, controller.signal)
  controller.abort()
  await expect(pending).rejects.toMatchObject(cancelled)
  latest().succeed()
  expect(latest().terminate).toHaveBeenCalledOnce()
  const retry = client.search(request)
  client.dispose()
  await expect(retry).rejects.toMatchObject(cancelled)
  await expect(client.search(request)).rejects.toMatchObject(cancelled)
  expect(workers).toHaveLength(2)
  expect(latest().terminate).toHaveBeenCalledOnce()
})

it('keys on exact settings and terrain identity and keeps the live mask and cached results intact', async () => {
  const client = createDiscovery()
  const terrain = { width: 1, height: 1, alpha: Uint8Array.of(255) }
  const settings = { ...request, terrain, viewport: { width: 640, height: 360 } }
  const pending = client.search(settings)
  expect(latest().postMessage).toHaveBeenCalledWith(settings)
  expect(terrain.alpha.byteLength).toBe(1)
  latest().succeed()
  const first = await pending
  first.startUtcMs = 0
  expect(await client.search({ ...settings })).toEqual(result)
  expect(workers).toHaveLength(1)
  settings.viewport.width++
  const resized = client.search(settings)
  latest().succeed()
  await resized
  const changed = client.search({ ...settings, terrain: { ...terrain } })
  latest().succeed()
  await changed
  expect(workers).toHaveLength(3)
  client.dispose()
})

it('evicts old results after four searches', async () => {
  const client = createDiscovery()
  for (const limit of [1, 2, 3, 4, 5, 1]) {
    const pending = client.search({ ...request, limit })
    latest().succeed()
    await pending
  }
  expect(workers).toHaveLength(6)
  client.dispose()
})

it('recovers when starting or posting to a worker throws synchronously', async () => {
  const client = createDiscovery()
  vi.stubGlobal(
    'Worker',
    class {
      constructor() {
        throw new Error('Worker unavailable.')
      }
    },
  )
  await expect(client.search(request)).rejects.toThrow('Worker unavailable.')
  vi.stubGlobal(
    'Worker',
    class extends StubWorker {
      constructor() {
        super()
        this.postMessage.mockImplementationOnce(() => {
          throw new Error('Dispatch failed.')
        })
      }
    },
  )
  await expect(client.search(request)).rejects.toThrow('Dispatch failed.')
  expect(latest().terminate).toHaveBeenCalledOnce()
  vi.stubGlobal('Worker', StubWorker)
  const retry = client.search(request)
  latest().succeed()
  await expect(retry).resolves.toEqual(result)
  client.dispose()
})

it.each(['error', 'messageerror', 'exception', 'incomplete'])(
  'allows a clean retry after %s',
  async (kind) => {
    const client = createDiscovery()
    const pending = client.search(request)
    if (kind === 'error') latest().onerror(new Event('error'))
    if (kind === 'messageerror') latest().onmessageerror()
    if (kind === 'exception') latest().onmessage({ data: { error: 'Discovery failed.' } })
    if (kind === 'incomplete') latest().onmessage({ data: { result: { horizon: 'night' } } })
    await expect(pending).rejects.toThrow(/discovery/i)
    expect(latest().terminate).toHaveBeenCalledOnce()
    const retry = client.search(request)
    expect(workers).toHaveLength(2)
    latest().succeed()
    await expect(retry).resolves.toEqual(result)
    client.dispose()
  },
)
