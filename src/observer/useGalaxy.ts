import { inject, provide, ref, type InjectionKey, type Ref } from 'vue'

export type GalaxyStatus = 'loading' | 'ready' | 'fallback'

interface GalaxyControl {
  readonly status: Ref<GalaxyStatus>
  retry(): void
}

const key: InjectionKey<GalaxyControl> = Symbol('galaxy')

export function provideGalaxy(retry: () => void) {
  const status = ref<GalaxyStatus>('loading')
  provide(key, { status, retry })
  return status
}

export function useGalaxy() {
  return inject(key)!
}
