/** The loose things on the street: what they weigh, how they look, and where they stand before anyone has touched them. */
import type { BufferGeometry } from 'three'
import type { City } from '../city/data'
import { seeded } from '../city/buildings'
import { HEROES } from '../shared/format'
import { Mesher, hex } from '../city/mesher'
import { LAYER } from '../city/surfaces'
import { boundsOf } from '../player/bounds'
import { distance, inside, nearestOnSegment } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { Body } from './solver'
import type { Shape, V3 } from './solver'

export type KindName = 'crate' | 'carton' | 'cone' | 'bin' | 'ball' | 'can' | 'bottle'
export type Kind = {
  mass: number; shape: Shape; grip: number; bounce: number
  /** Square metres that catch the wind, and litres of water it pushes aside. */ sail: number; bulk: number
  /** What it is called on the button, or nothing if it is too heavy to lift. */ name?: string
  /** How far in front of the chest it is carried, and how high its middle is then. */ hold: [number, number]
  /** Goes in one hand, and is thrown with it. */ palm?: boolean
  /** The sound it makes when it hits something. */ sound: string
  build: (m: Mesher) => void
}
const box = (x: number, y: number, z: number): Shape => ({ kind: 'box', h: [x, y, z] })

const crate = (m: Mesher) => {
  const RED = hex(0xa3342a), DARK = hex(0x4c1713), [x, y, z] = [0.22, 0.13, 0.16], T = 0.014
  m.box([0, -y, 0], [1, 0], [x * 2, 0.012, z * 2], RED, 'fblrtu')
  for (const s of [-1, 1]) {
    m.box([0, -y, s * (z - T / 2)], [1, 0], [x * 2, y * 2, T], RED, 'fblrt')
    m.box([s * (x - T / 2), -y, 0], [1, 0], [T, y * 2, z * 2], RED, 'fblrt')
    // The gaps between the slats, just proud of each side.
    for (const low of [-0.08, -0.01]) {
      m.box([0, low, s * (z + 0.001)], [1, 0], [x * 1.7, 0.032, 0.002], DARK, 'fb')
      m.box([s * (x + 0.001), low, 0], [1, 0], [0.002, 0.032, z * 1.6], DARK, 'lr')
    }
    m.box([s * (x + 0.001), 0.06, 0], [1, 0], [0.002, 0.032, 0.11], DARK, 'lr')
  }
}
const carton = (m: Mesher) => {
  const CARD = hex(0x9c7747), TAPE = hex(0xb99b6a), INK = hex(0x5c4426), [x, y, z] = [0.2, 0.15, 0.15]
  m.box([0, -y, 0], [1, 0], [x * 2, y * 2, z * 2], CARD, 'fblrtu')
  m.box([0, -y - 0.001, 0], [1, 0], [x * 2 + 0.004, y * 2 + 0.002, 0.05], TAPE, 'lrtu')
  for (const s of [-1, 1]) m.box([0.08, -0.06, s * (z + 0.001)], [1, 0], [0.12, 0.07, 0.002], INK, 'fb')
}
/** Its weight is in the foot, so it balances low down. */
const CONE_UP = 0.13
const cone = (m: Mesher) => {
  const ORANGE = hex(0xe2541b), WHITE = hex(0xe9e6de), low = -0.35 + CONE_UP, r = (h: number) => 0.13 - 0.105 * h
  m.box([0, low, 0], [1, 0], [0.36, 0.035, 0.36], ORANGE, 'fblrtu')
  for (const [a, b, c] of [[0, 0.42, ORANGE], [0.42, 0.68, WHITE], [0.68, 1, ORANGE]] as const) m.column([0, low + 0.035 + a * 0.665, 0], r(a), r(b), (b - a) * 0.665, c, 12, b === 1)
}
const bin = (m: Mesher) => {
  const GREEN = hex(0x1c3a2a), LID = hex(0x142a1f), RUBBER = hex(0x161616), STEEL = hex(0x70767a)
  const ring = (y: number, x: number, z: number): V3[] => [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]], low = ring(-0.5, 0.25, 0.21), high = ring(0.42, 0.33, 0.28)
  for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; m.quad(low[i], low[k], high[k], high[i], GREEN) }
  m.quad(low[3], low[2], low[1], low[0], GREEN)
  m.box([0.01, 0.42, 0], [1, 0], [0.72, 0.05, 0.6], LID, 'fblrtu')
  m.box([0.02, 0.47, 0], [1, 0], [0.56, 0.025, 0.46], LID, 'fblrt')
  m.box([-0.38, 0.4, 0], [1, 0], [0.06, 0.035, 0.46], LID, 'fblrtu')
  for (const s of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, b = ((i + 1) / 12) * Math.PI * 2, at = (t: number, w: number): V3 => [-0.27 + Math.cos(t) * 0.1, -0.43 + Math.sin(t) * 0.1, s * (0.26 + w)]
      m.quad(at(a, 0.025), at(b, 0.025), at(b, -0.025), at(a, -0.025), RUBBER)
      m.face(s > 0 ? at(a, 0.025) : at(b, 0.025), s > 0 ? at(b, 0.025) : at(a, 0.025), [-0.27, -0.43, s * 0.285], i % 2 ? STEEL : RUBBER)
    }
  }
}
const ball = (m: Mesher) => {
  const g = (1 + Math.sqrt(5)) / 2, l = Math.hypot(1, g), spots = [[0, 1, g], [0, 1, -g], [0, -1, g], [0, -1, -g], [1, g, 0], [1, -g, 0], [-1, g, 0], [-1, -g, 0], [g, 0, 1], [g, 0, -1], [-g, 0, 1], [-g, 0, -1]].map((p) => p.map((v) => v / l))
  const WHITE = hex(0xe8e6df), BLACK = hex(0x17181a), ROWS = 14, ROUND = 22
  const at = (r: number, c: number): V3 => { const a = (r / ROWS) * Math.PI, b = (c / ROUND) * Math.PI * 2; return [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)] }
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < ROUND; c++) {
    const mid = at(r + 0.5, c + 0.5), dark = spots.some((s) => s[0] * mid[0] + s[1] * mid[1] + s[2] * mid[2] > 0.935), all = [at(r, c), at(r, c + 1), at(r + 1, c + 1), at(r + 1, c)]
    const i = all.map((p) => m.vertex(p.map((v) => v * 0.11) as V3, p, dark ? BLACK : WHITE, 0, 0, LAYER.plain))
    if (r) m.tri(i[0], i[1], i[2])
    if (r < ROWS - 1) m.tri(i[0], i[2], i[3])
  }
}
const can = (m: Mesher) => {
  const TIN = hex(0xb9bdc1), RED = hex(0x9d2f22)
  m.column([0, -0.06, 0], 0.029, 0.033, 0.008, TIN, 12, false, LAYER.gloss)
  m.column([0, -0.052, 0], 0.033, 0.033, 0.1, RED, 12, false, LAYER.gloss)
  m.column([0, 0.048, 0], 0.033, 0.027, 0.012, TIN, 12, true, LAYER.gloss)
}
const bottle = (m: Mesher) => {
  const PET = hex(0x9fbfae), LABEL = hex(0x2f6a8c), CAP = hex(0xd8d6cf)
  m.column([0, -0.15, 0], 0.044, 0.05, 0.02, PET, 10, false, LAYER.gloss)
  m.column([0, -0.13, 0], 0.05, 0.05, 0.07, PET, 10, false, LAYER.gloss)
  m.column([0, -0.06, 0], 0.0505, 0.0505, 0.09, LABEL, 10)
  m.column([0, 0.03, 0], 0.05, 0.016, 0.09, PET, 10, false, LAYER.gloss)
  m.column([0, 0.12, 0], 0.017, 0.017, 0.025, CAP, 8, true)
}

