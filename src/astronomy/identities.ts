import data from '../assets/constellation-figures.json'
import names from '../assets/stellar-identities.csv?raw'
import { constellationOf, type ConstellationRegion } from './constellations'
import { equatorialToEci } from './frames'
import type { Equatorial } from './radiant'
import { add, magnitude, type Vec3 } from './vector'

export interface StarInput extends Equatorial {
  readonly hip: number
  readonly magnitude: number
  readonly bv: number | null
}

export interface FigureVertex extends Equatorial {
  readonly hip: number
  readonly direction: Vec3
  /** Null only for the two guide-only vertices fainter than +6.5. */
  readonly index: number | null
}

export interface StarIdentity extends StarInput, FigureVertex {
  readonly kind: 'star'
  readonly index: number
  readonly code: string
  readonly name: string
  readonly proper: string | null
  readonly designation: string | null
}

export interface Figure extends ConstellationRegion {
  readonly kind: 'constellation'
  readonly genitive: string
  readonly direction: Vec3
  readonly vertices: readonly FigureVertex[]
  readonly lines: readonly (readonly FigureVertex[])[]
}

type Match = StarIdentity | Figure

export interface SkyIdentities {
  readonly stars: readonly StarIdentity[]
  readonly byHip: ReadonlyMap<number, StarIdentity>
  readonly figures: readonly Figure[]
  readonly byCode: ReadonlyMap<string, Figure>
  search(query: string, limit?: number): Match[]
}

const greek: Record<string, string> = {
  α: 'alpha',
  β: 'beta',
  γ: 'gamma',
  δ: 'delta',
  ε: 'epsilon',
  ζ: 'zeta',
  η: 'eta',
  θ: 'theta',
  ι: 'iota',
  κ: 'kappa',
  λ: 'lambda',
  μ: 'mu',
  ν: 'nu',
  ξ: 'xi',
  ο: 'omicron',
  π: 'pi',
  ρ: 'rho',
  σ: 'sigma',
  τ: 'tau',
  υ: 'upsilon',
  φ: 'phi',
  χ: 'chi',
  ψ: 'psi',
  ω: 'omega',
}
const letters = new Map(Object.entries(greek).map(([symbol, full]) => [full.slice(0, 3), symbol]))
const regions = new Map(data.figures.map((f) => [f.code, f]))

/** Compact key shared by the local finder and moving sky objects. */
export function normalizeName(text: string): string {
  return text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[α-ω]/g, (c) => greek[c] ?? c)
    .replace(/[^a-z0-9]/g, '')
}

interface Metadata {
  code: string
  bayer: string
  flamsteed: string
  proper: string | null
}

function readNames() {
  const meta = new Map<number, Metadata>()
  for (const line of names.split(/\r?\n/)) {
    if (!line || line.startsWith('#') || line.startsWith('hip,')) continue
    const [id, code, bayer, flamsteed, proper] = line.split(',')
    if (
      !id ||
      !code ||
      !regions.has(code) ||
      bayer === undefined ||
      flamsteed === undefined ||
      proper === undefined
    )
      throw new Error('Invalid stellar identity')
    meta.set(Number(id), { code, bayer, flamsteed, proper: proper || null })
  }
  return meta
}

