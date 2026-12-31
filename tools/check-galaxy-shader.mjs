// Exercise the shipping sky shader at known Galactic directions. The small
// fixture fixes all local lighting terms so that only the sampled map changes.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { chromium } from '@playwright/test'
import { runnerImport } from 'vite'

// Carry the actual sky model through morning twilight at Chicago. Keep the
// zenith ray clear of terrain and the Sun itself.
const {
  module: { observeAt },
} = await runnerImport('./src/astronomy/observation.ts')
const {
  module: { environment, defaultConditions },
} = await runnerImport('./src/simulation/visibility/environment.ts')
// The shipping sky now includes a comet pass with display-disk masks.
// Its strength defaults to zero for this fixture.
const {
  module: { createCometLayer },
} = await runnerImport('./src/renderer/comets/index.ts')
const comets = createCometLayer(() => {})
const site = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const dawn = Array.from({ length: 281 }, (_, i) => {
  const sky = observeAt({ site, epochUtcMs: Date.UTC(2026, 11, 14, 11, 20) }, i * 30)
  const { skyMag, moonFraction, sunFraction, artificialFraction } = environment(sky).zenith
  return [sky.sun.altitudeDeg, [skyMag, moonFraction, sunFraction, artificialFraction]]
})
// Replay the last twenty minutes before totality and the exit. Keep a
// fixed lunar disk in the test frame with the shadow moving along X.
const eclipseSamples = [-20, -10, -6, -3, 0, 33, 66, 69, 75, 85].map((minutes) => {
  const sky = observeAt({ site, epochUtcMs: Date.UTC(2025, 2, 14, 6, 26, 4) }, minutes * 60)
  const env = environment(sky, { ...defaultConditions, lunarEclipses: 1 })
  const { skyMag, moonFraction, sunFraction, artificialFraction } = env.sample(env.moon)
  const { umbraKm, penumbraKm, separationKm, light } = env.eclipse
  return {
    sky: [skyMag, moonFraction, sunFraction, artificialFraction],
    umbraKm,
    penumbraKm,
    separationKm,
    light,
  }
})

