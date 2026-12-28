import { KM_PER_AU } from 'astronomy-engine'
import { cometCatalog, cometPosition, type CometId } from '../../../src/astronomy/comets'
import { grainAt } from '../../../src/astronomy/comets/grain'
import { orbitAt } from '../../../src/astronomy/comets/orbits'
import { DEG, unrotate } from '../../../src/astronomy/frames'
import { observeAt } from '../../../src/astronomy/observation'
import { MS_PER_DAY as day, ttMinusUtcSeconds } from '../../../src/astronomy/time'
import { add, dot, magnitude, subtract, type Vec3 } from '../../../src/astronomy/vector'
import { historyDays, type DustRequest } from './dustProtocol'

const seconds = 86400
const lightSpeed = 299792.458
function times(v: Vec3, k: number): Vec3 {
  return { x: v.x * k, y: v.y * k, z: v.z * k }
}
function cross(a: Vec3, b: Vec3): Vec3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }
}
function unit(v: Vec3) {
  return times(v, 1 / magnitude(v))
}

// The head supplies the light time, apparent origin and tangent frame.
// Translate heliocentric *differences* to that origin, preserving perspective
// through large angles and through a change of observer. No horizon cull here.
export function projection({ id, site, utcMs }: DustRequest) {
  const sky = observeAt({ site, epochUtcMs: utcMs }, 0)
  const apparition = cometCatalog.find((a) => a.id === id)!
  const head = cometPosition(apparition, sky)
  if (!head?.antiSunEnu) throw new RangeError('Dust direction unavailable at this date.')
  const epoch = utcMs - (1000 * head.distanceKm) / lightSpeed
  const nucleus = orbitAt(id, epoch)!.position
  const axis = unrotate(head.axisEnu, sky.eciToEnu)
  const up = unrotate(head.antiSunEnu, sky.eciToEnu)
  const right = cross(axis, up)
  const observer = subtract(nucleus, times(axis, head.distanceKm))
  const offset = ttMinusUtcSeconds(epoch)!
  const elapsed = (release: number) =>
    (epoch - release) / 1000 + (offset - ttMinusUtcSeconds(release)!)
  function project(position: Vec3) {
    const relative = subtract(position, nucleus)
    const x = dot(right, relative),
      y = dot(up, relative),
      z = head!.distanceKm + dot(axis, relative)
    const transverse = Math.hypot(x, y)
    const r = Math.atan2(transverse, z) / DEG
    const scale = r / Math.max(transverse, 1e-15)
    const range = Math.hypot(transverse, z)
    const distance = magnitude(position)
    // Forward scattering at large phase angles. A broad diffuse pedestal
    // plus a soft lobe, independent of the visual coma magnitude law.
    const cosine = dot(position, subtract(position, observer)) / (distance * range)
    const scattering = 0.56 + 0.44 / Math.pow(1.49 + 1.4 * Math.max(-1, cosine), 1.5)
    const illumination = scattering * (KM_PER_AU / distance) ** 2 * (KM_PER_AU / range) ** 2
    return { x: x * scale, y: y * scale, r, range, illumination }
  }
  function guide(ageDays: number, beta: number) {
    const release = epoch - ageDays * day
    const { position, velocity } = orbitAt(id, release)!
    return project(grainAt(position, velocity, beta, elapsed(release)))
  }
  return { id, epoch, nucleus, apparition, elapsed, project, guide }
}
type Projection = ReturnType<typeof projection>
export type Grain = ReturnType<Projection['project']> & {
  ageDays: number
  flux: number
  widthDeg: number
  beta: number
  release: number
  daughter: boolean
}

// Cross-section per equal interval of beta. Broad bands inspired by temporal
// maps, with a floor for the larger, less responsive grains.
export function population(id: CometId, beta: number) {
  const band = (center: number, sigma: number) => Math.exp(-0.5 * ((beta - center) / sigma) ** 2)
  if (id === 'neowise') return 0.05 * band(0.12, 0.65) + band(0.42, 0.21) + 0.54 * band(1.63, 0.21)
  if (id === 'mcnaught')
    return 0.12 * band(0.33, 0.69) + 0.8 * band(0.7, 0.26) + 1.55 * band(1.3, 0.26)
  return 0.43 * band(0.21, 0.21) + band(0.75, 0.37) + 0.14 * band(1.36, 0.41)
}