function greekLetter(bayer: string) {
  const [base = '', number] = bayer.toLowerCase().split('-')
  const symbol = letters.get(base)
  if (!symbol) throw new Error('Unknown Bayer designation')
  return symbol + (number ? '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(number)] : '')
}

function identity(star: StarInput, index: number, meta?: Metadata): StarIdentity {
  const code = meta?.code ?? constellationOf(star).code
  const proper = meta?.proper ?? null
  const prefix = meta?.bayer ? greekLetter(meta.bayer) : meta?.flamsteed
  const designation = prefix ? prefix + ' ' + regions.get(code)!.genitive : null
  return {
    ...star,
    kind: 'star',
    index,
    code,
    proper,
    designation,
    name: proper ?? designation ?? 'HIP ' + star.hip,
    direction: equatorialToEci(star),
  }
}

function buildFigures(stars: readonly StarIdentity[]): Figure[] {
  const points = new Map<number, FigureVertex>(stars.map((star) => [star.hip, star]))
  for (const anchor of data.anchors) {
    if (!points.has(anchor.hip))
      points.set(anchor.hip, { ...anchor, index: null, direction: equatorialToEci(anchor) })
  }
  const figures: Figure[] = []
  for (const { code, name, genitive, lines: sequences } of data.figures) {
    const ids = [...new Set(sequences.flat())]
    // A partial catalog cannot support these edges. Never join across a gap.
    if (!ids.every((id) => points.has(id))) continue
    const vertices = ids.map((id) => points.get(id)!)
    const lines = sequences.map((seq) => seq.map((id) => points.get(id)!))
    const sum = vertices.reduce((v, p) => add(v, p.direction), { x: 0, y: 0, z: 0 })
    const length = magnitude(sum)
    const direction = { x: sum.x / length, y: sum.y / length, z: sum.z / length }
    figures.push({ kind: 'constellation', code, name, genitive, direction, vertices, lines })
  }
  return figures
}

// Asterisms here lead to the containing figure. They never replace an
// official region or introduce another set of strokes.
const aliases: Record<string, string[]> = {
  UMa: ['Big Dipper', 'Great Bear', 'Plough'],
  UMi: ['Little Dipper', 'Little Bear'],
  Ori: ["Orion's Belt", 'Orion Belt'],
  Cru: ['Southern Cross'],
  Sco: ['Scorpio'],
}

function searchIndex(
  stars: readonly StarIdentity[],
  figures: readonly Figure[],
  meta: ReadonlyMap<number, Metadata>,
) {
  const index: { target: Match; keys: string[] }[] = []
  for (const target of figures) {
    index.push({
      target,
      keys: [target.code, target.name, target.genitive, ...(aliases[target.code] ?? [])].map(
        normalizeName,
      ),
    })
  }
  for (const target of stars) {
    const hip = String(target.hip)
    const keys = ['hip' + hip, hip]
    if (target.proper) keys.push(normalizeName(target.proper))
    if (target.hip === 11767) keys.push('northstar', 'polestar')
    const info = meta.get(target.hip)
    if (info && (info.bayer || info.flamsteed)) {
      const { name, genitive } = regions.get(target.code)!
      const suffixes = new Set([target.code, name, genitive].map(normalizeName))
      const prefixes = new Set<string>()
      if (info.flamsteed) prefixes.add(info.flamsteed)
      if (info.bayer) {
        const full = normalizeName(greekLetter(info.bayer))
        prefixes.add(full)
        prefixes.add(normalizeName(info.bayer))
        prefixes.add(normalizeName(info.bayer).replace(/\d+$/, ''))
        // An unspecified component, e.g. alpha Centauri, can match several stars.
        prefixes.add(full.replace(/\d+$/, ''))
      }
      for (const prefix of prefixes) for (const suffix of suffixes) keys.push(prefix + suffix)
    }
    index.push({ target, keys })
  }
  return index
}

/** Build once per catalog. Name lookup never reads atmospheric, camera
 * or visibility state and never changes the ordering of the stellar buffer. */
export function createIdentities(catalog: readonly StarInput[]): SkyIdentities {
  const meta = readNames()
  const stars = catalog.map((star, index) => identity(star, index, meta.get(star.hip)))
  const byHip = new Map(stars.map((s) => [s.hip, s]))
  const figures = buildFigures(stars)
  const byCode = new Map(figures.map((f) => [f.code, f]))
  let index: ReturnType<typeof searchIndex> | undefined
  function search(query: string, limit = 24): Match[] {
    const key = normalizeName(query).replace(/^(hip)?0+(?=\d)/, '$1')
    if (!key || limit <= 0) return []
    index ??= searchIndex(stars, figures, meta)
    const hits: { target: Match; rank: number }[] = []
    for (const { target, keys } of index) {
      let rank = Infinity
      for (const alias of keys) {
        if (alias === key) {
          rank = 0
          break
        }
        if (alias.startsWith(key)) rank = 1
        else if (key.length >= 3 && rank > 2 && alias.includes(key)) rank = 2
      }
      if (rank !== Infinity) hits.push({ target, rank })
    }
    hits.sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank
      if (a.target.kind === 'constellation') return b.target.kind === 'star' ? -1 : 0
      if (b.target.kind === 'constellation') return 1
      return a.target.magnitude - b.target.magnitude || a.target.hip - b.target.hip
    })
    return hits.slice(0, limit).map((m) => m.target)
  }
  return { stars, byHip, figures, byCode, search }
}
