import {
  Mesh,
  Scene,
  ShaderMaterial,
  PlaneGeometry,
  Vector4,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three'
import { bindField, cloudShader } from '../../../src/renderer/clouds'
import { bindTarget } from '../../../src/renderer/graphics'
import { cloudFrame } from '../../../src/simulation/clouds/field'
import type { Ray, Weather } from '../../../src/simulation/clouds/weather'

// This readback exists in the study only. Scientific results never depend
// on the graphics driver. Pack each scalar in two channels, even on RGBA8.
export interface TestRay extends Ray {
  distance: number
  h: number
  deck: number
  east: number
  south: number
}
declare global {
  interface Window {
    probeClouds?: (
      w: Weather,
      utc: number,
      points: TestRay[],
      uniformSlab?: boolean,
    ) => { density: number; beam: number }[]
  }
}
export function installCloudProbe(renderer: WebGLRenderer, camera: PerspectiveCamera) {
  const run: NonNullable<Window['probeClouds']> = (w, utc, points, uniformSlab = false) => {
    const n = points.length
    if (!n || n > 64) throw RangeError('Probe supports 1–64 points')
    const data = bindField()
    const target = new WebGLRenderTarget(n, 1, { depthBuffer: false })
    const plane = new PlaneGeometry(2, 2)
    const mat = new ShaderMaterial({
      defines: {
        ...(uniformSlab && { UNIFORM_SLAB: 1 }),
        ...(w.morphology && { MORPHOLOGY: 1 }),
        ...(w.artistic && { ARTISTIC_STUDY: 1 }),
      },
      uniforms: {
        ...data.uniforms,
        traceRay: { value: points.map((p) => new Vector4(p.x, p.y, p.z, p.distance)) },
        spot: { value: points.map((p) => new Vector4(p.east, p.south, p.h, p.deck)) },
      },
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:
        cloudShader +
        `
     uniform vec4 traceRay[${n}],spot[${n}];
     vec2 packValue(float v){
      float q=round(clamp(v,0.,1.)*65535.);
      return vec2(floor(q/256.),mod(q,256.))/255.;
     }
     void main(){
      int i=int(gl_FragCoord.x);
      vec4 a=traceRay[i],b=spot[i];
      gl_FragColor=vec4(packValue(.25*density(int(b.w),b.xy,b.z)),packValue(beamAt(a.xyz,a.w,64)));
     }`,
      depthTest: false,
      depthWrite: false,
    })
    try {
      data.load(cloudFrame(w, utc))
      const scene = new Scene(),
        quad = new Mesh(plane, mat)
      quad.frustumCulled = false
      scene.add(quad)
      bindTarget(renderer, target)
      renderer.render(scene, camera)
      const bytes = new Uint8Array(n * 4)
      renderer.readRenderTargetPixels(target, 0, 0, n, 1, bytes)
      const value = (i: number) => (bytes[i]! * 256 + bytes[i + 1]!) / 65535
      return points.map((_, i) => ({ density: 4 * value(i * 4), beam: value(i * 4 + 2) }))
    } finally {
      renderer.setRenderTarget(null)
      target.dispose()
      plane.dispose()
      mat.dispose()
      data.release()
    }
  }
  window.probeClouds = run
  return () => {
    if (window.probeClouds === run) delete window.probeClouds
  }
}
