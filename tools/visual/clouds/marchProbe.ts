// An isolated readback of the actual low-deck traversal. Sampling the
// screen's Transmission image would only exercise its independent beam.
import {
  DataTexture,
  FloatType,
  Mesh,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three'
import { bindField, cloudShader } from '../../../src/renderer/clouds'
import { bindTarget } from '../../../src/renderer/graphics'
import { bindTraversal, type Traversal } from '../../../src/renderer/clouds/adaptive'
import { bindBounds } from '../../../src/renderer/clouds/bounds'
import { sampling } from '../../../src/renderer/clouds/sampling'
import { cloudFrame } from '../../../src/simulation/clouds/field'
import type { Ray, Weather } from '../../../src/simulation/clouds/weather'
import boundsShader from '../../../src/renderer/clouds/bounds.glsl?raw'
import traversalShader from '../../../src/renderer/clouds/traverse.glsl?raw'

export interface RayPoint extends Ray {
  pixel: number
}
type Trial = Pick<
  Traversal,
  'marchLeft' | 'patternLeft' | 'hierarchy' | 'spacingM' | 'maxSamples'
> & { quality?: 'light' | 'standard' | 'fine' }
type Probe = (
  weather: Weather,
  utc: number,
  points: RayPoint[],
  trials: Trial[],
  slab?: boolean,
) => number[][]
declare global {
  interface Window {
    probeMarch?: Probe
  }
}

// Red + green encode 16-bit transmission. Blue counts full density
// evaluations. Alpha contains the occupied group count and cap flag.
// In the second row validate every span skipped by C, including intervals
// after an opaque exit. Any positive sample is a diagnostic failure.
const fragmentShader = [
  cloudShader,
  boundsShader,
  traversalShader,
  `
uniform highp sampler2D points;
void main(){
  ivec2 cell=ivec2(gl_FragCoord.xy);
  vec4 q=texelFetch(points,ivec2(cell.x,0),0);
  vec3 d=normalize(q.xyz);
  if(cell.y==1){
    vec2 span=limits(0,d.y,1e5);
    int n=int(mix(float(samples),float(samples)*.7,smoothstep(40.,180.,span.x)));
    float ds=(span.y-span.x)/float(n);
    float checks=0.,bad=0.;
    if(marcher>=3)for(int i=0;i<n;i++){
      float a=span.x+float(i)*ds;
      if(!emptySpan(d,a,a+ds,useHierarchy))continue;
      checks+=1.;
      for(int j=0;j<=16;j++){
        float s=a+ds*(float(j)/16.);
        if(density(0,d.xz*s,levelAt(d.y,s,decks[0]))>0.)bad=1.;
      }
    }
    gl_FragColor=vec4(checks/255.,bad,0.,1.);
    return;
  }
  vec3 unused=vec3(0.);
  MarchStats stats;
  float t=marchLow(d,vec2(mod(q.w,4096.),floor(q.w/4096.)),unused,stats);
  float b=round(t*65535.);
  gl_FragColor=vec4(floor(b/256.),mod(b,256.),float(stats.count),
                    float(stats.lights)+(stats.capped?128.:0.))/255.;
}`,
].join('\n')

export function installMarchProbe(renderer: WebGLRenderer, camera: PerspectiveCamera) {
  const run: Probe = (weather, utc, points, trials, slab = false) => {
    const n = points.length
    if (!n || n > 4096) throw RangeError('Expected 1–4096 sightlines')
    const plane = new PlaneGeometry(2, 2),
      output = new WebGLRenderTarget(n, 2, { depthBuffer: false })
    const bytes = new Uint8Array(n * 8)
    const texture = new DataTexture(
      new Float32Array(points.flatMap((p) => [p.x, p.y, p.z, p.pixel])),
      n,
      1,
    )
    texture.type = FloatType
    texture.needsUpdate = true
    const data = bindField(),
      bounds = bindBounds(),
      march = bindTraversal()
    const uniforms = {
      ...data.uniforms,
      ...bounds.uniforms,
      ...march.uniforms,
      points: { value: texture },
      samples: { value: 18 },
      lightGroup: { value: 6 },
    }
    const mat = new ShaderMaterial({
      defines: {
        MEASURE_MARCH: 1,
        ...(slab && { UNIFORM_SLAB: 1 }),
        ...(weather.morphology && { MORPHOLOGY: 1 }),
        ...(weather.artistic && { ARTISTIC_STUDY: 1 }),
        ...(!weather.regions.length && { GENERATED_ONLY: 1 }),
      },
      uniforms,
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    })
    const quad = new Mesh(plane, mat),
      scene = new Scene().add(quad)
    quad.frustumCulled = false
    const previous = renderer.getRenderTarget()
    try {
      data.load(cloudFrame(weather, utc))
      if (trials.some((t) => t.hierarchy)) bounds.load()
      return trials.map((t) => {
        const q = sampling[t.quality ?? 'standard']
        uniforms.samples.value = q.steps
        uniforms.lightGroup.value = q.group
        march.load({
          ...t,
          marchRight: t.marchLeft,
          patternRight: t.patternLeft,
          samplingDiagnostic: 'final',
        })
        bindTarget(renderer, output)
        renderer.render(scene, camera)
        renderer.readRenderTargetPixels(output, 0, 0, n, 2, bytes)
        return Array.from(bytes)
      })
    } finally {
      renderer.setRenderTarget(previous)
      data.release()
      bounds.release()
      plane.dispose()
      texture.dispose()
      output.dispose()
      mat.dispose()
    }
  }
  window.probeMarch = run
  return () => {
    if (window.probeMarch === run) delete window.probeMarch
  }
}
