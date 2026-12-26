import { shallowRef } from 'vue'

type Allocation = Pick<
  ReturnType<NonNullable<Window['cloudResources']>>,
  | 'bytes'
  | 'atlasBytes'
  | 'atlas'
  | 'diffuseFormat'
  | 'floatSupported'
  | 'targets'
  | 'diffuseBytes'
  | 'skyBytes'
  | 'densityBytes'
  | 'boundsBytes'
  | 'widths'
  | 'noiseBytes'
>

// The viewer has one renderer. Publish its actual format after drawing and
// keep the UI idle across frames when only the rebuild count changes.
export const lightingStats = shallowRef<Allocation>()
export function reportStorage(next: Allocation | undefined) {
  const last = lightingStats.value
  if (
    last?.bytes !== next?.bytes ||
    last?.targets !== next?.targets ||
    last?.diffuseFormat !== next?.diffuseFormat ||
    last?.diffuseBytes !== next?.diffuseBytes ||
    last?.skyBytes !== next?.skyBytes ||
    last?.densityBytes !== next?.densityBytes ||
    last?.boundsBytes !== next?.boundsBytes ||
    last?.noiseBytes !== next?.noiseBytes ||
    last?.widths[0] !== next?.widths[0] ||
    last?.widths[1] !== next?.widths[1] ||
    last?.floatSupported !== next?.floatSupported ||
    last?.atlas !== next?.atlas ||
    last?.atlasBytes !== next?.atlasBytes
  )
    lightingStats.value = next
}
