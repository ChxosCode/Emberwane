import { PerspectiveCamera } from 'three'
import { afterEach, expect, it, vi } from 'vitest'
import { cometCatalog } from '../../astronomy/comets'
import { dustFrameBytes, type DustJob, type DustReply } from '../../astronomy/comets/dustProtocol'
import { observeAt } from '../../astronomy/observation'
import { createCometLayer } from './index'

class WorkerStub {
  onmessage?: (event: MessageEvent<DustReply>) => void
  jobs: DustJob[] = []
  terminate = vi.fn()
  postMessage(job: DustJob) {
    this.jobs.push(job)
  }
  complete() {
    const { serial, request } = this.jobs.shift()!
    this.onmessage!({
      data: {
        serial,
        ms: 6,
        frame: {
          ...request,
          data: new Uint8Array(dustFrameBytes),
          coverageDeg: 72,
          clippedFraction: 0,
          particles: 1,
        },
      },
    } as MessageEvent<DustReply>)
  }
}

afterEach(() => vi.unstubAllGlobals())
function setup() {
  const workers: WorkerStub[] = []
  vi.stubGlobal(
    'Worker',
    class extends WorkerStub {
      constructor() {
        super()
        workers.push(this)
      }
    },
  )
  const invalidate = vi.fn()
  const layer = createCometLayer(invalidate)
  const camera = new PerspectiveCamera(72, 1.6)
  const site = { latitudeDeg: -24.63, longitudeDeg: -70.4, elevationM: 2635 }
  const at = (epochUtcMs: number, wet = false) => {
    const sky = observeAt({ epochUtcMs, site }, 0)
    return layer.update(camera, wet, true, sky, epochUtcMs, false, 460)
  }
  return { at, layer, invalidate, workers, camera }
}

it('allocates on entry only, shares valid pairs across weather, retires dates and rejects late replies', () => {
  const { at, layer, invalidate, workers } = setup()
  const a = cometCatalog.find((c) => c.id === 'mcnaught')!
  at(a.startUtcMs - 1)
  expect(workers).toHaveLength(0)
  at(a.startUtcMs)
  expect(layer.status()).toBe('preparing')
  expect(layer.maps()).toBeNull()
  const worker = workers[0]!
  worker.complete()
  expect(invalidate).not.toHaveBeenCalled()
  worker.complete()
  expect(invalidate).toHaveBeenCalledOnce()
  at(a.startUtcMs)
  const first = layer.maps()
  expect(first?.before.utcMs).toBe(a.startUtcMs)
  at(a.startUtcMs, true)
  expect(layer.maps()?.before).toBe(first?.before)
  expect(layer.uniforms.cometWet.value).toBe(true)
  at(a.untilUtcMs - 1)
  expect(layer.maps()).toBeNull()
  at(a.untilUtcMs)
  expect(layer.status()).toBe('off')
  expect(worker.terminate).toHaveBeenCalledOnce()
  worker.complete()
  expect(invalidate).toHaveBeenCalledOnce()
  expect(layer.uniforms.cometStrength.value).toBe(0)
  expect(layer.uniforms.earlierDust.value).toBeNull()
  layer.dispose()
})

it('keeps a setting tail selectable outside the frame, then releases both textures on return to the demo', () => {
  const { at, layer, workers, camera } = setup()
  const time = Date.parse('2007-01-18T00:40Z')
  camera.fov = 12
  camera.rotation.set(0.13, (-242 * Math.PI) / 180, 0, 'YXZ')
  at(time)
  workers[0]!.complete()
  workers[0]!.complete()
  at(time)
  expect(layer.status()).toBe('ready')
  expect(layer.uniforms.cometAxis.value.y).toBeLessThan(0)
  expect(layer.uniforms.cometStrength.value).toBe(1)
  const disposed = vi.fn()
  for (const t of [layer.uniforms.earlierDust, layer.uniforms.laterDust])
    t.value!.addEventListener('dispose', disposed)
  camera.rotation.set(0, (-62 * Math.PI) / 180, 0, 'YXZ')
  at(time)
  expect(layer.uniforms.cometStrength.value).toBe(0)
  expect(layer.maps()).not.toBeNull()
  layer.reset()
  expect(disposed).toHaveBeenCalledTimes(2)
  expect(layer.status()).toBe('off')
  expect(layer.maps()).toBeNull()
  layer.dispose()
  expect(disposed).toHaveBeenCalledTimes(2)
})
