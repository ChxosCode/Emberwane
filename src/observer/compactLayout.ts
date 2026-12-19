import { inject, onBeforeUnmount, provide, ref, type InjectionKey, type Ref } from 'vue'

// One breakpoint for the main navigation and the inspection workspaces.
export const compactQuery = '(max-width: 760px), (max-height: 600px)'
// Flight's tool strip folds into the chooser before the main toolbar does.
export const flightToolsQuery = '(max-width: 1179px), (max-height: 600px)'

const actionLayout: InjectionKey<{
  compact: Ref<boolean>
  short: Ref<boolean>
  rail: Ref<boolean>
}> = Symbol('action layout')

// A rotation can change all three queries. Publish them together so the
// header, camera shortcuts and editor agree when measuring the next view.
export function provideActionLayout() {
  const header = window.matchMedia(compactQuery)
  const camera = window.matchMedia(
    '(max-height: 420px) and (max-width:760px), (max-height: 500px) and (max-width:439px)',
  )
  const side = window.matchMedia('(orientation: landscape) and (min-width: 560px)')
  const layout = { compact: ref(false), short: ref(false), rail: ref(false) }
  function update() {
    layout.compact.value = header.matches
    layout.short.value = camera.matches
    layout.rail.value = header.matches && side.matches
  }
  update()
  for (const query of [header, camera, side]) {
    query.addEventListener('change', update)
    onBeforeUnmount(() => query.removeEventListener('change', update))
  }
  provide(actionLayout, layout)
  return layout
}

export function useActionLayout() {
  return inject(actionLayout)!
}
