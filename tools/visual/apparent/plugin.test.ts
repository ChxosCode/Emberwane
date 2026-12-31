import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { apparentPlugin } from './plugin.ts'

function study() {
  const plugin = apparentPlugin()
  function shader(file: string) {
    const module = plugin.load(resolve('src/renderer', file + '.glsl') + '?raw')
    return module && (JSON.parse(module.slice('export default '.length)) as string)
  }
  function script(file: string) {
    const path = resolve('src', file + '.ts')
    return plugin.transform(readFileSync(path, 'utf8'), path)
  }
  return { script, shader, plugin }
}

it('uses the same wipe and display radii for both the clear sky and the cloud source pass', () => {
  const { script, shader, plugin } = study()
  const renderer = script('renderer/renderer')!
  expect(renderer).toContain('resolution.x * split')
  expect(renderer.indexOf('sky.invalidateDisks()')).toBeLessThan(
    renderer.indexOf('clouds.prepare('),
  )
  expect(renderer).toContain('sky.invalidateDisks()')
  expect(script('observer/useObserver')).toContain('holdStudyAt(')
  expect(script('renderer/guidesLines')).toContain('studyCutPx: light.studyCutPx')
  expect(shader('shaders/guides.frag')).toContain('vec2 factor = diskFactors(gl_FragCoord.x);')
  expect(shader('shaders/stars.vert')).toContain('distance(local, moon) < moonRadius*factor.y')
  const shared = (file: string) => {
    expect(shader(file)).toBeUndefined()
    return readFileSync(resolve('src/renderer', file + '.glsl'), 'utf8')
  }
  expect(shared('shaders/sky.frag')).toContain('smoothstep(drawnMoon()-.5*pixel')
  expect(shared('comets/integrated')).toContain('smoothstep(drawnSun()-.5*pixel')
  const sun = shader('shaders/atmosphere')!
  expect(sun).toContain('x < studyCutPx ? studyScale.xy : studyScale.zw')
  expect(sun).toContain('sun.y < -sunRadius')
  expect(sun).toContain('if (reduceSolarGlare)')
  expect(sun).toContain('return color + redden(lossAt(sun.y))*(2.*disk+halo')
  expect(sun).toContain('smoothstep(drawnSun()-.5*pixel')
  const lunar = shared('shaders/lunar')
  expect(lunar).toContain('moon.y < -moonRadius')
  expect(lunar).toContain('atan(r,dot(d,moon)) / factor')
  expect(lunar).toContain('normalize(impact - limb*surfaceRay)')
  expect(lunar).toContain('float scale = pixel / drawnMoon()')
  const highlights = shared('clouds/highlights')
  expect(highlights).toContain('moon.y>=-moonRadius && moonRange<drawnMoon()+pixel')
  expect(highlights).toContain('smoothstep(drawnSun()-.5*pixel')
  const composite = shared('clouds/composite.frag')
  expect(composite).toContain('moonRange<drawnMoon()+pixel')
  expect(composite).toContain('direct=beamAt(d,1e5,separateDirect?96:64)')
  expect(() => plugin.buildEnd(undefined)).not.toThrow()
})

it('handles glare independently on each side until the shared filter is enabled', () => {
  const { script, shader } = study()
  const renderer = script('renderer/renderer')!
  expect(renderer).toContain('studyGlare:{value:glare}')
  expect(renderer).toContain('glare.x !== leftGlare || glare.y !== rightGlare')
  expect(renderer).toContain('glare.set(leftGlare,rightGlare)')
  const shaderSource = shader('shaders/atmosphere')!
  const wipe = 'gl_FragCoord.x < studyCutPx ? studyGlare.x : studyGlare.y'
  expect(shaderSource).toContain(wipe)
  expect(shaderSource.indexOf('if (reduceSolarGlare)')).toBeLessThan(shaderSource.indexOf(wipe))
  expect(shaderSource).toContain('if (enhancement > 0. && separation < .38')
  expect(shaderSource).toContain('return mix(min(vec3(1.),base+2.*disk*transmission),limb,weight)')
})

it('leaves the astronomy and illumination inputs untouched and refuses an incomplete study', () => {
  const { script, shader, plugin } = study()
  for (const ts of [
    'astronomy/lunar',
    'renderer/illumination',
    'simulation/visibility/environment',
  ])
    expect(script(ts)).toBeUndefined()
  for (const file of [
    'shaders/clearSky',
    'shaders/terrain.frag',
    'clouds/light.frag',
    'clouds/shadow.frag',
  ])
    expect(shader(file)).toBeUndefined()
  expect(() => plugin.transform('', '/src/renderer/renderer.ts')).toThrow('integration point')
  expect(() => plugin.buildEnd(undefined)).toThrow('integration missing')
})