export const KINDS: Record<KindName, Kind> = {
  crate: { mass: 1.9, shape: box(0.22, 0.13, 0.16), grip: 0.45, bounce: 0.22, sail: 0.06, bulk: 6, name: 'crate', hold: [0.4, 1.02], sound: 'crate', build: crate },
  carton: { mass: 1.1, shape: box(0.2, 0.15, 0.15), grip: 0.55, bounce: 0.08, sail: 0.08, bulk: 9, name: 'box', hold: [0.38, 1.02], sound: 'carton', build: carton },
  cone: { mass: 2.4, shape: { kind: 'round', h: 0.35, r0: 0.15, r1: 0.03, up: CONE_UP }, grip: 0.7, bounce: 0.2, sail: 0.05, bulk: 4, name: 'cone', hold: [0.36, 0.95], sound: 'carton', build: cone },
  bin: { mass: 15, shape: box(0.31, 0.48, 0.27), grip: 0.4, bounce: 0.1, sail: 0.25, bulk: 60, hold: [0, 0], sound: 'bin', build: bin },
  ball: { mass: 0.43, shape: { kind: 'ball', r: 0.11 }, grip: 0.6, bounce: 0.68, sail: 0.022, bulk: 5.5, name: 'ball', hold: [0.34, 1.02], sound: 'ball', build: ball },
  can: { mass: 0.09, shape: { kind: 'round', h: 0.06, r0: 0.033, r1: 0.033 }, grip: 0.35, bounce: 0.35, sail: 0.008, bulk: 0.35, name: 'can', hold: [0.3, 1.05], palm: true, sound: 'can', build: can },
  bottle: { mass: 0.1, shape: { kind: 'round', h: 0.147, r0: 0.05, r1: 0.022 }, grip: 0.35, bounce: 0.3, sail: 0.025, bulk: 1.9, name: 'bottle', hold: [0.3, 1.05], palm: true, sound: 'carton', build: bottle },
}
export const NAMES = Object.keys(KINDS) as KindName[]
export const shapeOf = (kind: KindName): BufferGeometry => { const m = new Mesher(); KINDS[kind].build(m); return m.build() }
/** How far its middle is above the ground when it stands. */
export const standing = ({ shape }: Kind) => (shape.kind === 'box' ? shape.h[1] : shape.kind === 'ball' ? shape.r : shape.kind === 'round' ? shape.h - (shape.up ?? 0) : 0)