const map = readFileSync('src/assets/milky-way.bin')
const raw = inflateSync(map)
const shader = (name) => readFileSync('src/renderer/shaders/' + name + '.glsl', 'utf8')
const directions = [
  [4, -4],
  [74, 5],
  [80, 1],
  [135, 0],
  [280, -33],
  [303, -44],
  [0, 90],
  [0, -90],
  [179.999, 0],
  [-179.999, 0],
]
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
  const { readings, results, atmosphere } = await page.evaluate(run, {
    dawn,
    eclipseSamples,
    fragment: [
      shader('illumination'),
      shader('atmosphere'),
      shader('lunar'),
      comets.shader,
      shader('sky.frag'),
    ].join('\n'),
    bytes: map.toString('base64'),
    directions,
  })
  // Independent CPU bilinear interpolation of the encoded light plane.
  function expected([l, b]) {
    const x = (0.5 - l / 360) * 4096 - 0.5,
      y = (0.5 + b / 180) * 2048 - 0.5
    const u = Math.floor(x),
      v = Math.floor(y)
    const at = (i, j) => raw[((i + 4096) % 4096) + 4096 * Math.min(2047, Math.max(0, j))]
    const row = (j) => at(u, j) * (1 - x + u) + at(u + 1, j) * (x - u)
    return (row(v) * (1 - y + v) + row(v + 1) * (y - v)) * 0.245
  }
  console.table(
    directions.map(([l, b], i) => ({
      l,
      b,
      received: readings[i],
      expected: +expected([l, b]).toFixed(1),
    })),
  )
  console.log(results)
  for (const [i, dir] of directions.entries()) {
    const target = expected(dir)
    // Allow the silver tint, interpolation and rounding to the 8-bit target.
    assert(Math.abs(target - readings[i]) < 2 + target * 0.13, 'Registration error at ' + dir)
  }
  assert(Math.abs(readings[8] - readings[9]) <= 1, 'Anticenter seam')
  assert(
    results.detailed > readings[0] && readings[0] > results.hazy && results.hazy > results.suburban,
  )
  assert(results.suburban > results.urban && results.urban < 1)
  assert.equal(results.moon, 0)
  assert(Math.abs(results.midpoint - (results.illustration + readings[0]) / 2) < 1.5)
  assert.equal(results.day, 0)
  console.dir(atmosphere, { depth: 4 })
  assert(atmosphere.largestStep <= 6, 'Abrupt transition in 30-second dawn sequence')
  assert(atmosphere.last > atmosphere.first + 60, 'Missing twilight')
  assert(
    atmosphere.sunwardRed > atmosphere.oppositeRed + 30,
    'Twilight needs a directional warm arch',
  )
  assert(atmosphere.urban > atmosphere.rural && atmosphere.rural > atmosphere.pristine)
  for (const [i, fraction] of [0.2, 0.5, 0.98].entries()) {
    assert(Math.abs(fraction - atmosphere.lit[i]) < 0.03, 'Illuminated fraction on resolved Moon')
    assert(
      Math.abs(fraction - atmosphere.enlarged[i]) < 0.03,
      'Illuminated fraction on enlarged Moon',
    )
  }
  for (const series of atmosphere.eclipse) {
    const [early, , late, sliver, contact, peak, exit, returning, , partial] = series
    assert(late.mean < early.mean, 'Exposure surge during partiality')
    assert(exit.mean < partial.mean && peak.mean < contact.mean, 'Shadow loses its gradient')
    assert(sliver.neutral > 0 && returning.neutral > 0, 'Missing directly illuminated limb')
    assert(contact.neutral === 0 && exit.neutral === 0 && peak.neutral === 0, 'False contact')
  }
  for (const [i, point] of atmosphere.eclipse[0].entries()) {
    assert(Math.abs(point.mean - atmosphere.eclipse[1][i].mean) < 1, 'Zoom changed eclipse tone')
  }
} finally {
  comets.dispose()
  await browser.close()
}

