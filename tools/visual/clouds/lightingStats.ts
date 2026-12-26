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
  | 'dimensions'
  | 'widths'
  | 'noiseBytes'
  | 'historyBytes'
  | 'historyStatus'
  | 'historyUsed'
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
    last?.historyBytes !== next?.historyBytes ||
    last?.historyStatus[0] !== next?.historyStatus[0] ||
    last?.historyStatus[1] !== next?.historyStatus[1] ||
    last?.historyUsed[0] !== next?.historyUsed[0] ||
    last?.historyUsed[1] !== next?.historyUsed[1] ||
    last?.dimensions[0]?.[0] !== next?.dimensions[0]?.[0] ||
    last?.dimensions[0]?.[1] !== next?.dimensions[0]?.[1] ||
    last?.dimensions[1]?.[0] !== next?.dimensions[1]?.[0] ||
    last?.dimensions[1]?.[1] !== next?.dimensions[1]?.[1] ||
    last?.widths[0] !== next?.widths[0] ||
    last?.widths[1] !== next?.widths[1] ||
    last?.floatSupported !== next?.floatSupported ||
    last?.atlas !== next?.atlas ||
    last?.atlasBytes !== next?.atlasBytes
  )
    lightingStats.value = next
}
