/** How a street front is divided into bays, shared by what draws the fronts and by the rooms behind them. */
import { KINDS, WALL } from '../shared/format'
import type { Kind } from '../shared/format'
import type { Pt } from '../shared/geometry'
import { edgeOf } from './kit'
import { portraitOf } from './portraits'

export type Footprint = { ring: Pt[]; w: string; base: number; height: number; k?: number; hero?: number }

/** Storey height, street storey height, bay width. */
export const DRESS: Record<Kind, [number, number, number]> = {
  shop: [3.4, 4, 3.4], victorian: [3.7, 4.2, 2.9], deco: [3.5, 4.3, 3.6], office: [3.5, 4.6, 3.8], tower: [3.6, 5, 3.2],
  bokaap: [3.2, 3.4, 3.4], house: [3.2, 3.2, 4.2], civic: [3.9, 3.9, 4.2], plain: [3.4, 3.6, 4.4], flats: [3, 3.4, 3.8],
}
/** The old Imperial Hotel counts its bays away from the corner, after a first piece hidden behind the tower. */
export const IMPERIAL = { bay: 3.2, start: 2.4 }

/** Length of the front that is dressed as the main one. */
export const longestFront = (b: Pick<Footprint, 'ring' | 'w'>) => {
  const least = portraitOf(b)?.onLong ? WALL.longStreet : WALL.street
  return Math.max(...b.ring.map((_, i) => (Number(b.w[i]) >= least ? edgeOf(b.ring, i).len : 0)))
}

/** Bays along a front of a building dressed by the rules or by a portrait. */
export const bayCount = (len: number, longest: number, kind: Kind, own?: number) => (len === longest && own) || Math.max(1, Math.round(len / DRESS[kind][2]))

/** An opening in a street front: metres from the left as you face it, and up from the floor. */
export type Opening = { s0: number; s1: number; y0: number; y1: number }
export type Bay = { /** The whole bay. */ s0: number; s1: number; window: Opening; door: Opening }

/** Every ground-floor bay of one front, from the left, with the openings it would have as a window and as a door. */
export function bayRow(b: Footprint, i: number, imperial: boolean): Bay[] {
  const L = edgeOf(b.ring, i).len
  const shop = (s0: number, s1: number, high: number, post = 0.24): Bay => {
    const y1 = high - Math.min(0.62, high * 0.17) - 0.12, at = { s0: s0 + post, s1: s1 - post, y1 }
    return { s0, s1, window: { ...at, y0: post < 0.2 ? 0.12 : 0.5 }, door: { ...at, y0: 0 } }
  }
  if (imperial) {
    const n = Math.round((L - IMPERIAL.start) / IMPERIAL.bay), wide = (L - IMPERIAL.start) / n
    if (Number(b.w[i]) !== WALL.longStreet) return Array.from({ length: n }, (_, k) => shop(IMPERIAL.start + k * wide, IMPERIAL.start + (k + 1) * wide, 4.3))
    return Array.from({ length: n }, (_, k) => { const s0 = k * wide, c = s0 + wide / 2; return { s0, s1: s0 + wide, window: { s0: c - 0.95, s1: c + 0.95, y0: 0.85, y1: 2.99 }, door: { s0: c - 0.6, s1: c + 0.6, y0: 0, y1: 3 } } })
  }
  const look = portraitOf(b), kind = look?.kind ?? KINDS[b.k ?? 1], n = bayCount(L, longestFront(b), kind, look?.bays), wide = L / n
  const lobby = (look?.look.shop ?? (kind === 'victorian' || kind === 'shop' || kind === 'deco' ? '' : 'lobby')) === 'lobby'
  return Array.from({ length: n }, (_, k) => shop(k * wide, (k + 1) * wide, DRESS[kind][1], lobby ? 0.18 : 0.24))
}