export function makeBody(kind: KindName) {
  const k = KINDS[kind], { mass, shape } = k, points: [number, number, number, number][] = []
  let turn: V3 = [1, 1, 1]
  if (shape.kind === 'box') {
    const [x, y, z] = shape.h, r = 0.015
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) points.push([a * (x - r), b * (y - r), c * (z - r), r])
    turn = [(mass / 3) * (y * y + z * z), (mass / 3) * (x * x + z * z), (mass / 3) * (x * x + y * y)]
  } else if (shape.kind === 'ball') { points.push([0, 0, 0, shape.r]); turn = [1, 1, 1].map(() => 0.6 * mass * shape.r ** 2) as V3 }
  else if (shape.kind === 'round') {
    const { h, r0, r1, up = 0 } = shape, r = Math.min(0.012, r1 / 2), n = kind === 'cone' ? 4 : 8
    for (let i = 0; i < n; i++) {
      const a = ((i + (n === 4 ? 0.5 : 0)) / n) * Math.PI * 2, wide = n === 4 ? 0.25 : r0
      points.push([Math.cos(a) * (wide - r), up - h + r, Math.sin(a) * (wide - r), r])
      if (n === 8) points.push([Math.cos(a) * (r1 - r), up + h - r, Math.sin(a) * (r1 - r), r])
    }
    if (n === 4) points.push([0, up + h - r1, 0, r1])
    const w = (r0 + r1) / 2
    turn = [(mass / 12) * (3 * w * w + 4 * h * h), (mass / 2) * w * w * (n === 4 ? 2 : 1), (mass / 12) * (3 * w * w + 4 * h * h)]
  }
  return new Body(mass, shape, points, turn, k.grip, k.bounce, k.sail, k.bulk)
}

export type Home = { kind: KindName; x: number; z: number; /** Metres above the ground, for things stacked on others. */ up: number; /** The way it is turned, in radians. */ turn: number }

/** Streets where things are left lying about. Not the ones round the mosques. */
const BUSY = ['Long Street', 'Church Street', 'Longmarket Street', 'Shortmarket Street', 'Castle Street', 'Hout Street', 'Greenmarket Square', 'Saint George’s Mall', "Saint George's Mall", 'Burg Street', 'Loop Street']
/** No rubbish within this many metres of a mosque. */
const CLEAN = 15, MOSQUES = ['palmMosque', 'auwal', 'shafee', 'noor']
export const byMosque = (city: City, p: Pt) => city.near.some(({ hero, ring }) => hero !== undefined && MOSQUES.includes(HEROES[hero]) && ring.some((a, i) => distance(p, nearestOnSegment(p, a, ring[(i + 1) % ring.length])) < CLEAN))
const MOST = 170
/** Metres of room each needs round its middle. */
export const SIZE: Record<KindName, number> = { crate: 0.3, carton: 0.27, cone: 0.26, bin: 0.42, ball: 0.12, can: 0.06, bottle: 0.08 }

