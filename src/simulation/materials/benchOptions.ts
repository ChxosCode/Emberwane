import { materialProfiles, profileKey, type MaterialProfileId } from './index'

/** Use the same assignment in the regional search and each subsequent solve. */
export function materialOptions(args: readonly string[]) {
  const profile = (args.find((a) => a.startsWith('--profile='))?.slice('--profile='.length) ??
    'reference') as MaterialProfileId
  if (!Object.hasOwn(materialProfiles, profile))
    throw new RangeError('Choose reference, variable or mixture')
  const draw =
    args.find((a) => a.startsWith('--realization='))?.slice('--realization='.length) ?? '0'
  const realization = Number(draw)
  if (!draw.trim() || !Number.isSafeInteger(realization) || realization < 0)
    throw new RangeError('Choose a nonnegative integer realization')
  return { profile, realization, key: profileKey(profile) }
}
