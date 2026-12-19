import { crc32, deflateSync } from 'node:zlib'

// The white silhouette has three identical color channels. PNG color type 4
// preserves that shade and every alpha byte, including antialiased edges.
export function maskPng(width, height, rgba) {
  if (rgba.length !== 4 * width * height) throw Error('Incomplete landscape mask')
  function chunk(type, data) {
    const bytes = Buffer.alloc(12 + data.length)
    bytes.writeUInt32BE(data.length)
    bytes.write(type, 4)
    data.copy(bytes, 8)
    bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4)
    return bytes
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 4
  const rows = Buffer.alloc((2 * width + 1) * height)
  for (let y = 0; y < height; y++) {
    let dest = y * (2 * width + 1) + 1 // Leave filter 0 at the start of each row.
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (rgba[i] !== rgba[i + 1] || rgba[i] !== rgba[i + 2]) throw Error('Expected grayscale mask')
      rows[dest++] = rgba[i]
      rows[dest++] = rgba[i + 3]
    }
  }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
