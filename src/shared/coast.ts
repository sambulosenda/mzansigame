/** Shape of the files behind Chapman's Peak Drive. The coast is twenty kilometres from Long Street, so it keeps its own middle: that far out, rounding would show as a shiver on whatever is close to the eye. */
import { COAST_VIEW, MOUNTAIN_HORIZON } from './terrain'
import { toWorld } from './projection'
import type { MountainFile } from './format'
import type { Pt } from './geometry'

/** The coast's own middle, in world metres. Everything in its files is measured from here. */
export const COAST: Pt = [-5500, 17000]
export const toCoast = (lonLat: number[]): Pt => { const [x, z] = toWorld(lonLat); return [x - COAST[0], z - COAST[1]] }

export type Box = { x0: number; z0: number; x1: number; z1: number }
const boxOf = (b: typeof COAST_VIEW): Box => { const [x0, z0] = toCoast([b.west, b.north]), [x1, z1] = toCoast([b.east, b.south]); return { x0, z0, x1, z1 } }
/** What the picture from space covers, and the horizon, which is the same as the mountain's. */
export const COAST_PICTURE = boxOf(COAST_VIEW), COAST_HORIZON = boxOf(MOUNTAIN_HORIZON)
/** The land measured by laser. */
export const STRIP: Box = { x0: -1900, z0: -3700, x1: 2300, z1: 3300 }

/** Metres between points along the road, and between the pieces the land is cut into. */
export const EVERY = 4, PIECE = 400
/**
 * The road from Hout Bay to Noordhoek: one entry for every `EVERY` metres. `l` and `r` are how far the tar reaches to the left, where
 * the cliff is, and to the right, where the sea is. Decimetres, except heights, which are centimetres.
 */
export type RoadFile = {
  x: number[]; z: number[]; y: number[]; l: number[]; r: number[]
  /** Metres along the road, from and to. */
  tunnel: Pt; canopy: Pt; toll: number; lookout: number; fences: Pt[]; walls: Pt[]; views: { name: string; d: number }[]
}
/** Near and far hills, and the houses of Hout Bay and Noordhoek: half metres, degrees, metres. */
export type CoastView = { near: MountainFile; far: MountainFile; homes: { x: number[]; z: number[]; long: number[]; wide: number[]; turn: number[]; base: number[]; high: number[]; roof: number[] } }

/** Packs the pieces one after the other: how many points and faces, then the points, then the faces. */
export function packLand(pieces: { v: [number, number, number][]; f: number[] }[]) {
  const size = pieces.reduce((n, p) => n + 8 + p.v.length * 6 + p.f.length * 2, 4), out = new DataView(new ArrayBuffer(size))
  let at = 0
  out.setUint32(at, pieces.length, true); at += 4
  for (const { v, f } of pieces) {
    out.setUint32(at, v.length, true); out.setUint32(at + 4, f.length, true); at += 8
    // Heights in tenths, which reach three kilometres up.
    for (const p of v) { out.setInt16(at, Math.round(p[0] * 4), true); out.setInt16(at + 2, Math.round(p[1] * 10), true); out.setInt16(at + 4, Math.round(p[2] * 4), true); at += 6 }
    for (const i of f) { out.setUint16(at, i, true); at += 2 }
  }
  return new Uint8Array(out.buffer)
}
export function unpackLand(bytes: ArrayBuffer) {
  const from = new DataView(bytes), pieces: { v: Float32Array; f: Uint16Array }[] = []
  let at = 4
  for (let n = from.getUint32(0, true); n > 0; n--) {
    const v = new Float32Array(from.getUint32(at, true) * 3), f = new Uint16Array(from.getUint32(at + 4, true))
    at += 8
    for (let i = 0; i < v.length; i += 3, at += 6) { v[i] = from.getInt16(at, true) / 4; v[i + 1] = from.getInt16(at + 2, true) / 10; v[i + 2] = from.getInt16(at + 4, true) / 4 }
    for (let i = 0; i < f.length; i++, at += 2) f[i] = from.getUint16(at, true)
    pieces.push({ v, f })
  }
  return pieces
}
