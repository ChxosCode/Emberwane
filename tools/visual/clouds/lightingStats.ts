import { shallowRef } from 'vue'

type Allocation = Pick<
  ReturnType<NonNullable<Window['cloudResources']>>,
  'bytes' | 'atlasBytes' | 'atlas'
>

// The viewer has one renderer. Publish its actual format after drawing and
// keep the UI idle across frames when only the rebuild count changes.
export const lightingStats = shallowRef<Allocation>()
export function reportStorage(next: Allocation | undefined) {
  const last = lightingStats.value
  if (
    last?.bytes !== next?.bytes ||
    last?.atlas !== next?.atlas ||
    last?.atlasBytes !== next?.atlasBytes
  )
    lightingStats.value = next
}
