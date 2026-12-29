import { computed, reactive, shallowRef, toRaw, watch } from 'vue'
import { openingAt } from '../../../src/scenarios'
import { defaultConditions } from '../../../src/simulation/visibility/environment'
import { assessComet, type CometVisibility } from '../../../src/astronomy/comets/visibility'
import { studyTimes } from './bridge'
import type { Scene } from './scenes'
import type { Study } from './study'

type Environment = Pick<NonNullable<Scene['relocation']>, 'conditions' | 'landscapeId' | 'clouds'>
type Observation = Pick<
  Study,
  | 'scene'
  | 'view'
  | 'settings'
  | 'ready'
  | 'playing'
  | 'replaying'
  | 'elapsedMs'
  | 'utcMs'
  | 'rate'
  | 'conditions'
  | 'terrain'
  | 'landscape'
  | 'seek'
  | 'openShot'
  | 'reset'
> & {
  clouds: Pick<Study['clouds'], 'saved' | 'pending' | 'field'>
}
interface Reference {
  saved: Environment
  working?: Environment
}
interface Reading {
  result: CometVisibility
  source: Environment
}

function capture(study: Observation): Environment {
  // Conditions are replaced on edits. Cloud configurations are immutable.
  return {
    conditions: study.conditions(),
    landscapeId: study.landscape,
    clouds: study.clouds.saved,
  }
}

export function useEnvironmentStudy(study: Observation) {
  const reference = shallowRef<Reference>()
  const reading = shallowRef<Reading>()
  const showing = computed(() => !!reference.value?.working)
  // Only a successful activation installs an environment. Associate its
  // destination with the exact candidate so retry is safe after a failed draw.
  const arrivals = new WeakMap<Scene, Reference>()
  watch(
    () => study.scene,
    (scene) => {
      reference.value = arrivals.get(toRaw(scene))
      reading.value = undefined
    },
  )

  function save() {
    if (!study.ready || study.clouds.pending || showing.value) return
    reference.value = { saved: capture(study) }
  }
  function switchTo(target: Environment, next?: Reference) {
    if (!study.ready || study.clouds.pending || study.settings.hold?.kind === 'sky') return
    if (study.playing || study.replaying) study.seek(study.elapsedMs)
    const utcMs = study.utcMs
    const incoming: Scene = {
      ...study.scene,
      relocation: {
        ...target,
        utcMs,
        opening: openingAt(utcMs, study.view, study.rate),
      },
    }
    if (next) arrivals.set(incoming, next)
    return study.openShot(incoming)
  }
  function toggle() {
    const ref = reference.value
    if (!ref) return
    return ref.working
      ? switchTo(ref.working, { saved: ref.saved })
      : switchTo(ref.saved, { saved: ref.saved, working: capture(study) })
  }
  function reset() {
    if (showing.value) return
    return switchTo(
      { conditions: { ...defaultConditions }, landscapeId: 'open-prairie', clouds: undefined },
      reference.value,
    )
  }
  function restoreScene() {
    reference.value = undefined
    reading.value = undefined
    return study.reset()
  }
  function read() {
    const comet = study.scene.history
    if (!comet || !study.ready || study.clouds.pending) return
    const times = studyTimes(study.utcMs, study.settings.hold)
    const source = capture(study)
    const result = assessComet({
      id: comet.id,
      site: study.scene.site,
      skyUtcMs: times.sky,
      appearanceUtcMs: times.appearance,
      conditions: source.conditions,
      weather: study.clouds.field,
      terrain: study.terrain,
      probe: { azimuthDeg: study.view.azimuth, altitudeDeg: study.view.altitude },
    })
    reading.value = result ? { result, source } : undefined
  }
  const stale = computed(() => {
    if (!reading.value) return false
    const { result, source } = reading.value
    const time = studyTimes(study.utcMs, study.settings.hold)
    return (
      result.skyUtcMs !== time.sky ||
      result.appearanceUtcMs !== time.appearance ||
      source.conditions !== study.conditions() ||
      source.landscapeId !== study.landscape ||
      source.clouds !== study.clouds.saved ||
      result.probe.azimuthDeg !== study.view.azimuth ||
      result.probe.altitudeDeg !== study.view.altitude
    )
  })
  return reactive({ reference, showing, save, toggle, reset, restoreScene, read, reading, stale })
}
export type EnvironmentStudy = ReturnType<typeof useEnvironmentStudy>