// Stable per-release irregularity. Scrubbing, camera and observer changes
// cannot re-seed a cohort or advance a random stream.
function scatter(index: number, salt: number) {
  let n = Math.imul(index ^ salt, 0x45d9f3b)
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

// A delayed change in beta is an illustrative way to create fine striae.
// Keep the parent's position and velocity continuous through breakup.
function breakup(p: Vec3, v: Vec3, beta: number, delay: number) {
  const parent = (t: number) => grainAt(p, v, beta, t)
  const velocity = times(subtract(parent(delay + 1), parent(delay - 1)), 0.5)
  return { position: parent(delay), velocity }
}

export function emitDust(
  frame: Projection,
  deposit: (g: Grain) => void,
  days = historyDays[frame.id],
) {
  const { id, epoch, apparition } = frame
  const fan = id === 'mcnaught',
    hale = id === 'hale-bopp'
  const step = hale ? 0.5 : fan ? 0.125 : 0.25
  const q = magnitude(orbitAt(id, apparition.perihelionUtcMs)!.position) / KM_PER_AU
  const origin = apparition.perihelionUtcMs
  const start = Math.ceil((epoch - origin - days * day) / (day * step))
  const end = Math.floor((epoch - origin) / (day * step))
  const samples = hale ? 64 : 112
  for (let index = start; index <= end; index++) {
    const release = origin + index * day * step
    const age = frame.elapsed(release)
    const ageDays = age / seconds
    if (age <= 0 || ageDays >= days) continue
    const { position, velocity } = orbitAt(id, release)!
    const normal = unit(cross(position, velocity))
    const radial = unit(position)
    const r0 = magnitude(position) / KM_PER_AU
    const activity = (q / r0) ** (hale ? 3.2 : fan ? 3.55 : 3.6)
    const fade = Math.min(1, (days - ageDays) / (0.17 * days), ageDays / step)
    const releaseFlux = activity * step * fade * fade * (3 - 2 * fade)
    const jet = 0.12 * Math.sin(index * 0.72) + 0.12 * scatter(index, apparition.record) - 0.06
    const impulse = add(times(radial, -0.12), times(normal, jet))
    // All daughter sizes in this cohort share the same moving parent.
    const delay = (1.15 + 1.65 * scatter(index, 31)) * seconds
    const parentBeta = 0.25 + 0.4 * scatter(index, 151)
    const parentLaunch = add(velocity, times(impulse, 0.38 * Math.sqrt(parentBeta / r0)))
    const split =
      fan && age > delay && scatter(index, 104) < 0.51
        ? breakup(position, parentLaunch, parentBeta, delay)
        : null
    // Young fragments are still compact. Ease them into the resolved tail
    // over several days to avoid turning single releases into bright dots.
    const gain = (0.8 + 3.8 * scatter(index, 131)) * Math.min(1, (age - delay) / (4 * seconds)) ** 2
    const limit = 1.44 + 0.9 * scatter(index, 378)
    // Stagger a row as a unit. Aligning all rows at identical beta gives a
    // regular comb at the wide end of a fan when the observer is close.
    const shift = 0.14 + 0.72 * scatter(index, 12571)
    for (let j = 0; j < samples; j++) {
      // Quadrature clustered at the large-grain end of the distribution.
      const t = (j + shift) / samples
      const beta = 0.015 + 2.34 * t * t
      const speed = Math.sqrt(beta / r0) * (hale ? 0.62 : fan ? 0.38 : 0.46)
      const launch = add(velocity, times(impulse, speed))
      const survival = Math.exp((-ageDays * (0.75 + 0.42 * beta)) / (hale ? 62 : fan ? 15 : 23))
      const crossSection = releaseFlux * population(id, beta) * ((4.68 * t) / samples) * survival
      function emit(p: Vec3, factor: number, daughter: boolean) {
        const sight = frame.project(p)
        const widthDeg = (age * speed * (daughter ? 0.094 : 0.63)) / (sight.range * DEG)
        deposit({
          ...sight,
          ageDays,
          release,
          beta,
          daughter,
          widthDeg,
          flux: crossSection * factor * sight.illumination,
        })
      }
      emit(grainAt(position, launch, beta, age), fan ? 1.85 : 1, false)
      if (split && beta < limit && beta > parentBeta) {
        const taper = Math.min(1, (limit - beta) * 4, (beta - parentBeta) * 4)
        emit(grainAt(split.position, split.velocity, beta, age - delay), gain * taper, true)
      }
    }
  }
}
