import { expect, it } from 'vitest'
import { parseReference } from './parseReference'

// Synthetic LEcat5-format rows with nested catalog and Saros links.
const prefix = '<a href="plot">09999</a>  2012 Feb 29  01:02:03  67  -74  <a href="saros">123</a> '
it('keeps TD civil fields, removes subtype suffixes and handles absent phases', () => {
  const input = [
    '<pre>Cat Num   Calendar   Greatest',
    prefix.replace('2012', '1896') + 'N -t 1.2 0.5 -0.4 100.0 - - 12N 22E',
    prefix + 'Nx -a 1.2 1.1 -0.001 289.5 &minus; - 12N 22E',
    prefix.replace('2012', '2008') + 'P -h 0.9 1.1 0.3 300.0 120.7 - 12N 22E',
    prefix.replace('2012', '2004') + 'T+ a- 0.1 2.1 1.4 325.1 202.5 61.3 12N 22E</pre>',
  ].join('\r\n')
  expect(parseReference(input)).toEqual([
    [Date.UTC(2012, 1, 29, 1, 2, 3), 'N', 289.5, 0, 0],
    [Date.UTC(2008, 1, 29, 1, 2, 3), 'P', 300, 120.7, 0],
    [Date.UTC(2004, 1, 29, 1, 2, 3), 'T', 325.1, 202.5, 61.3],
  ])
})
it('rejects shifted columns, missing phases and bad times', () => {
  const total = prefix + 'T a- 0.1 2.1 1.4 325.1 202.5 61.3 12N 22E'
  for (const invalid of [
    total.replace('61.3', '-'),
    total.replace('01:02', '01:86'),
    total.replace('2012', '2011'),
    total.replace('T a-', 'T'),
  ]) {
    expect(() => parseReference(invalid)).toThrow(/09999/)
  }
})
