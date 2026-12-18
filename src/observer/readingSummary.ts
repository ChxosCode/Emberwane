import { unitName } from './controlSemantics'

export type ReadingRow = readonly [label: string, value: string]

/** A snapshot contains strings only. No reactive solution, chart or worker
 * references may outlive the instant that the user requested. */
export interface ReadingSection {
  readonly title: string
  readonly summary: string
  readonly rows: readonly ReadingRow[]
}

export interface SnapshotReader {
  readSnapshot(): readonly ReadingSection[]
}

export interface ViewSnapshot {
  readonly stamp: string
  readonly status: string
  readonly sections: readonly ReadingSection[]
  readonly context: readonly ReadingRow[]
}

const symbols: Readonly<Record<string, string>> = {
  Na: 'sodium',
  Mg: 'magnesium',
  Fe: 'iron',
  'Na/Mg': 'sodium to magnesium',
  'Fe/Mg': 'iron to magnesium',
  AZ: 'azimuth',
  ALT: 'altitude',
}

// Expand compact tokens without parsing a display value back to a floating
// point number. Significant trailing zeros and the sign of a margin matter.
export function spokenMeasurement(text: string): string {
  if (text === '—') return 'Unavailable'
  return text
    .replace(
      /(^|[\s(])([+−-])(?=\d)/g,
      (_, prefix, sign) => prefix + (sign === '+' ? 'positive ' : 'negative '),
    )
    .replace(
      /(\d)e([+−-]?)(\d+)\b/g,
      (_, digit, sign, exponent) =>
        digit +
        ' times ten to the power of ' +
        (sign && sign !== '+' ? 'negative ' : '') +
        exponent,
    )
    .replace(/(^|[\s(])<(?=\d)/g, '$1less than ')
    .replace(/(^|[\s(])>(?=\d)/g, '$1greater than ')
    .replace(/(\d)([°%×])/g, '$1 $2')
    .replace(
      /(^|[\s(])([a-zA-Zµ°%×]+(?:[·/][a-zA-Zµ]+[²³]?)?)(?=$|[\s),.])/g,
      (_, prefix, token: string) =>
        prefix + (Object.hasOwn(symbols, token) ? symbols[token] : unitName(token)),
    )
}
