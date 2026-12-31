// Isolate the shipping catalog shaders from background grain, terrain,
// visual adaptation and meteors. Sweep 100 positions per physical pixel.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { runnerImport } from 'vite'

const {
  module: { stellarTint, phaseForHip },
} = await runnerImport('./src/renderer/stellar.ts')
const {
  module: { stellarLimit, luminance },
} = await runnerImport('./src/simulation/visibility/environment.ts')
const shader = (name) => readFileSync('src/renderer/shaders/' + name + '.glsl', 'utf8')
const browser = await chromium.launch({
  args: [
    '--enable-gpu',
    ...(process.platform === 'darwin'
      ? ['--use-gl=angle', '--use-angle=metal']
      : ['--enable-unsafe-swiftshader']),
  ],
})
try {
  const page = await browser.newPage()
  const inputs = {
    vert: shader('illumination') + shader('stars.vert'),
    frag: shader('gaussian') + shader('stars.frag'),
    threshold: stellarLimit(luminance(21.7)) + 0.2,
    phase: phaseForHip(36850),
    blue: stellarTint(0.034),
    gold: stellarTint(0.991),
  }
  const { hardware, measurements, checks } = await page.evaluate(probe, inputs)
  console.log(browser.version(), hardware)
  console.table(measurements)
  console.log(checks)
  for (const result of measurements) {
    const { dpr, v, floatPct, displayPct } = result
    if (v >= 4) assert.ok(floatPct < (dpr === 1 ? 5 : 2), 'Float profile must conserve light')
    if (v >= 4) assert.ok(displayPct < (dpr === 1 ? 12 : 6), 'Faint star flicker on 8-bit display')
    assert.equal(result.clips, 0, 'Neutral calibration star clipped')
    const prior = measurements[measurements.indexOf(result) - 1]
    if (prior?.dpr === dpr)
      assert.ok(prior.energy > result.energy, 'Stellar brightness hierarchy reversed')
  }
  assert.ok(checks.coolBlue > checks.coolRed && checks.warmRed > checks.warmBlue)
  assert.ok(checks.twinkle > 0 && checks.twinkle < 0.16)
  const { low, high, faint, off, half } = checks.shimmer
  assert.ok(low.variation > 0.08 && low.variation < 0.18)
  assert.ok(high.variation > 0.02 && high.variation < low.variation / 2)
  assert.ok(faint.variation < low.variation * 0.2)
  assert.ok(low.colorRange > 0.1 && low.colorRange < 0.65)
  assert.ok(high.colorRange < 1e-5 && faint.colorRange < 1e-5)
  assert.ok(low.meanError < 0.02 && low.wrapError < 1e-5)
  assert.ok(Math.abs(half.variation / low.variation - 0.5) < 1e-4)
  assert.equal(off.variation + off.colorRange, 0)
  assert.equal(checks.loopError, 0)
  assert.equal(checks.suppressed, 0)
  assert.equal(checks.hidden, 0)
  assert.ok(checks.outside > 0, 'Star must be visible beyond the physical limb')
  assert.equal(checks.covered, 0, 'Star must be masked inside the enlarged Moon')
  assert.equal(checks.below, 0)
  assert.ok(checks.detailed > checks.natural)
  const planets = await page.evaluate(probe, {
    ...inputs,
    vert: '#define PLANET_LAYER 1\n' + inputs.vert,
    planets: true,
  })
  console.log('Planet optics', planets)
  assert.ok(planets.venus > planets.jupiter && planets.jupiter > planets.mars && planets.mars > 0)
  assert.ok(planets.venusPeak < 1.05, 'Excessive planetary glare')
  assert.ok(planets.visibleZoom < planets.venusPeak)
  assert.ok(Math.abs(planets.energyRatio - 1) < 0.001)
  assert.ok(planets.twinkle > 0 && planets.twinkle < 0.25 * checks.twinkle)
  assert.ok(planets.low.variation < low.variation * 0.05 && planets.low.colorRange < 1e-5)
  assert.equal(planets.moon + planets.sun + planets.below + planets.suppressed, 0)
} finally {
  await browser.close()
}

