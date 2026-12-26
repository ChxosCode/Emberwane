// Exercise the same GLSL and four taps as the composite, before the display
// transfer. Encode readback values as bytes even on float-capable devices.
import {
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector3,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three'
import { bindTarget } from '../../../src/renderer/graphics'
import shader from '../../../src/renderer/clouds/reconstruct.glsl?raw'
import { filterMode, type CloudFilter } from '../../../src/renderer/clouds/reconstruction'
import { sampling } from '../../../src/renderer/clouds/sampling'

const radius = sampling.standard.radius
const probes = [
  ['midpoint', 0.5, 0.5, 0],
  ['four taps', 0.5, 0.5, radius],
  ['off center', 0.46875, 0.41, radius],
  ['near corner', 0, 0, radius],
  ['far corner', 1, 1, radius],
] as const
// Red is a hard boundary. Green is a uniform patch. Blue rises from
// 0 to 0.0009 across the rows to test the precision of very dim light.
function fixture(method: number, floating: boolean) {
  const values = []
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 8; x++) {
      values.push(
        x < 4 ? 0 : 1,
        method === 1 ? 0.25 : 0.5,
        method === 1 ? (y * 0.01) ** 2 : y * 0.01,
        x < 4 ? 1 : 0,
      )
    }
  const data = floating
    ? Uint16Array.from(values, DataUtils.toHalfFloat)
    : Uint8Array.from(values, (x) => Math.round(255 * x))
  const tex = new DataTexture(data, 8, 4, RGBAFormat, floating ? HalfFloatType : UnsignedByteType)
  tex.magFilter = tex.minFilter = LinearFilter
  tex.needsUpdate = true
  return tex
}

function probe(
  renderer: WebGLRenderer,
  camera: PerspectiveCamera,
  filter: CloudFilter,
  floating: boolean,
) {
  const method = filterMode(filter, floating)
  const texture = fixture(method, floating)
  const target = new WebGLRenderTarget(4, probes.length, { depthBuffer: false })
  const geometry = new PlaneGeometry(2, 2)
  const material = new ShaderMaterial({
    defines: { RECONSTRUCTION_STUDY: 1 },
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:
      shader +
      `
  uniform sampler2D fixture;
  uniform int method;
  uniform vec3 at[${probes.length}];
  void main(){
    vec3 q=at[int(gl_FragCoord.y)];
    vec4 result=filteredLayer(fixture,q.xy,q.z,method);
    uint bits=floatBitsToUint(result[int(gl_FragCoord.x)]);
    gl_FragColor=vec4((uvec4(bits)>>uvec4(0,8,16,24))&uvec4(255))/255.;
  }`,
    uniforms: {
      fixture: { value: texture },
      method: { value: method },
      at: { value: probes.map(([, u, v, r]) => new Vector3(u, v, r)) },
    },
    depthTest: false,
    depthWrite: false,
  })
  const quad = new Mesh(geometry, material)
  quad.frustumCulled = false
  const previous = renderer.getRenderTarget()
  try {
    bindTarget(renderer, target)
    renderer.render(new Scene().add(quad), camera)
    const bytes = new Uint8Array(probes.length * 16)
    renderer.readRenderTargetPixels(target, 0, 0, 4, probes.length, bytes)
    const values = new DataView(bytes.buffer)
    return probes.map(([name], i) => {
      const [edge, uniform, faint, transmission] = [0, 4, 8, 12].map((offset) =>
        values.getFloat32(16 * i + offset, true),
      ) as [number, number, number, number]
      return { name, edge, uniform, faint, transmission }
    })
  } finally {
    renderer.setRenderTarget(previous)
    material.dispose()
    geometry.dispose()
    texture.dispose()
    target.dispose()
  }
}
declare global {
  interface Window {
    probeReconstruction?: () => {
      floating: boolean
      encoded: ReturnType<typeof probe>
      linear: ReturnType<typeof probe>
    }
  }
}
export function installFilterProbe(renderer: WebGLRenderer, camera: PerspectiveCamera) {
  const run = () => {
    const floating = window.cloudResources!().floating
    return {
      floating,
      encoded: probe(renderer, camera, 'encoded', floating),
      linear: probe(renderer, camera, 'linear', floating),
    }
  }
  window.probeReconstruction = run
  return () => {
    if (window.probeReconstruction === run) delete window.probeReconstruction
  }
}
