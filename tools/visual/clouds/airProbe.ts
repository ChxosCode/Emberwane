import {
  Mesh,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three'
import { createAirTables } from '../../../src/renderer/clearSky'
import { bindTarget } from '../../../src/renderer/graphics'
import path from '../../../src/renderer/shaders/airPath.glsl?raw'
import segment from '../../../src/renderer/clouds/segment.glsl?raw'
import { shell } from '../../../src/simulation/clouds/weather'
import { airProfile } from '../../../src/simulation/optics/profile'
import { probe } from '../../../src/simulation/optics/transport'

// Elevation, height above site (km), source elevation and relative azimuth.
// Include zero length, CL26 at both heights, grazing paths, Earth shadow,
// twilight, and light scattered almost directly toward the observer.
const paths = [
  [45, 0, 34, 60],
  [90, 1.45, 35, 120],
  [29, 1.45, 24, 56],
  [29, 8, 24, 56],
  [5, 2.6, 10, 95],
  [5, 8.35, 24, 65],
  [0, 1.45, 12, 90],
  [6, 1.45, -3, 40],
  [20, 8.35, -1.6, 5],
  [24, 2.35, 24, 0],
  [45, 1.1, 45, 4],
] as const
const deg = Math.PI / 180
const samples = [7, 18] as const

// Read six scalar columns per ray. Preserve the full float, even on
// hardware without floating point attachments. No tone mapping or gain.
const fragmentShader = [
  path,
  segment,
  `
  uniform vec4 rays[${paths.length}];
  void main() {
    int column = int(gl_FragCoord.x);
    int row = int(gl_FragCoord.y);
    vec4 ray = rays[row % ${paths.length}];
    int steps = row < ${paths.length} ? ${samples[0]} : ${samples[1]};
    vec3 pass, added;
    airSegment(ray.x,ray.y,ray.z,ray.w,steps,true,false,pass,added);
    uint bits = floatBitsToUint(column < 3 ? pass[column % 3] : added[column % 3]);
    gl_FragColor = vec4((uvec4(bits) >> uvec4(0,8,16,24)) & uvec4(255))/255.;
  }
`,
].join('\n')

function checkSegments(renderer: WebGLRenderer, camera: PerspectiveCamera) {
  const tables = createAirTables(renderer, camera)
  const target = new WebGLRenderTarget(6, samples.length * paths.length, { depthBuffer: false })
  const bytes = new Uint8Array(target.width * target.height * 4)
  const readback = new DataView(bytes.buffer)
  const previous = renderer.getRenderTarget()
  const uniforms = {
    rays: { value: paths.map(() => new Vector4()) },
    airColumns: { value: tables.columns },
    indirect: { value: tables.indirect },
    molecular: { value: new Vector3() },
    aerosol: { value: new Vector3() },
    ozone: { value: new Vector3() },
    asymmetry: { value: 0 },
    singleAlbedo: { value: 0 },
    scaleHeight: { value: 0 },
    groundRadius: { value: 0 },
  }
  const geometry = new PlaneGeometry(2, 2)
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader,
    depthTest: false,
    depthWrite: false,
  })
  const quad = new Mesh(geometry, material)
  quad.frustumCulled = false
  const scene = new Scene().add(quad)
  try {
    return [0.2, 0.45].flatMap((extinction) => {
      const air = airProfile(extinction, 180)
      // Only the optical columns are needed. No full dome or display sky.
      tables.prepare(air, -1, -1)
      uniforms.groundRadius.value = air.radius
      uniforms.scaleHeight.value = air.aerosolHeight
      uniforms.singleAlbedo.value = air.albedo
      uniforms.asymmetry.value = air.directionality
      uniforms.molecular.value.fromArray(air.molecularRGB)
      uniforms.aerosol.value.fromArray(air.aerosolRGB)
      uniforms.ozone.value.fromArray(air.ozoneRGB)
      const references = paths.map(([elevation, heightKm, sourceElevation, azimuth], i) => {
        const up = Math.sin(deg * elevation)
        const source = Math.sin(deg * sourceElevation)
        const length = shell(air.radius, heightKm, up)
        const cosine =
          up * source +
          Math.cos(deg * elevation) * Math.cos(deg * sourceElevation) * Math.cos(deg * azimuth)
        uniforms.rays.value[i]!.set(up, length, source, cosine)
        // probe also calls direct() for the finite transmission.
        return probe(air, up, source, deg * azimuth, length)
      })
      bindTarget(renderer, target)
      renderer.render(scene, camera)
      renderer.readRenderTargetPixels(target, 0, 0, target.width, target.height, bytes)
      return samples.flatMap((steps, group) =>
        paths.map(([elevation, heightKm, sourceElevation, azimuth], i) => {
          const row = group * paths.length + i
          const expected = references[i]!
          function error(values: readonly number[], offset: number) {
            return Math.max(
              ...values.map((v, band) => {
                const actual = readback.getFloat32((row * target.width + offset + band) * 4, true)
                if (!Number.isFinite(actual)) throw Error('Invalid air segment readback')
                return Math.abs(v - actual)
              }),
            )
          }
          return {
            extinction,
            steps,
            elevation,
            heightKm,
            sourceElevation,
            azimuth,
            transmissionError: error(expected.transmission, 0),
            addedError: error(expected.added, 3),
          }
        }),
      )
    })
  } finally {
    renderer.setRenderTarget(previous)
    target.dispose()
    geometry.dispose()
    material.dispose()
    tables.dispose()
  }
}

declare global {
  interface Window {
    probeSegments?: () => ReturnType<typeof checkSegments>
  }
}

export function installAirProbe(renderer: WebGLRenderer, camera: PerspectiveCamera) {
  const run = () => checkSegments(renderer, camera)
  window.probeSegments = run
  return () => {
    if (window.probeSegments === run) delete window.probeSegments
  }
}
