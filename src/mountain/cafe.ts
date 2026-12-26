/** The café at the top: one long room behind the wall that looks north, over the edge and the city. */
import type { Bay, Footprint } from '../city/bays'
import { roomOf } from '../city/eateries'
import type { EatRoom } from '../city/eateries'
import type { Ground } from '../city/ground'
import { edgeOf } from '../city/kit'
import { PLACES_TO_EAT, TOP_CAFE } from '../city/listing'
import { Mesher, hex } from '../city/mesher'
import type { Rgb } from '../city/mesher'
import { LAYER } from '../city/surfaces'
import { WALL } from '../shared/format'
import { simplify } from '../shared/geometry'
import type { Pt } from '../shared/geometry'

export const CAFE_INDEX = PLACES_TO_EAT.indexOf(TOP_CAFE)
/** Metres of the wall the windows take up, from the left as you face it, how many bays, and which of them is the door. */
const FROM = 0.9, BAY = 2.7, BAYS = 4, DOOR = 1
const FRAME = hex(0x24272a), SILL = hex(0xa79f92)

/** The outline with fewer corners, as the walls are drawn, going round the way buildings in town do. */
export const cafeRing = (ring: Pt[]) => simplify(ring, 0.7)
/** The long wall that faces north, or -1 when the outline runs the other way round. */
const north = (ring: Pt[]) => ring.findIndex((_, i) => { const e = edgeOf(ring, i); return e.out[1] < -0.8 && e.len > 12 })

export function cafeRoom(outline: Pt[], ground: Ground): EatRoom {
  const plain = cafeRing(outline), ring = north(plain) < 0 ? [...plain].reverse() : plain, edge = north(ring)
  const row = Array.from({ length: BAYS }, (_, k): Bay => { const s0 = FROM + k * BAY, s1 = s0 + BAY; return { s0, s1, window: { s0: s0 + 0.2, s1: s1 - 0.2, y0: 0.62, y1: 2.42 }, door: { s0: s0 + 0.55, s1: s1 - 0.55, y0: 0, y1: 2.42 } } })
  const of: Footprint = { ring, w: ring.map((_, i) => (i === edge ? WALL.street : WALL.side)).join(''), base: Math.min(...ring.map((p) => ground.heightAt(...p))), height: 4.6 }
  const room = roomOf(of, { index: CAFE_INDEX, spec: TOP_CAFE, edge, row, from: 0, to: BAYS - 1, door: DOOR }, ground)
  if (!room) throw new Error('The café has no room for tables')
  return { ...room, of }
}

/** The stone wall round the café's door and windows, seen from outside. */
export function cafeFront(m: Mesher, room: EatRoom, low: number, eave: number, colour: Rgb) {
  const { edge, left, floor, openings, at, along } = room, s0 = -left, s1 = edge.len - left, foot = low - floor, top = eave - floor, blocks = m.blocks.length
  const wall = (a: number, b: number, y0: number, y1: number) => { if (b - a > 0.01 && y1 - y0 > 0.01) m.quad(at(a, y0, 0), at(b, y0, 0), at(b, y1, 0), at(a, y1, 0), colour, LAYER.sandstone, [a, y0, b, y1]) }
  let from = s0
  for (const { s0: a, s1: b, y0, y1, door } of openings) {
    wall(from, a, foot, top)
    wall(a, b, foot, y0); wall(a, b, y1, top)
    from = b
    // The thickness of the wall, the frame and a stone sill or step.
    const inner = 0.3
    m.quad(at(a, y0, 0), at(a, y0, inner), at(a, y1, inner), at(a, y1, 0), colour, LAYER.sandstone); m.quad(at(b, y0, inner), at(b, y0, 0), at(b, y1, 0), at(b, y1, inner), colour, LAYER.sandstone)
    m.quad(at(a, y1, 0), at(b, y1, 0), at(b, y1, inner), at(a, y1, inner), colour, LAYER.sandstone)
    const c = (a + b) / 2, w = b - a
    m.box(at(c, y1, -0.03), along, [w + 0.5, 0.26, 0.24], SILL, 'fblrtu', LAYER.concrete)
    if (door) m.box(at(c, foot + 0.6, -0.2), along, [w + 0.4, 0.02 - foot - 0.62, 0.8], SILL, 'fblrtu', LAYER.concrete)
    else m.box(at(c, y0 - 0.1, 0.02), along, [w + 0.24, 0.1, 0.44], SILL, 'fblrtu', LAYER.concrete)
    for (const s of [a + 0.03, b - 0.03]) m.box(at(s, y0, 0.2), along, [0.06, y1 - y0, 0.07], FRAME, 'fblr', LAYER.metal)
  }
  wall(from, s1, foot, top)
  // The room has its own walls to bump into, and people walk over the step.
  m.blocks.length = blocks
}
