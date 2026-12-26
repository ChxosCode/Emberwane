import type { Settings } from './weather.ts'

export const artNames = {
  'original-b': 'Original B',
  current: 'Current',
  revived: 'Revived',
  evolved: 'Evolved',
} as const
export type Art = keyof typeof artNames

export interface ArtSettings {
  art: Art
  artOther: Art
  artSplit: boolean
}

export function artDefaults(previous?: Settings): ArtSettings {
  return {
    art: previous?.art ?? 'original-b',
    artOther: previous?.artOther ?? 'evolved',
    artSplit: false,
  }
}

// Changing the comparison must not rewrite the weather, placement history,
// presentation time or camera. Only one kind of split is active at a time.
export function selectArt(s: Settings, next: Art, right = false) {
  const key = right ? 'artOther' : 'art'
  const other = right ? 'art' : 'artOther'
  if (s[other] === next) s[other] = s[key]
  s[key] = next
  s.method = 'B'
  s.profileView = 'final'
  s.split = false
}

export function compareArt(s: Settings, enabled: boolean) {
  if (enabled) selectArt(s, s.art)
  s.artSplit = enabled
}
