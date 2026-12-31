import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'
import { inject, observeStudy } from '../studyPlugin.ts'

// Only the study build has these uniforms. Each side sees one clock,
// atmosphere, cloud volume and camera. A wipe never renders a second sky.
const split = `
uniform vec4 studyScale;
uniform float studyCutPx;
vec2 diskFactors(float x) {
  return x < studyCutPx ? studyScale.xy : studyScale.zw;
}
`

// Inserted in the sky and in the full-resolution cloud composite. Neither
// the incident illumination nor the weather/terrain shaders use these radii.
const disks =
  split +
  `
float drawnSun() { return sunRadius * diskFactors(gl_FragCoord.x).x; }
float drawnMoon() { return moonRadius * diskFactors(gl_FragCoord.x).y; }
`

// Replace display masks only. Keep physical horizon tests, attenuation,
// solar glare, and the true Moon-to-Sun lighting direction unchanged.
function masks(source: string) {
  if (!source.includes('moonRadius')) throw Error('Missing apparent study lunar mask')
  return source.replaceAll('moonRadius', 'drawnMoon()').replaceAll('sunRadius', 'drawnSun()')
}

function moon(source: string) {
  // Keep the broad angular glare at the same brightness and extent.
  // Only the narrow, pixel-dependent optical term follows the new limb.
  let code = inject(
    source,
    'float edge = separation - 2.*sin(.5*moonRadius);\n  float outside = max(0.,edge);',
    'float edge = separation - 2.*sin(.5*drawnMoon());\n  float outside = max(0.,separation - 2.*sin(.5*moonRadius));',
  )
  code = inject(code, 'max(moonRadius,length(tangent))', 'max(drawnMoon(),length(tangent))')
  code = inject(
    code,
    'vec3 impact = (d * dot(moon,d) - moon) / sin(moonRadius);',
    `// Trace the original sphere at the corresponding angle inside the
    // enlarged limb. The phase, rotation and lunar map stay registered.
    vec3 surfaceRay = d;
    float factor = diskFactors(gl_FragCoord.x).y;
    float r = length(tangent);
    if (factor != 1. && r > 1.e-7) {
      float angle = atan(r,dot(d,moon)) / factor;
      surfaceRay = moon*cos(angle) + tangent*(sin(angle)/r);
    }
    vec3 impact = (surfaceRay * dot(moon,surfaceRay) - moon) / sin(moonRadius);`,
  )
  code = inject(code, 'normalize(impact - limb*d)', 'normalize(impact - limb*surfaceRay)')
  return inject(code, 'float scale = pixel / moonRadius;', 'float scale = pixel / drawnMoon();')
}

function starMask(source: string) {
  const clip = 'vec4 clip = projectionMatrix * modelViewMatrix * vec4(local,1.0);'
  // The point source is masked before optical spreading. Use its projected
  // center for the wipe, including on the weather-specific planet path.
  return (
    split +
    inject(
      inject(source, clip, ''),
      `if (local.y <= 0.0 || distance(local, moon) < moonRadius ||
      distance(local, sun) < sunRadius)`,
      `${clip}
  float x = clamp(clip.x / max(clip.w,1.e-8)*.5+.5,0.,.9999999)*drawingSize.x;
  vec2 factor = diskFactors(x);
  if (local.y <= 0.0 || distance(local, moon) < moonRadius*factor.y ||
      distance(local, sun) < sunRadius*factor.x)`,
    )
  )
}

