import type { AuthoredMeteor, MeteorValues } from './types'

export const meteorNameLimit = 48

// A name is shared display text. Only omission selects the automatic label.
export function meteorNameError(name: string) {
  if (Array.from(name).length > meteorNameLimit) return 'Use 48 characters or fewer.'
  if (
    name !== name.trim() ||
    !/[^\s\p{Default_Ignorable_Code_Point}]/u.test(name) ||
    /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\p{Bidi_Control}\uFEFF]/u.test(name)
  )
    return 'Use a visible, single-line name without control characters.'
  return ''
}

export function copyName(name: string, others: readonly AuthoredMeteor[]) {
  const used = new Set(others.map((event) => event.name))
  for (let i = 1; ; i++) {
    const suffix = i === 1 ? ' copy' : ' copy ' + i
    const stem = Array.from(name)
      .slice(0, meteorNameLimit - suffix.length)
      .join('')
      .trimEnd()
    const candidate = stem + suffix
    if (!used.has(candidate)) return candidate
  }
}

// V1 and v2 remain closed. V3 always has a name, with or without placement.
export function definitionVersion({ name, placement }: Pick<MeteorValues, 'name' | 'placement'>) {
  return name !== undefined ? 3 : placement ? 2 : 1
}

export function withName(event: AuthoredMeteor, name: string): AuthoredMeteor {
  const { name: _name, ...fields } = event
  const values = name ? { ...fields, name } : fields
  return { ...values, version: definitionVersion(values) }
}
