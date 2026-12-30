// Tests and CPU diagnostics only. Decode just the independent alpha channel
// from our trusted 8-bit non-interlaced PNGs, with no browser dependency.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { clearHorizon, terrainFromAlpha } from './obstruction'
import { landscapes, type LandscapeId } from './registry'

function paeth(left: number, above: number, corner: number) {
  const x = Math.abs(above - corner),
    y = Math.abs(left - corner),
    z = Math.abs(left + above - 2 * corner)
  if (x <= y && x <= z) return left
  return y <= z ? above : corner
}

// The original warped silhouette is an independent regression fixture for
// known sub-millisecond openings. It is never a selectable landscape.
const archived = {
  mask: {
    width: 2172,
    height: 724,
    sha256: '7ca9e6de8cfff8def8dade3643d8783dce2c50b479df1edad3fbaba607412228',
  },
  projection: 'valley',
  centerAzimuthDeg: 0,
  obstructionRevision: 1,
} as const

export function maskFixture(id: LandscapeId | 'valley-v1') {
  if (id === 'open-sky') return clearHorizon
  const { mask, projection, centerAzimuthDeg, obstructionRevision } =
    id === 'valley-v1' ? archived : landscapes[id]
  const png = readFileSync(
    id === 'valley-v1'
      ? 'src/landscapes/fixtures/ridgeline-v1.png'
      : 'src/assets/' + landscapes[id].mask.file,
  )
  if (createHash('sha256').update(png).digest('hex') !== mask.sha256)
    throw new Error(`Unexpected mask for ${id} obstruction revision ${obstructionRevision}`)
  const width = png.readUInt32BE(16),
    height = png.readUInt32BE(20)
  if (width !== mask.width || height !== mask.height) throw new Error('Incorrect mask dimensions')
  const channels = png[25] === 6 ? 4 : png[25] === 4 ? 2 : 0
  if (png.toString('ascii', 1, 4) !== 'PNG' || png[24] !== 8 || !channels || png[28] !== 0)
    throw new Error('Expected an 8-bit PNG with alpha')
  const data: Buffer[] = []
  for (let i = 8; i < png.length;) {
    const size = png.readUInt32BE(i)
    if (png.toString('ascii', i + 4, i + 8) === 'IDAT') data.push(png.subarray(i + 8, i + 8 + size))
    i += 12 + size
  }
  const scan = inflateSync(Buffer.concat(data))
  const alpha = new Uint8Array(width * height)
  const stride = width * channels + 1
  if (scan.length !== stride * height) throw new Error('Invalid scanline length')
  for (let y = 0; y < height; y++) {
    const filter = scan[y * stride]!
    if (filter > 4) throw new Error('Invalid scanline predictor')
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const left = x ? alpha[i - 1]! : 0
      const above = y ? alpha[i - width]! : 0
      const corner = x && y ? alpha[i - width - 1]! : 0
      const prediction =
        filter === 4
          ? paeth(left, above, corner)
          : filter === 3
            ? (left + above) >>> 1
            : filter === 2
              ? above
              : filter === 1
                ? left
                : 0
      alpha[i] = scan[y * stride + (x + 1) * channels]! + prediction
    }
  }
  return terrainFromAlpha(width, height, alpha, projection, centerAzimuthDeg)
}
