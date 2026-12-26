import { cloudRanges, type CloudConfig, type CloudInput } from '../simulation/clouds/config'
import { regionLimit, validRay, type Region } from '../simulation/clouds/weather'
import { choice, flag, problem, range, record, revision, seed, type Reader } from './fields'

// Elapsed seconds and km comfortably cover a seek across 1900–2100.
// Bound imported anchors before any multiplication or texture wrapping.
const elapsed = range(-1e10, 1e10)
const distance = range(-1e9, 1e9)
const point = record({ x: distance, z: distance })
const component = range(-1, 1)
const direction = record({ x: component, y: range(0, 1), z: component })
const region = record<Region>({
  id: revision,
  shapeSeed: seed,
  deck: choice('low'),
  kind: choice('cloud', 'clearing'),
  ray: (v, p, issues) => {
    const ray = direction(v, p, issues)
    if (!ray || validRay(ray)) return ray
    return problem(issues, p, 'Expected a unit direction above the horizon.')
  },
  at: elapsed,
  origin: point,
  pin: point,
  radius: range(0.01, 12),
  strength: range(0, 1),
  softness: range(0.01, 1),
  drift: flag,
})

const regions: Reader<readonly Region[]> = (v, p, issues) => {
  if (
    !Array.isArray(v) ||
    v.length > regionLimit ||
    Object.getPrototypeOf(v) !== Array.prototype ||
    Reflect.ownKeys(v).length !== v.length + 1
  )
    return problem(issues, p, 'Expected up to ' + regionLimit + ' cloud regions.')
  const copy: Region[] = []
  for (let i = 0; i < v.length; i++) {
    const descriptor = Object.getOwnPropertyDescriptor(v, i)
    if (!descriptor?.enumerable || !('value' in descriptor))
      return problem(issues, p, 'Expected plain cloud regions.')
    const item = region(descriptor.value, p + '[' + i + ']', issues)
    if (!item) return
    if (copy.some((previous) => previous.id === item.id))
      return problem(issues, p, 'Duplicate cloud region ID.')
    copy.push(item)
  }
  return Object.freeze(copy)
}

function control(key: CloudInput) {
  const [, min, max, step] = cloudRanges[key]
  return range(min, max, step === 1)
}

const definition = record<CloudConfig>({
  revision: (v, p, issues) =>
    v === 1 ? v : problem(issues, p, 'Unsupported cloud revision.', 'incompatible-revision'),
  enabled: flag,
  seed: range(0, 999999, true),
  coverage: control('coverage'),
  scale: control('scale'),
  development: control('development'),
  speed: control('speed'),
  heading: control('heading'),
  phase: record({ at: elapsed, offset: point, evolution: distance }),
  regions,
  nextId: revision,
})

export const readClouds: Reader<CloudConfig> = (v, p, issues) => {
  const c = definition(v, p, issues)
  if (c?.regions.some((r) => r.id >= c.nextId))
    return problem(issues, p + '.nextId', 'The next cloud region ID must follow all current IDs.')
  return c
}
