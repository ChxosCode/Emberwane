import { inject, onBeforeUnmount, provide, ref, type InjectionKey, type Ref } from 'vue'

// One breakpoint for the main navigation and the inspection workspaces.
export const compactQuery = '(max-width: 760px), (max-height: 600px)'
const actionLayout: InjectionKey<{
  compact: Ref<boolean>
  studyHeader: Ref<boolean>
  short: Ref<boolean>
  rail: Ref<boolean>
  narrowRail: Ref<boolean>
}> = Symbol('action layout')

// A rotation can change multiple queries. Publish them together so the
// header, camera shortcuts and editor agree when measuring the next view.
export function provideActionLayout() {
  const header = window.matchMedia(compactQuery)
  // Study camera controls need more room than the editor. Route secondary
  // actions through More without switching the rest of the tablet layout.
  const study = window.matchMedia('(max-width: 1199px)')
  const camera = window.matchMedia(
    '(max-height: 420px) and (max-width:760px), (max-height: 500px) and (max-width:439px)',
  )
  const side = window.matchMedia('(orientation: landscape) and (min-width: 560px)')
  const narrow = window.matchMedia('(max-width: 630px)')
  const layout = {
    compact: ref(false),
    studyHeader: ref(false),
    short: ref(false),
    rail: ref(false),
    narrowRail: ref(false),
  }
  function update() {
    layout.compact.value = header.matches
    layout.studyHeader.value = header.matches || study.matches
    layout.short.value = camera.matches
    layout.rail.value = header.matches && side.matches
    layout.narrowRail.value = layout.rail.value && narrow.matches
  }
  update()
  for (const query of [header, study, camera, side, narrow]) {
    query.addEventListener('change', update)
    onBeforeUnmount(() => query.removeEventListener('change', update))
  }
  provide(actionLayout, layout)
  return layout
}

export function useActionLayout() {
  return inject(actionLayout)!
}
