import type { FieldDrawing, Point } from './geometry'

// Static hand-designed charts. All widths, bends, relative intensities and
// colors here are illustration choices. Nothing in src/ consumes this module.
export function draw({ field, stars }: { field: FieldDrawing; stars: Point[] }) {
  const { id, camera, head, tangent, sun, away, degrees } = field
  const neo = id[0] === 'N',
    hale = id[0] === 'H',
    fan = id[0] === 'M',
    coast = id === 'M1' || id === 'M2'
  const W = 1600,
    H = 1000
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const pic = ctx.createImageData(W, H)
  const deg = Math.PI / 180,
    f = H / (2 * tangent)
  const mix = (a: number, b: number, t: number) => a + (b - a) * t
  const sat = (t: number) => Math.min(1, Math.max(0, t))
  const fade = (v: number) => {
    const t = sat(v)
    return t * t * (3 - 2 * t)
  }
  const sq = (x: number) => x * x
  const bell = (d: number) => Math.exp(-0.5 * d * d)
  let seed = 4532
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const noise = Float32Array.from({ length: 65536 }, () => random() - 0.5)
  function at(x: number, y: number) {
    return noise[((y & 255) << 8) | (x & 255)]!
  }
  function grain(x: number, y: number) {
    const l = Math.floor(x),
      s = Math.floor(y),
      u = fade(x - l),
      v = fade(y - s)
    return mix(mix(at(l, s), at(l + 1, s), u), mix(at(l, s + 1), at(l + 1, s + 1), u), v)
  }
  function hills(x: number, y: number) {
    return (
      grain(x, y) +
      0.45 * grain(x * 2.35, y) +
      0.21 * grain(x * 5.8, y) +
      0.09 * grain(x * 13.1, y) +
      0.035 * grain(x * 36, y)
    )
  }
  // Altitude-zero horizon. Distant relief, foreground and haze are invented.
  const ridge = (az: number) =>
    coast
      ? 0
      : neo
        ? 0.38 + 0.28 * hills(az * 0.32, 2)
        : hale
          ? 2.12 + 1.48 * hills(az * 0.16, 4)
          : 0.45 + 0.49 * hills(az * 0.34, 5)
  const relief = (az: number) =>
    coast
      ? 0
      : ridge((az + 360) % 360) +
        (neo ? 0.15 : 0.7) +
        0.55 * hills(az * 0.25, 10) +
        0.4 * Math.abs(hills(az * 0.55, 6))
  const twilight = fade((sun.altitudeDeg + 19) / 13)
  const tint = fade((sun.altitudeDeg + 23) / 17)
  // Strength and radial falloff (degrees), chosen by eye. A curved spine's
  // traced length can exceed the angle between its endpoints.
  const [light, length] = (
    {
      N1: [0.61, 1.6],
      N2: [0.72, 6],
      N3: [0.35, 10],
      N4: [1, 10],
      H1: [1, 13],
      H2: [1, 13],
      M1: [1.1, 10],
      M2: [1.16, 30],
      M3: [0.9, 18],
      M4: [1.06, 18],
    } as const
  )[id]
  const resolution = 1 / (f * deg)
  const noiseGain = degrees === 12 ? 1.6 : 1
  // In angular space, trace two different brightness distributions around
  // the anti-solar direction. Offset in degrees clockwise from the local up.
  function dustLight(r: number, a: number) {
    if (r > length * 1.45) return 0
    const t = r / length
    const bend = neo
      ? id === 'N1'
        ? 6
        : 5 + 10 * t
      : hale
        ? 18 + 11 * t
        : 23 + 55 * fade(t * 1.17)
    const angle = (a - bend) * deg
    if (Math.abs(angle) > 1.5) return 0
    const normal = r * Math.sin(angle)
    const width = (neo ? 0.052 : hale ? 0.084 : 0.115) + r * (neo ? 0.068 : hale ? 0.079 : 0.124)
    const u = normal / width
    const plume = bell(u * 0.94)
    const tip = fade((1.19 - t) / 0.58)
    if (fan) {
      // Ragged rays crossing the fan, with irregular dark lanes. They belong
      // to the dust, independent of the much less conspicuous plasma branch.
      const bands = r * Math.sin((a - 6) * deg) + 0.17 * grain(r * 0.21, normal * 0.09)
      const stria =
        0.55 * grain(bands * 0.91, 3) + 0.26 * grain(bands * 3.1, 5) + 0.12 * grain(bands * 9.3, 4)
      const broad = bell((u + 0.64) * 0.52)
      const flutes =
        fade(t * 4.7) * Math.max(0, 0.39 + 1.3 * stria + 0.13 * grain(normal * 0.45, r * 0.21))
      const fringe = bell((u - 0.75) * 3) * 0.26 + bell((u - 0.36) * 4) * 0.16
      return (
        (plume * 0.62 + fringe + broad * flutes + bell(u * 4) * 0.085) *
        (0.27 + 0.73 * Math.exp(-4 * t)) *
        tip
      )
    }
    const streams = 0.52 * bell((u + 0.5) * 1.24) + 0.4 * bell((u - 0.83) * 1.97)
    const texture = grain(r * 0.39, normal * 4) * 0.085 + grain(t * 3, u * 14) * 0.04
    return (
      (Math.max(0, plume * 0.34 + streams + texture * plume + bell(u * 0.56) * 0.095) *
        tip *
        (0.16 + 0.84 * Math.exp(-3.8 * t))) /
      (1 + 0.28 * Math.max(u, 0))
    )
  }
  function gasLight(r: number, a: number) {
    if (r > 22 || Math.abs(a) > 54) return 0
    const limit = neo ? 16 : hale ? 15 : 11
    const width = 0.038 + 0.022 * r
    const offset = r * Math.sin(a * deg)
    const s = (offset - 0.11 * width * Math.sin(2.4 * r) - 0.5 * width * grain(0.75 * r, 2)) / width
    const knot = 0.81 + 0.38 * grain(1.25 * r, 1) + 0.16 * grain(3 * r, s * 0.26)
    const streams =
      0.28 * bell(s * 0.52) +
      0.42 * bell(2.5 * s) +
      0.21 * bell((s + 0.94 + 0.46 * Math.cos(r)) * 4) +
      0.18 * bell((s - 1.6 - 0.3 * Math.sin(2 * r)) * 4)
    return knot * streams * Math.exp((-1.7 * r) / limit) * fade((1.2 - r / limit) * 2.6)
  }
  const duskHue = neo ? 1 : hale ? 0.25 : 0.85
  const cone = (v: { x: number; y: number; z: number }, x: number, y: number, z: number) =>
    v.x * x + v.y * y + v.z * z
  for (let j = 0; j < H; j++) {
    const v = (H / 2 - j - 0.5) / f
    for (let i = 0; i < W; i++) {
      const u = (i + 0.5 - W / 2) / f
      const x = camera.axis.x + u * camera.right.x + v * camera.up.x
      const y = camera.axis.y + u * camera.right.y + v * camera.up.y
      const z = camera.axis.z + v * camera.up.z
      const az = Math.atan2(x, y) / deg
      const h = Math.atan2(z, Math.sqrt(x * x + y * y)) / deg
      const d = Math.abs(((az - sun.azimuthDeg + 540) % 360) - 180)
      const sky = Math.max(0, h)
      const horizon = ridge((az + 360) % 360)
      const sunward = 0.34 + 0.66 * bell(d / 32)
      const g = grain(az * 0.18, sky * 0.61) + 0.42 * grain(az * 0.4, sky * 1.4)
      const mottling = grain(az * 0.13, sky * 0.12) + 0.42 * grain(az * 0.23, sky * 0.53) + 0.1 * g
      const haze = Math.exp(-sky / 8)
      const glow = bell(sky / (3.6 + 3 * twilight)) * sunward * tint * duskHue * (1 + 0.058 * g)
      const red = bell((sky - 2.6) / 8) * tint * sunward
      const upper = twilight * (0.44 + 0.56 * sunward) * Math.exp(-sky / 24)
      const mist = 1 + 0.085 * mottling
      let R = 7 + 12 * haze + 176 * glow + 42 * red + 21 * upper
      let G = 13 + 17 * haze + 85 * glow + 19 * red + 64 * upper
      let B = 26 + 20 * haze + 6 * glow + 17 * red + 110 * upper - 41 * glow * glow
      const sx = cone(head.right, x, y, z),
        sy = cone(head.up, x, y, z)
      const radius = Math.atan2(Math.sqrt(sx * sx + sy * sy), cone(head.axis, x, y, z)) / deg
      const angle = ((Math.atan2(sx, sy) / deg - away + 540) % 360) - 180
      const air = 0.47 + 0.53 * fade(sky / 5)
      const skyline = relief(az)
      if (h > skyline && radius < 45) {
        const dust = dustLight(radius, angle) * light * air * (fan ? 138 : hale ? 149 : 124)
        const ion =
          gasLight(radius, angle) * light * air * (hale ? 114 : fan ? 10 : id === 'N1' ? 0 : 40)
        const inner = neo ? 0.071 : hale ? 0.135 : 0.1
        const coma = light * (150 / (1 + sq(radius / inner)) + 27 * bell(radius / (inner * 3.6)))
        const center = bell(radius / Math.max(0.024, resolution * 0.86)) * 210
        const mottled = dust * (1 + 0.11 * mottling)
        R += mottled + coma * 0.95 + center + ion * 0.24
        G += mottled * 0.91 + coma + center + ion * 0.64
        B += mottled * 0.75 + coma * 0.88 + center + ion
      }
      if (h < skyline && !coast) {
        R = R * 0.45
        G = G * 0.48
        B = B * 0.57
      }
      if (h <= horizon) {
        const low = fade(1 + (h - horizon) / (coast ? 6 : 1.25))
        const wave = coast ? 0.83 * grain(az * 0.7, h * 12) + 0.36 * grain(az * 3, h * 27) : 0
        const fall = coast
          ? 0.12 + 0.21 * low + 0.19 * wave
          : 0.13 + 0.22 * low + 0.1 * hills(az * 0.21, 4)
        R = 2 + fall * R
        G = 4 + fall * G
        B = 7 + fall * B
        if (!coast && h < horizon - 1.1 - 0.8 * hills(az * 0.47, 10)) {
          R = 3
          G = 5
          B = 8
        }
      }
      const k = 4 * (j * W + i)
      const speck = (random() + random() - 1) * 2.55 * noiseGain
      pic.data[k] = R * mist + speck
      pic.data[k + 1] = G * mist + speck
      pic.data[k + 2] = B * mist + speck
      pic.data[k + 3] = 255
    }
  }
  ctx.putImageData(pic, 0, 0)
  ctx.globalCompositeOperation = 'screen'
  function glowPoint(x: number, y: number, width: number, rgb: string, amount: number) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, width)
    g.addColorStop(0, 'rgba(' + rgb + ',' + amount + ')')
    g.addColorStop(0.22, 'rgba(' + rgb + ',' + amount * 0.51 + ')')
    g.addColorStop(0.5, 'rgba(' + rgb + ',' + amount * 0.14 + ')')
    g.addColorStop(1, 'rgba(' + rgb + ',0)')
    ctx.fillStyle = g
    ctx.fillRect(x - width, y - width, 2 * width, 2 * width)
  }
  for (const star of stars) {
    const x = star.u * W,
      y = star.v * H
    const h = star.altitudeDeg
    if (h <= relief(star.azimuthDeg > 180 ? star.azimuthDeg - 360 : star.azimuthDeg)) continue
    const m = star.magnitude + 0.12 + twilight * 2.6 + 1.4 * Math.exp(-h / 9)
    const bright = Math.min(1, Math.pow(1.8, 2 - m))
    const color =
      star.color < 0.18 ? '188,212,255' : star.color > 0.97 ? '255,212,159' : '238,242,255'
    const size = 1.62 + Math.max(0, 6 - m) * 0.37
    glowPoint(x, y, size, color, Math.min(1, 0.17 + 2.2 * bright))
    if (m < 4.5) glowPoint(x, y, size * 4, color, bright * 0.32)
  }
  ctx.globalCompositeOperation = 'source-over'
  return canvas.toDataURL('image/webp', 0.96)
}
