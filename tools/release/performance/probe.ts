import type { Calculation, CalculationResult } from '../../../src/observer/flightCalculation.ts'
import type { Command, Reply } from '../../../src/observer/skyProtocol.ts'

// This function is serialized into an isolated Playwright page before navigation.
// It never schedules frames, forces garbage collection, reads pixels or waits on GL.
export function installProbe() {
  const api = WebGL2RenderingContext.prototype
  function fresh() {
    return {
      start: performance.now(),
      utc:
        document.querySelector<HTMLTimeElement>('time[aria-label="Simulation UTC"]')?.dateTime ??
        null,
      catalog: [] as number[],
      sweeps: [] as number[],
      calls: 0,
      cpuMs: [] as number[],
      inputMs: [] as number[],
      longTasks: [] as number[],
      waits: [] as number[],
      replies: [] as { kind: string; ms: number; knotBytes: number }[],
      contextLost: false,
      hidden: document.hidden,
    }
  }
  let data = fresh()
  let firstDraw = 0,
    lastInput = 0,
    skyReady = false
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) data.hidden = true
  })
  document.addEventListener(
    'webglcontextlost',
    () => {
      data.contextLost = true
    },
    true,
  )
  for (const kind of ['pointermove', 'wheel', 'keydown', 'change']) {
    window.addEventListener(
      kind,
      (evt) => {
        if (
          (kind === 'change' &&
            !(
              evt.target instanceof HTMLSelectElement &&
              evt.target.getAttribute('aria-label') === 'Playback speed'
            )) ||
          (evt instanceof PointerEvent && !evt.buttons) ||
          (evt instanceof KeyboardEvent && evt.repeat)
        )
          return
        // The earliest outstanding input includes any events coalesced before a draw.
        lastInput ||= performance.now()
      },
      { capture: true, passive: true },
    )
  }
  function countTasks(tasks: PerformanceEntry[]) {
    for (const task of tasks) if (task.startTime >= data.start) data.longTasks.push(task.duration)
  }
  const tasks = new PerformanceObserver((list) => countTasks(list.getEntries()))
  if (PerformanceObserver.supportedEntryTypes.includes('longtask'))
    tasks.observe({ type: 'longtask' })
  // Observe the two existing protocols. Only numbers survive the event,
  // never a payload. Match requests within each worker, excluding progress.
  const requests = new WeakMap<Worker, Map<number, { kind: string; start: number }>>()
  Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
    apply(send, worker: Worker, args: [Calculation | Command, ...unknown[]]) {
      const request = args[0]
      let pending = requests.get(worker)
      if (!pending) {
        const jobs = new Map<number, { kind: string; start: number }>()
        pending = jobs
        requests.set(worker, jobs)
        worker.addEventListener(
          'message',
          ({ data: reply }: MessageEvent<CalculationResult | Reply>) => {
            if ('progress' in reply) return
            const id = 'serial' in reply ? reply.serial : reply.id
            const job = jobs.get(id)
            if (!job) return
            jobs.delete(id)
            if ('error' in reply) return
            const knotBytes =
              'trace' in reply
                ? reply.trace.knots.byteLength
                : reply.kind === 'exposure'
                  ? reply.window.traces.reduce((sum, t) => sum + t.knots.byteLength, 0)
                  : 0
            data.replies.push({ kind: job.kind, ms: performance.now() - job.start, knotBytes })
          },
          { capture: true },
        )
      }
      if ('serial' in request)
        pending.set(request.serial, { kind: request.model, start: performance.now() })
      else if ('job' in request)
        pending.set(request.id, { kind: request.job.kind, start: performance.now() })
      else if ('cancel' in request) pending.delete(request.cancel)
      return Reflect.apply(send, worker, args)
    },
  })
  const arrays = api.drawArrays,
    elements = api.drawElements,
    instances = api.drawElementsInstanced
  api.drawArrays = function (mode, first, count) {
    data.calls++
    if (mode === this.POINTS && count === 8870) {
      if (!skyReady) watchCoverage(this.canvas)
      skyReady = true
      const now = performance.now()
      firstDraw ||= now
      data.catalog.push(now)
      if (lastInput) data.inputMs.push(now - lastInput)
      lastInput = 0
    }
    return arrays.call(this, mode, first, count)
  }
  api.drawElements = function (...args) {
    data.calls++
    return elements.apply(this, args)
  }
  api.drawElementsInstanced = function (mode, count, type, offset, n) {
    data.calls++
    // Only the unguided opening uses this signal as evidence of a meteor.
    if (mode === this.TRIANGLES && count === 6 && n > 0) data.sweeps.push(performance.now())
    return instances.call(this, mode, count, type, offset, n)
  }
  const raf = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = (fn) =>
    raf((time) => {
      const before = data.catalog.length
      const start = performance.now()
      fn(time)
      if (data.catalog.length > before) data.cpuMs.push(performance.now() - start)
    })
  // Track explicit 2D storage requests and deletes. Keep weak keys so that
  // the observer cannot turn a discarded texture into a live resource.
  const allocations = new WeakMap<WebGLTexture, number>()
  const units = new Map<number, WebGLTexture | null>()
  let unit: number = 0x84c0,
    bytes = 0,
    peak = 0,
    count = 0,
    unknown = 0
  const release = api.deleteTexture,
    storage = api.texStorage2D
  const bind = api.bindTexture,
    active = api.activeTexture
  api.activeTexture = function (value) {
    unit = value
    return active.call(this, value)
  }
  api.bindTexture = function (target, texture) {
    if (target === this.TEXTURE_2D) units.set(unit, texture)
    return bind.call(this, target, texture)
  }
  api.texStorage2D = function (target, levels, format, w, h) {
    storage.call(this, target, levels, format, w, h)
    if (target === this.TEXTURE_2D) track(this, levels, format, w, h)
  }
  // Three also allocates framebuffer targets with the null-data overload.
  api.texImage2D = new Proxy(api.texImage2D, {
    apply(fn, gl: WebGL2RenderingContext, args: unknown[]) {
      const result = Reflect.apply(fn, gl, args)
      if (
        args[0] === gl.TEXTURE_2D &&
        args[1] === 0 &&
        args.length === 9 &&
        args[8] === null &&
        typeof args[2] === 'number' &&
        typeof args[3] === 'number' &&
        typeof args[4] === 'number'
      )
        track(gl, 1, args[2], args[3], args[4])
      return result
    },
  })
  function track(gl: WebGL2RenderingContext, levels: number, format: number, w: number, h: number) {
    const texture = units.get(unit)
    const bpp = new Map<number, number>([
      [gl.RGBA, 4],
      [gl.RGBA8, 4],
      [gl.SRGB8_ALPHA8, 4],
      [gl.RGBA16F, 8],
      [gl.R8, 1],
      [gl.RG8, 2],
      [gl.R16F, 2],
      [gl.RG16F, 4],
      [gl.R32F, 4],
      [gl.RGBA32F, 16],
    ]).get(format)
    if (!texture || !bpp) {
      unknown++
      return
    }
    let size = 0
    for (let i = 0; i < levels; i++) size += Math.max(1, w >> i) * Math.max(1, h >> i) * bpp
    if (!allocations.has(texture)) count++
    bytes += size - (allocations.get(texture) ?? 0)
    allocations.set(texture, size)
    peak = Math.max(peak, bytes)
  }
  api.deleteTexture = function (texture) {
    if (texture && allocations.has(texture)) {
      count--
      bytes -= allocations.get(texture)!
      allocations.delete(texture)
      for (const [id, bound] of units) if (bound === texture) units.delete(id)
    }
    return release.call(this, texture)
  }
  // The sky canvas reports waiting for numerical coverage, which otherwise
  // disappears from rendering statistics when the clock stops scheduling.
  let busySince: number | null = null
  function watchCoverage(canvas: HTMLCanvasElement | OffscreenCanvas) {
    if (!(canvas instanceof HTMLCanvasElement)) throw Error('Missing observation canvas')
    const update = () => {
      if (canvas.getAttribute('aria-busy') === 'true') busySince ??= performance.now()
      else if (busySince !== null) {
        data.waits.push(performance.now() - busySince)
        busySince = null
      }
    }
    update()
    new MutationObserver(update).observe(canvas, {
      attributes: true,
      attributeFilter: ['aria-busy'],
    })
  }
  const bitmaps = new WeakSet<ImageBitmap>()
  let bitmapBytes = 0,
    peakBitmapBytes = 0
  window.createImageBitmap = new Proxy(window.createImageBitmap, {
    async apply(fn, self, args: Parameters<typeof createImageBitmap>) {
      const bitmap = await fn.apply(self, args)
      bitmaps.add(bitmap)
      bitmapBytes += 4 * bitmap.width * bitmap.height
      peakBitmapBytes = Math.max(peakBitmapBytes, bitmapBytes)
      return bitmap
    },
  })
  const close = ImageBitmap.prototype.close
  ImageBitmap.prototype.close = function () {
    if (bitmaps.delete(this)) bitmapBytes -= 4 * this.width * this.height
    close.call(this)
  }
  function sample() {
    const end = performance.now()
    countTasks(tasks.takeRecords())
    if (busySince !== null) {
      data.waits.push(end - busySince)
      busySince = end
    }
    const previous = data
    data = fresh()
    const result = {
      ...previous,
      end,
      endUtc: data.utc,
      firstDraw,
      textureBytes: bytes,
      peakTextureBytes: peak,
      bitmapBytes,
      peakBitmapBytes,
      textures: count,
      unknown,
    }
    peak = bytes
    peakBitmapBytes = bitmapBytes
    lastInput = 0
    return result
  }
  function device() {
    const sky =
      skyReady &&
      document
        .querySelector<HTMLCanvasElement>('canvas[aria-label="Night sky"]')
        ?.getContext('webgl2')
    if (!sky) throw Error('Missing sky draw')
    const debug = sky.getExtension('WEBGL_debug_renderer_info')
    return {
      renderer: String(sky.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? sky.RENDERER)),
      width: sky.drawingBufferWidth,
      height: sky.drawingBufferHeight,
      dpr: devicePixelRatio,
      gpuTimer: !!sky.getExtension('EXT_disjoint_timer_query_webgl2'),
      longTasks: PerformanceObserver.supportedEntryTypes.includes('longtask'),
    }
  }
  const probe = { sample, device }
  window.emberProbe = probe
  return probe
}
declare global {
  interface Window {
    emberProbe: ReturnType<typeof installProbe>
  }
}
export type Sample = ReturnType<Window['emberProbe']['sample']>
export type Device = ReturnType<Window['emberProbe']['device']>