const shaders: Record<string, (source: string) => string> = {
  'shaders/stars.vert.glsl': starMask,
  'shaders/sky.frag.glsl': masks,
  'shaders/atmosphere.glsl': (source) => {
    const sun = inject(
      source,
      'smoothstep(sunRadius-.5*pixel,sunRadius+.5*pixel,separation)',
      'smoothstep(drawnSun()-.5*pixel,drawnSun()+.5*pixel,separation)',
    )
    // The common diagnostic takes priority over Enhanced. Only the study
    // sky tones down its saturated background near the Sun. Leave the
    // two reference programs' original arithmetic intact at zero weight.
    const output =
      'return color + redden(lossAt(sun.y))*(2.*disk+halo*smoothstep(-sunRadius,.045,sun.y));'
    return (
      disks +
      'uniform bool reduceSolarGlare;\nuniform vec2 studyGlare;\n' +
      inject(
        sun,
        output,
        `
  if (reduceSolarGlare) {
    vec3 transmission = redden(lossAt(sun.y));
    vec3 base = color + transmission * halo * smoothstep(-sunRadius,.045,sun.y);
    vec3 excess = max(vec3(0.),base-.58);
    vec3 compressed = base-excess+.32*(1.-exp(-excess/.32));
    return mix(compressed,base,smoothstep(.18,.96,separation)) + 2.*disk*transmission;
  }
  float enhancement = gl_FragCoord.x < studyCutPx ? studyGlare.x : studyGlare.y;
  // Weather queries sunDisk with black to isolate raw direct light.
  // Avoid changing that signal or applying a display mapping twice.
  if (enhancement > 0. && separation < .38 && any(greaterThan(color,vec3(0.)))) {
    vec3 transmission = redden(lossAt(sun.y));
    vec3 base = color + transmission * halo * smoothstep(-sunRadius,.045,sun.y);
    // Preserve a soft, bright aureole instead of clamping it to grey.
    // The shoulder keeps some gold low in the sky and blue at altitude.
    vec3 ceiling = mix(vec3(1.,.970,.805),vec3(.928,.970,1.),smoothstep(.10,.30,sun.y));
    vec3 span = ceiling - .765;
    vec3 excess = max(vec3(0.),base-.765);
    vec3 mapped = base-excess + span*(1.-exp(-excess/span));
    float weight = enhancement*(1.-smoothstep(.12,.38,separation));
    // Apply fractional pixel coverage after display clipping to keep
    // the white limb from bleeding out by a pixel at small diameters.
    vec3 limb = mix(mapped,min(vec3(1.),mapped+2.*transmission),disk);
    return mix(min(vec3(1.),base+2.*disk*transmission),limb,weight);
  }
  ` + output,
      )
    )
  },
  'shaders/lunar.glsl': moon,
  'shaders/guides.frag.glsl': (source) =>
    inject(
      inject(source, 'void main(){', disks + 'void main(){'),
      'distance(dir,moon)<moonRadius || distance(dir,sun)<sunRadius',
      'distance(dir,moon)<drawnMoon() || distance(dir,sun)<drawnSun()',
    ),
  'comets/integrated.glsl': masks,
  'clouds/composite.frag.glsl': masks,
  'clouds/highlights.glsl': (source) =>
    inject(masks(source), 'moon.y>=-drawnMoon()', 'moon.y>=-moonRadius'),
}

function renderer(source: string) {
  let code = inject(
    source,
    'resources.push(illumination)',
    `resources.push(illumination)
    const scales = new Vector4(1,1,1,1)
    const glare = new Vector2()
    const cut = {value: -1}
    const solarDetail = {value:false}
    Object.assign(illumination.uniforms, {studyScale:{value:scales},studyGlare:{value:glare},studyCutPx:cut,reduceSolarGlare:solarDetail})`,
  )
  const draw = 'flash.visible = illumination.setFlash('
  code = inject(
    code,
    draw,
    `const {leftSun, leftMoon, leftGlare, rightSun, rightMoon, rightGlare, split} = diskDisplay
    const xCut = resolution.x * split
    if (solarDetail.value !== diskDisplay.reduceGlare || cut.value !== xCut || scales.x !== leftSun || scales.y !== leftMoon ||
        scales.z !== rightSun || scales.w !== rightMoon || glare.x !== leftGlare || glare.y !== rightGlare) {
      solarDetail.value = diskDisplay.reduceGlare
      glare.set(leftGlare,rightGlare)
      cut.value = xCut
      scales.set(leftSun,leftMoon,rightSun,rightMoon)
      sky.invalidateDisks()
    }
    ` + draw,
  )
  code = inject(
    code,
    'renderer.debug.onShaderError = () => {',
    `renderer.debug.onShaderError = (gl,program,vs,fs) => {
    console.error('Apparent scale shader',gl.getProgramInfoLog(program),gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs))`,
  )
  return `import {display as diskDisplay} from '../../tools/visual/apparent/display'\n` + code
}

const scripts: Record<string, (source: string) => string> = {
  'observer/useObserver.ts': observeStudy,
  'renderer/renderer.ts': renderer,
  'renderer/sky.ts': (source) =>
    inject(
      source,
      '    air,\n    comet,',
      '    invalidateDisks(){ dirty = true },\n    air,\n    comet,',
    ),
  'renderer/guidesLines.ts': (source) =>
    inject(
      source,
      'sunRadius: light.sunRadius,',
      `sunRadius: light.sunRadius,
      studyScale: light.studyScale,
      studyCutPx: light.studyCutPx,`,
    ),
}

export function apparentPlugin() {
  const bound = new Set<string>()
  return {
    name: 'emberwane-apparent-scale',
    apply: 'build',
    enforce: 'pre',
    load(this: void, id) {
      const [path, query] = id.split('?')
      if (!path || query !== 'raw') return
      const file = path.split('/src/renderer/').at(-1)
      if (!file || !Object.hasOwn(shaders, file)) return
      bound.add(file)
      const shader = shaders[file]!(readFileSync(path, 'utf8'))
      return 'export default ' + JSON.stringify(shader)
    },
    transform(this: void, source, id) {
      const file = id.split('/src/').at(-1)
      if (!file || !Object.hasOwn(scripts, file)) return
      bound.add(file)
      return scripts[file]!(source)
    },
    buildEnd(this: void, error) {
      if (error) return
      for (const file of [...Object.keys(scripts), ...Object.keys(shaders)])
        if (!bound.has(file)) throw Error('Apparent study integration missing: ' + file)
    },
  } satisfies Plugin
}