async function run({ fragment, bytes, directions, dawn, eclipseSamples }) {
  const raw = Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))
  const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate'))
  const data = new Uint8Array(await new Response(stream).arrayBuffer())
  const gl = document.createElement('canvas').getContext('webgl2', { antialias: false })
  gl.viewport(0, 0, 1, 1)
  gl.disable(gl.DITHER)
  const program = gl.createProgram()
  for (const [stage, src] of [
    [
      gl.VERTEX_SHADER,
      `out vec3 ray;
      uniform vec3 centerRay;
      uniform float radius;
      void main(){
        vec2 d=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
        ray=centerRay+radius*vec3(d.x,0.,d.y);
        gl_Position=vec4(d,0.,1.);
      }`,
    ],
    [
      gl.FRAGMENT_SHADER,
      '#define varying in\n#define texture2D texture\nout vec4 outputColor;\n#define gl_FragColor outputColor\n' +
        fragment,
    ],
  ]) {
    const s = gl.createShader(stage)
    gl.shaderSource(
      s,
      '#version 300 es\nprecision highp float;\nprecision highp sampler2D;\n' + src,
    )
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
    gl.attachShader(program, s)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const u = (name) => gl.getUniformLocation(program, name)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  function upload(index, name, internal, format, type, w = 1, h = 1) {
    gl.uniform1i(u(name), index)
    gl.activeTexture(gl.TEXTURE0 + index)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, w > 1 ? gl.LINEAR : gl.NEAREST)
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      w > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST,
    )
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return (payload) => {
      gl.activeTexture(gl.TEXTURE0 + index)
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, payload)
      if (w > 1) gl.generateMipmap(gl.TEXTURE_2D)
    }
  }
  const n = 4096 * 2048
  upload(0, 'surveyLight', gl.R8, gl.RED, gl.UNSIGNED_BYTE, 4096, 2048)(data.subarray(0, n))
  upload(1, 'surveyColor', gl.RG8, gl.RG, gl.UNSIGNED_BYTE, 1024, 512)(data.subarray(n))
  upload(2, 'noiseMap', gl.R8, gl.RED, gl.UNSIGNED_BYTE)(Uint8Array.of(128))
  const setLoss = upload(3, 'airLoss', gl.R32F, gl.RED, gl.FLOAT)
  const setSky = upload(4, 'skyLight', gl.RGBA32F, gl.RGBA, gl.FLOAT)
  gl.uniform3f(u('centerRay'), 0, 1, 0)
  gl.uniform1f(u('radius'), 0.00001)
  gl.uniform1i(u('mapMode'), 1)
  gl.uniform1f(u('surveyBlend'), 1)
  gl.uniform2f(u('diskScale'), 1, 1)
  gl.uniform3f(u('sun'), 0, -1, 0)
  gl.uniform3f(u('moon'), 0, 1, 0)
  gl.uniform3f(u('lunarSun'), 0, -1, 0)
  function pixel(enabled) {
    gl.uniform1i(u('milkyWay'), Number(enabled))
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    const rgba = new Uint8Array(4)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgba)
    return rgba
  }
  function sample(enabled) {
    const rgba = pixel(enabled)
    return 0.212639 * rgba[0] + 0.715169 * rgba[1] + 0.072192 * rgba[2]
  }
  function contribution([l, b], sky = 21.7, loss = 0, detailed = false, moon = false) {
    const a = (l * Math.PI) / 180,
      d = (b * Math.PI) / 180
    // Place this ray at zenith for each reading.
    gl.uniformMatrix3fv(u('worldToGalactic'), false, [
      0,
      0,
      0,
      Math.cos(a) * Math.cos(d),
      Math.sin(a) * Math.cos(d),
      Math.sin(d),
      0,
      0,
      0,
    ])
    gl.uniform1i(u('detailed'), Number(detailed))
    gl.uniform1f(u('moonRadius'), moon ? 0.005 : 0)
    setSky(Float32Array.of(sky, 0, 0, 0))
    setLoss(Float32Array.of(loss))
    return +(sample(true) - sample(false)).toFixed(2)
  }
  const core = directions[0]
  const readings = directions.map((dir) => contribution(dir))
  gl.uniform1f(u('surveyBlend'), 0)
  const illustration = contribution(core)
  gl.uniform1f(u('surveyBlend'), 0.5)
  const midpoint = contribution(core)
  gl.uniform1f(u('surveyBlend'), 1)
  const results = {
    illustration,
    midpoint,
    detailed: contribution(core, 21.7, 0, true),
    hazy: contribution(core, 21.7, 1.2),
    suburban: contribution(core, 19),
    urban: contribution(core, 17),
    day: contribution(core, 5),
    moon: contribution(core, 21.7, 0, false, true),
  }
  const rad = Math.PI / 180
  gl.uniform1f(u('moonRadius'), 0)
  setLoss(Float32Array.of(0.2))
  const brightness = dawn.map(([elevation, sky]) => {
    gl.uniform3f(u('sun'), 0, Math.sin(elevation * rad), -Math.cos(elevation * rad))
    setSky(Float32Array.from(sky))
    return sample(false)
  })
  const step = Math.max(...brightness.slice(1).map((value, i) => Math.abs(value - brightness[i])))
  setSky(Float32Array.of(11, 0, 1, 0))
  gl.uniform3f(u('sun'), 0, Math.sin(-5 * rad), -Math.cos(-5 * rad))
  function red(z) {
    gl.uniform3f(u('centerRay'), 0, Math.sin(8 * rad), z * Math.cos(8 * rad))
    return pixel(false)[0]
  }
  const atmosphere = {
    largestStep: +step.toFixed(2),
    first: +brightness[0].toFixed(2),
    last: +brightness.at(-1).toFixed(2),
    sunwardRed: red(-1),
    oppositeRed: red(1),
  }
  gl.uniform3f(u('centerRay'), 0, 1, 0)
  gl.uniform3f(u('sun'), 0, -1, 0)
  function night(mag) {
    setSky(Float32Array.of(mag, 0, 0, 1 - 10 ** (0.4 * (mag - 22))))
    return +sample(false).toFixed(2)
  }
  Object.assign(atmosphere, { pristine: night(22), rural: night(21), urban: night(17) })
  // Measure the analytic disk without a surface texture at a 2° field.
  // Isolate direct illumination. The direction of lunarSun controls phase.
  // The separate moonPhase uniform drives only glare and earthshine, which
  // would bias the visible area if counted as directly illuminated ground.
  const side = 384
  gl.canvas.width = gl.canvas.height = side
  gl.viewport(0, 0, side, side)
  setSky(Float32Array.of(21.7, 0, 0, 0))
  const background = pixel(false)[0]
  gl.uniform1f(u('moonPhase'), 0)
  gl.uniform1f(u('moonRadius'), 0.25 * rad)
  const lunarPixels = new Uint8Array(side * side * 4)
  function litArea(scale) {
    // Keep the projected limb at the same pixel radius while independently
    // varying its angular scale. An unmapped physical ray loses the crescent.
    const lens = 4 * Math.tan(0.25 * rad * scale)
    gl.uniform1f(u('radius'), lens)
    gl.uniform2f(u('diskScale'), 1, scale)
    const diskArea = Math.PI * (side / 8) ** 2
    return [0.2, 0.5, 0.98].map((fraction) => {
      const cosine = 1 - 2 * fraction
      gl.uniform3f(u('lunarSun'), Math.sqrt(1 - cosine * cosine), cosine, 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.readPixels(0, 0, side, side, gl.RGBA, gl.UNSIGNED_BYTE, lunarPixels)
      let lit = 0
      for (let i = 0; i < lunarPixels.length; i += 4) if (lunarPixels[i] > background + 2) lit++
      return +(lit / diskArea).toFixed(4)
    })
  }
  atmosphere.lit = litArea(1)
  atmosphere.enlarged = litArea(6)
  gl.uniform1f(u('moonPhase'), 1)
  gl.uniform3f(u('lunarSun'), 0, -1, 0)
  gl.uniform3f(u('eclipseAxis'), 0, 1, 0)
  // A resolved 192 px disk in both trials. Ignore the outer antialias
  // fringe for a consistent measure of the remaining neutral highlight.
  atmosphere.eclipse = [1, 6].map((scale) => {
    gl.uniform1f(u('radius'), 2 * Math.tan(0.25 * rad * scale))
    gl.uniform2f(u('diskScale'), 1, scale)
    return eclipseSamples.map(({ sky, umbraKm, penumbraKm, separationKm, light }) => {
      setSky(Float32Array.from(sky))
      gl.uniform2f(u('eclipseRadii'), umbraKm, penumbraKm)
      gl.uniform3f(u('eclipseOffset'), separationKm, 0, 0)
      gl.uniform1f(u('eclipseLight'), light)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.readPixels(0, 0, side, side, gl.RGBA, gl.UNSIGNED_BYTE, lunarPixels)
      let sum = 0,
        n = 0,
        neutral = 0
      for (let i = 0; i < side * side; i++) {
        if (
          ((i % side) + 0.5 - side / 2) ** 2 + (Math.floor(i / side) + 0.5 - side / 2) ** 2 >
          (side / 4 - 1) ** 2
        )
          continue
        const r = lunarPixels[i * 4],
          g = lunarPixels[i * 4 + 1],
          b = lunarPixels[i * 4 + 2]
        const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
        sum += y
        n++
        if (y > 100 && b > 0.82 * r) neutral++
      }
      return { mean: +(sum / n).toFixed(2), neutral }
    })
  })
  if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL probe error')
  return { readings, results, atmosphere }
}