/** The same places for everyone, whatever they have seen of the street so far. */
export function scatter(city: City): Home[] {
  const out: Home[] = [], r = seeded(61, 17), { fits } = boundsOf(city)
  const put = (kind: KindName, x: number, z: number, up = 0, turn = r() * Math.PI * 2) => {
    if (!city.away && byMosque(city, [x, z])) return false
    if (out.length >= MOST || (!up && (!fits(x, z, SIZE[kind]) || out.some((o) => distance([o.x, o.z], [x, z]) < SIZE[o.kind] + SIZE[kind] + 0.05)))) return false
    out.push({ kind, x, z, up, turn })
    return true
  }
  const stack = (x: number, z: number, turn: number) => { const h = KINDS.crate.shape as { h: V3 }, n = 2 + Math.floor(r() * 2); for (let i = 0; i < n; i++) if (!put('crate', x + (r() - 0.5) * 0.03 * i, z + (r() - 0.5) * 0.03 * i, i * h.h[1] * 2, turn + (r() - 0.5) * 0.12 * i)) return }
  if (city.away) {
    const { walk, beaches } = city.away.sands, sand = beaches.map((b) => ({ ring: b, x: b.map((p) => p[0]), z: b.map((p) => p[1]) }))
    for (const { ring, x, z } of sand) for (let i = 0, n = 0; i < 60 && n < 5; i++) {
      const p: Pt = [Math.min(...x) + r() * (Math.max(...x) - Math.min(...x)), Math.min(...z) + r() * (Math.max(...z) - Math.min(...z))]
      if (inside(p, ring) && city.away.within(...p) && put(n === 0 ? 'ball' : (['bottle', 'can', 'ball', 'crate'] as const)[n - 1], ...p)) n++
    }
    for (let i = 1; i < walk.length; i++) {
      const [a, b] = [walk[i - 1], walk[i]], long = distance(a, b), u: Pt = [(b[0] - a[0]) / long, (b[1] - a[1]) / long]
      for (let d = r() * 20; d < long; d += 17 + r() * 16) {
        const off = (r() - 0.5) * 9, x = a[0] + u[0] * d - u[1] * off, z = a[1] + u[1] * d + u[0] * off, roll = r()
        if (city.away.within(x, z)) put(roll < 0.3 ? 'can' : roll < 0.55 ? 'bottle' : roll < 0.78 ? 'ball' : 'cone', x, z)
      }
    }
    return out
  }
  // Round the market, where traders unpack.
  const { stalls } = city.props
  for (let i = 0; i < stalls.length; i += 15) {
    const x = stalls[i] / 10, z = stalls[i + 1] / 10, a = r() * Math.PI * 2
    for (let far = 1.5; far < 3.2; far += 0.2) if (fits(x + Math.cos(a) * far, z + Math.sin(a) * far, 0.34)) { if (r() < 0.45) stack(x + Math.cos(a) * far, z + Math.sin(a) * far, a); else put('carton', x + Math.cos(a) * far, z + Math.sin(a) * far, 0, a + r()); break }
  }
  for (const s of city.streets) {
    if (!BUSY.includes(s.name ?? '')) continue
    for (let i = 1; i < s.line.length; i++) {
      const [a, b] = [s.line[i - 1], s.line[i]], long = distance(a, b), u: Pt = [(b[0] - a[0]) / long, (b[1] - a[1]) / long]
      for (let d = 6 + r() * 12; d < long - 5; d += 11 + r() * 12) for (const side of [-1, 1]) {
        const roll = r(), out_ = (off: number): Pt => [a[0] + u[0] * d - u[1] * off * side, a[1] + u[1] * d + u[0] * off * side], half = s.kind === 'foot' ? 0.5 : s.width / 2, turn = Math.atan2(-u[1], u[0])
        if (roll < 0.3) { put((['can', 'bottle', 'can', 'cone', 'ball'] as const)[Math.floor((roll / 0.3) * 4.4)], ...out_(half + 0.45)); continue }
        if (roll > 0.68) continue
        // From the kerb towards the shops until something is in the way, then a little back from it.
        const kind: KindName = roll < 0.42 ? 'bin' : roll < 0.54 ? 'crate' : roll < 0.62 ? 'carton' : 'bottle', size = SIZE[kind] + 0.04
        let off = half + 0.5
        while (off < half + 7 && fits(...out_(off + 0.12), size)) off += 0.12
        // Out in the open there is nothing to lean it on.
        if (off < half + 1.6 || off >= half + 7) continue
        if (kind === 'crate') stack(...out_(off), turn); else put(kind, ...out_(off), 0, kind === 'bin' ? turn + (side * Math.PI) / 2 : turn + r() * 0.5)
      }
    }
  }
  return out
}
