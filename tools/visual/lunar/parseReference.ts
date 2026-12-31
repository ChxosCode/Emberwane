// Read only the numeric comparison fields of NASA's LEcat5 preformatted
// rows. Store the calendar fields on a uniform TD axis, with no UTC or
// timezone conversion. The local verifier never executes HTML or follows links.
const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
export type Reference = [
  td: number,
  kind: string,
  penumbral: number,
  partial: number,
  total: number,
]

export function parseReference(html: string): Reference[] {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(?:nbsp|#160);/gi, ' ')
    .replace(/&(?:minus|#8722);|−/gi, '-')
  const rows: Reference[] = []
  for (const line of text.split(/[\n\r]+/)) {
    const fields = line.trim().split(/\s+/)
    const year = Number(fields[1])
    if (!/^\d{5}$/.test(fields[0]!) || !(year >= 1900 && year <= 2100)) continue
    const invalid = () => new Error('Invalid LEcat5 row ' + fields[0])
    const month = months.indexOf(fields[2]!)
    const day = Number(fields[3])
    const clock = fields[4] ?? ''
    const kind = fields[8]?.[0]
    if (
      month < 0 ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(clock) ||
      !kind ||
      !['N', 'P', 'T'].includes(kind)
    )
      throw invalid()
    const td = Date.UTC(year, month, day, ...clock.split(':').map(Number))
    if (new Date(td).getUTCDate() !== day) throw invalid()
    function duration(index: number, present: boolean) {
      const value = fields[index]
      if (!present && value === '-') return 0
      if (!present || !value || !Number.isFinite(Number(value)) || Number(value) <= 0)
        throw invalid()
      return Number(value)
    }
    rows.push([
      td,
      kind,
      duration(13, true),
      duration(14, kind !== 'N'),
      duration(15, kind === 'T'),
    ])
  }
  return rows
}