function probe({ vert, frag, threshold, phase, blue, gold, planets }) {
  const canvas = document.createElement('canvas')
  const size = 96
  canvas.width = canvas.height = size
  const gl = canvas.getContext('webgl2', { antialias: false })
  if (!gl?.getExtension('EXT_color_buffer_float'))
    throw Error('WebGL2 with float buffers required for calibration')
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  gl.disable(gl.DITHER)
  const program = gl.createProgram()
  const prelude = '#version 300 es\nprecision highp float;\nprecision highp sampler2D;\n'
  for (const [stage, src] of [
    [
      gl.VERTEX_SHADER,
      '#define attribute in\n#define varying out\n#define texture2D texture\nuniform mat4 modelViewMatrix;uniform mat4 projectionMatrix;in vec3 position;\n' +
        vert,
    ],
    [
      gl.FRAGMENT_SHADER,
      '#define varying in\nout vec4 pixel;\n#define gl_FragColor pixel\n' + frag,
    ],
  ]) {
    const s = gl.createShader(stage)
    gl.shaderSource(s, prelude + src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
    gl.attachShader(program, s)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const u = (name) => gl.getUniformLocation(program, name)
  const a = (name) => gl.getAttribLocation(program, name)
  function texture(width, values) {
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, width, width, 0, gl.RGBA, gl.FLOAT, values)
    return gl.getParameter(gl.TEXTURE_BINDING_2D)
  }
  const floating = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, floating)
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    texture(size, null),
    0,
  )
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
    throw Error('Incomplete float framebuffer')
  for (const [i, [name, mag]] of [
    ['airLoss', 0.2],
    ['skyLight', 21.7],
    ['starLimit', threshold],
  ].entries()) {
    gl.activeTexture(gl.TEXTURE0 + i)
    texture(1, new Float32Array([mag, 0, 0, 0]))
    gl.uniform1i(u(name), i)
  }
  gl.uniform2f(u('drawingSize'), size, size)
  gl.uniform2f(u('diskScale'), 1, 1)
  gl.uniformMatrix3fv(u('celestialToWorld'), false, [1, 0, 0, 0, 1, 0, 0, 0, 1])
  gl.uniformMatrix4fv(
    u('projectionMatrix'),
    false,
    [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  )
  gl.vertexAttrib3f(a('position'), 0, 1, 0)
  gl.vertexAttrib3f(a('starTint'), 1, 1, 1)
  const float = new Float32Array(size * size * 4),
    byte = new Uint8Array(float.length)
  const camera = u('modelViewMatrix')
  function measure(i = 0, j = 0, pixels = float, elevation = 1) {
    gl.uniformMatrix4fv(camera, false, [
      1,
      0,
      0,
      0,
      0,
      1,
      0,
      0,
      0,
      0,
      1,
      0,
      (2 * i) / (10 * size),
      (2 * j) / (10 * size) - elevation,
      0,
      1,
    ])
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.POINTS, 0, 1)
    gl.readPixels(0, 0, size, size, gl.RGBA, pixels === float ? gl.FLOAT : gl.UNSIGNED_BYTE, pixels)
    let red = 0,
      green = 0,
      blue = 0,
      peak = 0
    for (let k = 0; k < pixels.length; k += 4) {
      red += pixels[k]
      green += pixels[k + 1]
      blue += pixels[k + 2]
      peak = Math.max(peak, pixels[k], pixels[k + 1], pixels[k + 2])
    }
    return { red, blue, peak, sum: 0.212639 * red + 0.715169 * green + 0.072192 * blue }
  }
  // Hold the star fixed on the pixel grid and isolate scintillation from
  // changing atmospheric loss. Compare integrated linear light to Off.
  function shimmer(degrees, magnitude, gain) {
    const elevation = Math.sin((degrees * Math.PI) / 180)
    gl.vertexAttrib3f(a('position'), 0, elevation, Math.sqrt(1 - elevation * elevation))
    gl.vertexAttrib2f(a('photometry'), magnitude, phase)
    const sample = (t) => {
      gl.uniform1f(u('phaseTime'), t)
      return measure(5, 5, float, elevation)
    }
    gl.uniform1f(u('scintillation'), 0)
    const reference = sample(0).sum
    gl.uniform1f(u('scintillation'), gain)
    let variation = 0,
      mean = 0,
      min = Infinity,
      max = -Infinity
    const count = 150
    for (let i = 0; i < count; i++) {
      const { sum, red, blue } = sample(i / (30 * 1024))
      const relative = sum / reference - 1
      variation += Math.abs(relative)
      mean += relative
      const color = (red - blue) / sum
      min = Math.min(color, min)
      max = Math.max(color, max)
    }
    const first = sample(0),
      last = sample(1)
    gl.vertexAttrib3f(a('position'), 0, 1, 0)
    return {
      variation: variation / count,
      meanError: Math.abs(mean / count),
      colorRange: max - min,
      wrapError: Math.max(Math.abs(first.red - last.red), Math.abs(first.blue - last.blue)),
    }
  }
  if (planets) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, floating)
    gl.uniform1f(u('pixelScale'), 1)
    gl.uniform1f(u('planetFocalPx'), 550)
    const body = (v, arcsec) => {
      gl.vertexAttrib1f(a('angularDiameter'), (arcsec * Math.PI) / 648000)
      gl.vertexAttrib2f(a('photometry'), v, phase)
      return measure(5, 5)
    }
    const mars = body(0.24, 9)
    const jupiter = body(-2.3, 41)
    const venus = body(-4.85, 45)
    gl.uniform1f(u('planetFocalPx'), 46000)
    const zoom = measure(5, 5)
    gl.uniform1f(u('scintillation'), 1)
    const sums = Array.from({ length: 31 }, (_, i) => {
      gl.uniform1f(u('phaseTime'), i / 30720)
      return measure(5, 5).sum
    })
    const twinkle = (Math.max(...sums) - Math.min(...sums)) / zoom.sum
    gl.uniform1f(u('planetFocalPx'), 550)
    const low = shimmer(10, -4.85, 1)
    gl.uniform1f(u('planetDeficit'), 13)
    const suppressed = measure().sum
    gl.uniform1f(u('planetDeficit'), 0)
    gl.uniform3f(u('sun'), 0, 1, 0)
    gl.uniform1f(u('sunRadius'), 0.005)
    const sun = measure().sum
    gl.uniform1f(u('sunRadius'), 0)
    gl.uniform3f(u('moon'), 0, 1, 0)
    gl.uniform1f(u('moonRadius'), 0.005)
    const moon = measure().sum
    gl.vertexAttrib3f(a('position'), 0, -1, 0)
    const below = measure(0, 0, float, -1).sum
    if (gl.getError() !== gl.NO_ERROR) throw Error('Planet probe GL error')
    return {
      mars: mars.sum,
      jupiter: jupiter.sum,
      venus: venus.sum,
      venusPeak: venus.peak,
      visibleZoom: zoom.peak,
      energyRatio: zoom.sum / venus.sum,
      twinkle,
      low,
      moon,
      sun,
      below,
      suppressed,
    }
  }
  const measurements = []
  for (const dpr of [1, 2]) {
    gl.uniform1f(u('pixelScale'), (dpr * 800) / 930)
    for (const v of [-1.44, 0, 1, 2, 3, 4, 5, 6, 6.5]) {
      gl.vertexAttrib2f(a('photometry'), v, phase)
      let clips = 0,
        energy = 0
      function sweep(target) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, target)
        const samples = []
        for (let i = 0; i < 10; i++)
          for (let j = 0; j < 10; j++) {
            const { sum, peak } = measure(i, j, target ? float : byte)
            if (!target && peak === 255) clips++
            samples.push(sum)
          }
        const mean = samples.reduce((a, b) => a + b) / samples.length
        if (target) energy = +mean.toFixed(5)
        return +(((Math.max(...samples) - Math.min(...samples)) * 100) / mean).toFixed(4)
      }
      measurements.push({
        dpr,
        v,
        floatPct: sweep(floating),
        displayPct: sweep(null),
        clips,
        energy,
      })
    }
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, floating)
  const natural = measure().sum
  gl.uniform1i(u('detailed'), 1)
  const detailed = measure().sum
  gl.uniform1i(u('detailed'), 0)
  gl.uniform1i(u('previewActive'), 1)
  gl.vertexAttrib1f(a('response'), 0)
  const suppressed = measure().sum
  gl.uniform1i(u('previewActive'), 0)
  gl.vertexAttrib2f(a('photometry'), 1.58, phase)
  gl.vertexAttrib3fv(a('starTint'), blue)
  const cool = measure()
  gl.vertexAttrib3fv(a('starTint'), gold)
  const warm = measure()
  gl.uniform1f(u('scintillation'), 1)
  const sums = Array.from({ length: 31 }, (_, i) => {
    gl.uniform1f(u('phaseTime'), i / 30720)
    return measure().sum
  })
  const twinkle = (Math.max(...sums) - Math.min(...sums)) / warm.sum
  gl.uniform1f(u('phaseTime'), 1)
  const loopError = Math.abs(measure().sum - sums[0])
  const modulation = {
    low: shimmer(10, 1.58, 1),
    high: shimmer(90, 1.58, 1),
    faint: shimmer(10, 5, 1),
    off: shimmer(10, 1.58, 0),
    half: shimmer(10, 1.58, 0.5),
  }
  gl.uniform3f(u('moon'), 0, 1, 0)
  gl.uniform1f(u('moonRadius'), 0.005)
  const hidden = measure().sum
  gl.uniform3f(u('moon'), Math.sin(0.013), Math.cos(0.013), 0)
  const outside = measure().sum
  gl.uniform2f(u('diskScale'), 1, 4)
  const covered = measure().sum
  gl.uniform2f(u('diskScale'), 1, 1)
  gl.vertexAttrib3f(a('position'), 0, -1, 0)
  const below = measure(0, 0, float, -1).sum
  if (gl.getError() !== gl.NO_ERROR) throw Error('Probe GL error')
  return {
    hardware: gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
    measurements,
    checks: {
      coolRed: cool.red,
      coolBlue: cool.blue,
      warmRed: warm.red,
      warmBlue: warm.blue,
      twinkle,
      shimmer: modulation,
      loopError,
      suppressed,
      hidden,
      outside,
      covered,
      below,
      detailed,
      natural,
    },
  }
}
