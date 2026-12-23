/**
 * Bo-Kaap's painted houses: flat roofs behind a deep white cornice, tall small-paned windows, a panelled door
 * under a patterned fanlight, and a raised stoep with its steps running down along the front.
 * Well-known rows follow photographs (docs/reference-photos.md); the rest are dressed by the same rules.
 */
import { WALL } from '../shared/format'
import { distance, inside, orientedBox, signedArea } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { Building } from './data'
import { Face, balusters, bars, edgeOf, pane, pierced } from './kit'
import type { Hole, Skin } from './kit'
import { Mesher, hex, shade } from './mesher'
import type { Rgb } from './mesher'
import { LAYER } from './surfaces'

const WHITE = hex(0xf7f5ef), IRON = hex(0x24262a), SLATE_STEP = hex(0x5c5a58), GREY = hex(0xb9b2a6), GREEN = hex(0x4f7a3a), WOOD = 0x4a2f1f

/** What stands along the front edge of the stoep. */
type Stoep = 'wall' | 'balusters' | 'rail' | 'low' | 'none'
export type House = {
  /** Any point inside the footprint, for houses matched to a photograph. */
  at?: Pt
  wall: number
  trim?: number
  /** Windows, and the door leaf. */
  frame?: number; door?: number
  /** Street floor from left to right: W(indow), D(oor), G(arage door), A(rched passage), or a blank bay. */
  front: string
  /** Upper floors, one string each. */
  upper?: string[]
  stoep?: Stoep
  /** Metres from the pavement to the floor at the uphill end. */
  up?: number
  /** Metres from the floor to the roof line. */
  high?: number
  crest?: 'plain' | 'balusters' | 'wavy' | 'stepped'
  /** A second floor set back behind the parapet, in this colour. */
  attic?: number
  /** Trimmings: p(ots), a(wning), l(antern), s(hutters), b(urglar bars), h(oods over the windows), q(uoins), d(ish on the roof). */
  extra?: string
  /** The way the front faces. */
  looks?: Pt
  /** More fronts on the same footprint, to the right of this one. */
  parts?: House[]
}

/** House paint seen in the photographs. */
const PAINT = [
  0xb4be24, 0xdd3d94, 0xa58bc2, 0x79c0de, 0x26a085, 0x52ad66, 0xdf5230, 0xe6bb3e, 0xf0a59c, 0x2f70b8, 0xc9dba4, 0xd6577a,
  0xd98f5e, 0x9fd8c8, 0xf3efe4, 0x8a7a80, 0x6bbf3f, 0xe88f3a, 0xb83a3a, 0x8f6fb0, 0xf2dd8a, 0x4a9fb8,
]

/** Directions the fronts look: across Chiappini Street from either side, and across Wale and Dorp Streets. */
const EAST: Pt = [0.76, 0.65], WEST: Pt = [-0.76, -0.65], NORTH: Pt = [0.65, -0.76]

/** Rows matched to photographs. Chiappini Street's house numbers are in the photographs' own titles. */
const HOUSES: House[] = [
  // Chiappini Street, the hill side, from Mosque Shafee up to Wale Street.
  { at: [-376, -262], looks: EAST, wall: 0xe0502c, front: 'WDW', stoep: 'balusters', up: 1, extra: 'plb', attic: 0xd9482a }, // 120
  { at: [-383, -257], looks: EAST, wall: 0xb9c21e, front: 'DW ', stoep: 'wall', up: 1, extra: 'plb', crest: 'balusters', attic: 0xc4cc3a }, // 122
  { at: [-385, -249], looks: EAST, wall: 0xa78dc4, front: 'WDW', stoep: 'wall', up: 0.75, extra: 'l' }, // 124
  { at: [-389, -245], looks: EAST, wall: 0x7cc4e2, front: 'DWG', stoep: 'rail', up: 0.5, extra: 'al', door: 0x24262a }, // 126
  { at: [-396, -238], looks: EAST, wall: 0xe0409a, front: 'DW ', stoep: 'balusters', up: 0.9, extra: 'plb', attic: 0xd63a8e }, // 128
  { at: [-400, -231], looks: EAST, wall: 0x4fae6a, front: 'WDW', stoep: 'wall', up: 0.7, extra: 'lb', attic: 0x4fae6a }, // 130
  // The seaward side, from Longmarket Street up.
  { at: [-289, -319], looks: WEST, wall: 0xf1efe8, front: 'WDWW', stoep: 'none', up: 0.2, extra: 'h' }, // 69
  { at: [-294, -312], looks: WEST, wall: 0x9c2f38, trim: 0x5a4a48, front: 'WDW', frame: 0x3f3633, door: 0x6a3420, stoep: 'rail', up: 0.3, extra: 'hp', attic: 0x9c2f38 }, // 71
  { at: [-299, -304], looks: WEST, wall: 0xe5ac2c, front: 'WDW', frame: 0x6d2a26, door: 0x6d2a26, stoep: 'low', up: 0.35 }, // 73
  { at: [-308, -298], looks: WEST, wall: 0x2a6cb4, front: 'DWW', stoep: 'none', up: 0.1, extra: 's' }, // 75
  { at: [-324, -281], looks: WEST, wall: 0xcfe0b0, front: 'WWD', frame: 0x7a2f2a, door: 0x7a2f2a, stoep: 'wall', up: 0.4, extra: 'lh' }, // 77
  { at: [-338, -268], looks: WEST, wall: 0x3f6fd0, front: 'WD', stoep: 'none', up: 0.15 }, // Corner of Church Street.
  { at: [-341.6, -263.6], looks: WEST, wall: 0x54c23c, trim: 0xd9692a, front: 'WDW', upper: ['WWW'], stoep: 'low', up: 0.3, extra: 'p', crest: 'balusters' },
  { at: [-346, -256], looks: WEST, wall: 0x85747a, front: 'WD', stoep: 'none', up: 0.15 }, // 83, corner of Helliger Lane.
  { at: [-358, -242], looks: WEST, wall: 0x2aa684, front: 'WD', door: WOOD, stoep: 'wall', up: 0.35, extra: 'h' }, // 91
  { at: [-368, -232], looks: WEST, wall: 0xd8424c, front: 'WDW', stoep: 'low', up: 0.4, extra: 'l', parts: [
    { wall: 0xe59a56, front: 'WDWW', stoep: 'low', up: 0.4, extra: 'l' }] },
  { at: [-382, -219], looks: WEST, wall: 0x9fdcdc, front: 'WDW', stoep: 'wall', up: 0.5, extra: 'la' },
  // Wale Street, the Table Mountain side, from Van der Meulen Street down to the museum.
  { at: [-385, -178], looks: NORTH, wall: 0xa4c8ea, front: 'DW', stoep: 'wall', up: 0.9, extra: 'l', parts: [{ wall: 0xf0a498, front: 'WD', stoep: 'wall', up: 0.9 }] },
  { at: [-371, -167], looks: NORTH, wall: 0xd8452c, front: 'WDW', stoep: 'balusters', up: 0.8, extra: 'l', parts: [{ wall: 0x3aa6cc, front: 'WDW', stoep: 'wall', up: 0.8, extra: 'h' }] },
  { at: [-360, -162], looks: NORTH, wall: 0x67bf3e, front: 'WDW', stoep: 'rail', up: 0.9, frame: 0xf3efe6, extra: 'l' },
  { at: [-352, -153], looks: NORTH, wall: 0xefddb0, front: 'WDW', frame: 0x24443a, door: 0x24443a, stoep: 'low', up: 0.9, high: 4.6, crest: 'wavy' }, // Bo-Kaap Museum, 71 Wale Street.
  // The same side above Van der Meulen Street.
  { at: [-389.8, -196.6], looks: NORTH, wall: 0xdc6f86, front: 'WD', stoep: 'wall', up: 0.8 },
  { at: [-394.5, -201.2], looks: NORTH, wall: 0xb4cc2e, front: 'DW', stoep: 'balusters', up: 0.9, extra: 'p', crest: 'balusters', attic: 0xc8d83a }, // 95
  { at: [-405, -204], looks: NORTH, wall: 0xd9b032, front: 'WDW', stoep: 'wall', up: 0.9, extra: 'pb' }, // 97
  { at: [-405.6, -207.4], looks: NORTH, wall: 0xe07a98, front: 'WW', upper: ['WW'], stoep: 'wall', up: 0.9 },
  { at: [-411, -212.8], looks: NORTH, wall: 0xe07a98, front: 'AW', upper: ['WWWW'], stoep: 'wall', up: 0.9 }, // The house with the passage, looking down Chiappini Street.
  { at: [-417, -216], looks: NORTH, wall: 0x9ab6ea, front: 'DW', stoep: 'wall', up: 0.9, extra: 'l' },
  { at: [-422, -221], looks: NORTH, wall: 0xf09ab0, front: 'WD', stoep: 'wall', up: 0.7 },
  { at: [-427, -225], looks: NORTH, wall: 0x4fb8b4, front: 'WD', upper: ['WW'], stoep: 'wall', up: 0.7 },
  { at: [-432, -229], looks: NORTH, wall: 0xeacb52, front: 'DW', stoep: 'wall', up: 0.7 },
  { at: [-436.7, -228.9], looks: NORTH, wall: 0x8fcf9a, front: 'WD', stoep: 'low', up: 0.6 },
  // Dorp Street, from the Auwal Mosque up to Van der Meulen Street.
  { at: [-361, -65], looks: NORTH, wall: 0x8b8d75, front: '   ', upper: [' W '], stoep: 'none', up: 0.3 }, // Plain, in the mosque's own colour.
  { at: [-371, -65], looks: NORTH, wall: 0xf0a488, front: 'WWDWW', frame: 0x5a2a20, door: 0x5a2a20, stoep: 'low', up: 0.5 },
  { at: [-374.3, -82.2], looks: NORTH, wall: 0xb4dcf2, front: 'WDW', stoep: 'balusters', up: 0.5, extra: 'hl', crest: 'stepped' },
  { at: [-385, -82], looks: NORTH, wall: 0xee9ac4, front: 'WDW', upper: ['WWW'], frame: 0x6a3024, stoep: 'none', up: 0.2, extra: 'h', crest: 'balusters' },
  { at: [-393, -92], looks: NORTH, wall: 0xd9b27c, front: 'WDW', upper: ['WWW'], stoep: 'low', up: 0.4, extra: 'q' },
  { at: [-399, -92], looks: NORTH, wall: 0xf1efe8, front: 'WDW', frame: 0x33251d, door: 0x33251d, stoep: 'rail', up: 0.8, extra: 'p' },
]

/** House paint is thick with white: strong in the sun, still bright in the shade. */
const sunned = (value: number): Rgb => {
  const c = hex(value), grey = c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1
  return c.map((v) => Math.min(0.92, 0.06 + (v * 0.72 + grey * 0.28) * 1.06)) as Rgb
}

export const houseAt = (b: Building) => HOUSES.find((h) => h.at && inside(h.at, b.ring))

const between = <T,>(list: T[], r: number) => list[Math.floor(r * list.length) % list.length]
const centre = (b: Building): Pt => orientedBox(b.ring).centre

/** Gives every house a paint its neighbours don't have, the same for everyone. */
export function paintHouses(near: Building[], seed: (b: Building) => number) {
  const done: { at: Pt; colour: number }[] = [], out = new Map<Building, number>()
  for (const b of near) { const known = houseAt(b); if (known) done.push({ at: centre(b), colour: known.wall }) }
  for (const b of near) {
    if (houseAt(b)) continue
    const at = centre(b), taken = done.filter((d) => distance(d.at, at) < 15).map((d) => d.colour)
    const free = PAINT.filter((c) => !taken.includes(c)), colour = between(free.length ? free : PAINT, seed(b))
    out.set(b, colour)
    done.push({ at, colour })
  }
  return out
}

/** Blocks of flats and halls are not dressed as cottages. */
const isCottage = (b: Building) => (Math.abs(signedArea(b.ring)) < 380 && b.height < 10.5)

/** A made-up house in the manner of its neighbours. */
function invent(b: Building, colour: number, wide: number, r: () => number): House {
  const tall = b.height > 6.4, bays = Math.max(2, Math.min(5, Math.round(wide / 2.3)))
  const door = bays === 3 && r() > 0.4 ? 1 : r() > 0.5 ? 0 : bays - 1
  const pale = [0xf3efe4, 0xf2dd8a, 0xc9dba4].includes(colour)
  return {
    wall: colour, front: Array.from({ length: bays }, (_, i) => (i === door ? 'D' : 'W')).join(''),
    upper: tall ? [Array.from({ length: bays }, () => 'W').join('')] : undefined,
    stoep: between<Stoep>(['wall', 'balusters', 'rail', 'low', 'none', 'wall', 'low'], r()), up: between([0.2, 0.35, 0.5, 0.75], r()),
    crest: between<House['crest']>(['plain', 'plain', 'plain', 'stepped', 'balusters'], r()),
    trim: pale && r() > 0.5 ? 0xb5563c : undefined, frame: r() > 0.7 ? WOOD : undefined, door: between([0xf3efe6, 0xf3efe6, WOOD, 0x24443a, 0x6d2a26], r()),
    attic: !tall && b.height > 5.2 && r() > 0.45 ? between([colour, 0xf3efe4], r()) : undefined,
    extra: ['p', 'l', 'l', 'h', 'b', 'd'].filter(() => r() > 0.5).join('') + (r() > 0.85 ? 's' : '') + (r() > 0.85 ? 'a' : ''),
  }
}

/** Thin painted strip between two points on a wall. */
function strip(f: Face, a: [number, number], b: [number, number], wide: number, o: number, colour: Rgb, layer: number = LAYER.gloss) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [(-(b[1] - a[1]) / len) * wide / 2, ((b[0] - a[0]) / len) * wide / 2]
  const [p, q] = b[0] >= a[0] ? [a, b] : [b, a], up = b[0] >= a[0] ? 1 : -1
  f.m.quad(f.at(p[0] - n[0] * up, p[1] - n[1] * up, o), f.at(q[0] - n[0] * up, q[1] - n[1] * up, o), f.at(q[0] + n[0] * up, q[1] + n[1] * up, o), f.at(p[0] + n[0] * up, p[1] + n[1] * up, o), colour, layer)
}

type Dress = { skin: Skin; door: Rgb; extra: string; seed: number }

function windowIn(f: Face, s0: number, s1: number, y0: number, y1: number, floor: number, { skin, extra, seed }: Dress, upstairs: boolean) {
  const mid = (s0 + s1) / 2, wide = Math.min(1.12, (s1 - s0) * 0.5), low = floor + (upstairs ? 0.7 : 0.62), high = Math.min(y1 - 0.35, low + (upstairs ? 1.45 : 1.85))
  const h: Hole = { l: mid - wide / 2, r: mid + wide / 2, b: low, t: high, deep: 0.2 }
  pierced(f, s0, s1, y0, y1, h, skin)
  pane(f, h, -0.18, [s0, y0, s1 - s0, y1 - y0, seed % 97, seed % 61])
  bars(f, h, -0.145, 3, upstairs ? 4 : 6, 0.028, skin.frame, LAYER.gloss, 0.075)
  f.block(h.l, h.r, (h.b + h.t) / 2 - 0.035, (h.b + h.t) / 2 + 0.035, -0.18, -0.1, skin.frame, 'ftu', LAYER.gloss)
  f.block(h.l - 0.1, h.r + 0.1, h.b - 0.11, h.b, 0, 0.12, skin.trim, 'flrtu', LAYER.stucco)
  if (extra.includes('h')) f.block(h.l - 0.12, h.r + 0.12, h.t + 0.1, h.t + 0.2, 0, 0.13, skin.trim, 'flrtu', LAYER.stucco)
  if (extra.includes('b') && !upstairs) {
    for (let i = 1; i < 5; i++) f.panel(h.l + (wide * i) / 5 - 0.012, h.l + (wide * i) / 5 + 0.012, h.b, h.t, -0.02, WHITE, LAYER.gloss)
    for (let i = 1; i < 6; i++) f.panel(h.l, h.r, h.b + ((h.t - h.b) * i) / 6 - 0.012, h.b + ((h.t - h.b) * i) / 6 + 0.012, -0.018, WHITE, LAYER.gloss)
  }
  if (extra.includes('s')) for (const [a, b] of [[h.l - wide / 2 - 0.02, h.l - 0.02], [h.r + 0.02, h.r + wide / 2 + 0.02]]) {
    f.block(a, b, h.b, h.t, 0, 0.05, WHITE, 'flrtu', LAYER.gloss)
    for (let y = h.b + 0.1; y < h.t - 0.1; y += 0.11) f.panel(a + 0.06, b - 0.06, y, y + 0.03, 0.053, shade(WHITE, 0.55), LAYER.gloss)
  }
}

function doorIn(f: Face, s0: number, s1: number, y0: number, y1: number, floor: number, { skin, door, extra }: Dress) {
  const mid = (s0 + s1) / 2, h: Hole = { l: mid - 0.49, r: mid + 0.49, b: floor, t: Math.min(y1 - 0.3, floor + 2.62), deep: 0.2 }, head = floor + 2.03
  pierced(f, s0, s1, y0, y1, h, skin)
  const o = -0.13
  // A stable door: two leaves, four sunk panels.
  f.panel(h.l, h.r, h.b, head, o, door, LAYER.gloss)
  f.panel(h.l + 0.05, h.r - 0.05, floor + 1.02, floor + 1.045, o + 0.004, shade(door, 0.35), LAYER.gloss)
  for (const [a, b] of [[h.l + 0.12, mid - 0.05], [mid + 0.05, h.r - 0.12]]) for (const [c, d] of [[0.18, 0.9], [1.17, 1.88]]) {
    f.block(a, b, floor + c, floor + d, o, o + 0.022, shade(door, 0.93), 'flrtu', LAYER.gloss)
    f.panel(a + 0.04, b - 0.04, floor + c + 0.04, floor + d - 0.04, o + 0.024, door, LAYER.gloss)
  }
  f.block(h.r - 0.13, h.r - 0.08, floor + 0.98, floor + 1.1, o, o + 0.06, hex(0xb08a3a), 'flrtu', LAYER.gloss)
  f.block(h.l, h.r, head, head + 0.09, -0.2, -0.05, skin.frame, 'ftu', LAYER.gloss)
  if (h.t - head > 0.25) {
    pane(f, { ...h, b: head + 0.09 }, -0.18, [s0, y0, s1 - s0, y1 - y0, 5, 9])
    const [a, b, c, d] = [h.l + 0.03, h.r - 0.03, head + 0.1, h.t - 0.03], my = (c + d) / 2, q = (b - a) / 4
    for (const [p, r] of [[[a, my], [a + q, d]], [[a, my], [a + q, c]], [[a + q, d], [b - q, c]], [[a + q, c], [b - q, d]], [[b, my], [b - q, d]], [[b, my], [b - q, c]]] as [[number, number], [number, number]][]) strip(f, p, r, 0.03, -0.15, skin.frame)
  }
  if (extra.includes('h')) f.block(h.l - 0.14, h.r + 0.14, h.t + 0.1, h.t + 0.22, 0, 0.16, skin.trim, 'flrtu', LAYER.stucco)
  if (extra.includes('a')) {
    // Striped canvas hood.
    const l = h.l - 0.2, r = h.r + 0.2, y = h.t + 0.3
    f.m.quad(f.at(l, y - 0.6, 0.8), f.at(r, y - 0.6, 0.8), f.at(r, y, 0.02), f.at(l, y, 0.02), IRON, LAYER.stripes, [0, 0, 5, 1])
    f.panel(l, r, y - 0.78, y - 0.6, 0.8, IRON, LAYER.stripes, [0, 0, 5, 1])
    f.m.quad(f.at(l, y - 0.6, 0.8), f.at(l, y, 0.02), f.at(r, y, 0.02), f.at(r, y - 0.6, 0.8), shade(IRON, 0.7), LAYER.stucco)
    for (const s of [l, r]) for (const back of [false, true]) f.m.face(f.at(s, y - 0.6, back ? 0.02 : 0.8), f.at(s, y - 0.6, back ? 0.8 : 0.02), f.at(s, y, 0.02), IRON, LAYER.stucco)
  }
  if (extra.includes('l')) {
    const s = h.l - 0.32, y = floor + 1.95
    f.block(s - 0.015, s + 0.015, y + 0.3, y + 0.33, 0, 0.16, IRON, 'flrtu', LAYER.metal)
    f.block(s - 0.07, s + 0.07, y, y + 0.24, 0.08, 0.22, hex(0xf4ead0), 'flr', LAYER.gloss)
    f.block(s - 0.1, s + 0.1, y + 0.24, y + 0.3, 0.05, 0.25, IRON, 'flrtu', LAYER.metal)
    f.block(s - 0.08, s + 0.08, y - 0.04, y, 0.07, 0.23, IRON, 'flrtu', LAYER.metal)
  }
}

/** Round-headed passage through the house, as on Wale Street. */
function archIn(f: Face, s0: number, s1: number, y0: number, y1: number, floor: number, skin: Skin) {
  const mid = (s0 + s1) / 2, half = Math.min(1.15, (s1 - s0) * 0.38)
  pierced(f, s0, s1, y0, y1, { l: mid - half, r: mid + half, b: floor, t: floor + 2.75, deep: 0.5, arch: true }, skin)
  f.panel(mid - half, mid + half, floor, floor + 2.75, -0.5, hex(0x3a322c), LAYER.stucco)
  for (const side of [-1, 1]) f.block(mid + side * (half + 0.14) - 0.14, mid + side * (half + 0.14) + 0.14, floor, floor + 1.72, 0, 0.05, skin.trim, 'flrt', LAYER.stucco)
  for (let k = 0; k < 8; k++) {
    const at = (i: number, r: number): [number, number] => [mid - Math.cos((i * Math.PI) / 8) * r, floor + 1.72 + Math.sin((i * Math.PI) / 8) * r * 0.9]
    const [a, b, c, d] = [at(k, half), at(k + 1, half), at(k + 1, half + 0.28), at(k, half + 0.28)]
    f.m.quad(f.at(a[0], a[1], 0.05), f.at(b[0], b[1], 0.05), f.at(c[0], c[1], 0.05), f.at(d[0], d[1], 0.05), skin.trim, LAYER.stucco)
  }
}

function pot(f: Face, s: number, y: number, o: number, seed: number) {
  f.block(s - 0.24, s + 0.24, y, y + 0.17, o - 0.1, o + 0.1, seed % 3 ? WHITE : hex(0xa8573a), 'fblrt', LAYER.stucco)
  for (let i = 0; i < 9; i++) {
    const x = s - 0.21 + i * 0.053, lean = ((i * 7 + seed) % 5 - 2) * 0.045, tall = 0.16 + ((i * 5 + seed) % 4) * 0.045, z = o + ((i * 3) % 5 - 2) * 0.03
    const colour = (i + seed) % 4 === 0 ? hex(between([0xc8323a, 0xe86aa0, 0xf0c040], ((seed * 13) % 10) / 10)) : shade(GREEN, 0.8 + (i % 3) * 0.2)
    for (const flip of [1, -1]) f.m.face(f.at(x - 0.06 * flip, y + 0.15, z), f.at(x + 0.06 * flip, y + 0.15, z), f.at(x + lean, y + 0.17 + tall, z + lean), colour, LAYER.stucco)
  }
}

type Site = { f: Face; s0: number; s1: number; groundAt: (s: number, o: number) => number; deep: number }

/** The raised stoep, its steps down to the pavement at the low end, and whatever stands along its edge. */
function stoepOn({ f, s0, s1, groundAt, deep }: Site, floor: number, kind: Stoep, skin: Skin, doorAt: number, extra: string, seed: number, detail: boolean) {
  const { colour, layer, trim } = skin, wide = s1 - s0, lowLeft = groundAt(s0, deep) <= groundAt(s1, deep), dir = lowLeft ? 1 : -1, start = lowLeft ? s0 : s1
  const foot = groundAt(start + dir * 0.6, deep) + 0.13, bottom = Math.min(groundAt(s0, deep), groundAt(s1, deep), groundAt(s0, 0), groundAt(s1, 0)) - 0.4
  const drop = floor - foot, n = Math.max(1, Math.round(drop / 0.175)), rise = drop / n
  if (kind === 'none' || drop < 0.12) {
    // Just a step at the door.
    if (floor - groundAt(doorAt, 0.4) > 0.05) f.block(doorAt - 0.7, doorAt + 0.7, bottom, floor, 0, 0.42, SLATE_STEP, 'flrt', LAYER.concrete)
    return
  }
  const run = Math.min(0.28 * n, wide * 0.42, Math.max(0.3, Math.abs(doorAt - start) - 0.55)), tread = run / n, land = start + dir * run, end = lowLeft ? s1 : s0
  const [p0, p1] = [Math.min(land, end), Math.max(land, end)]
  f.block(p0, p1, bottom, floor, 0, deep, colour, 'flr', layer)
  f.shelf(p0, p1, floor + 0.004, 0, deep, GREY, LAYER.slabs)
  for (let i = 0; i < n; i++) {
    const a = start + dir * tread * i, b = a + dir * tread
    f.block(Math.min(a, b), Math.max(a, b), bottom, foot + rise * (i + 1) - (i === n - 1 ? 0.002 : 0), 0, deep - 0.14, SLATE_STEP, 'flrt', LAYER.concrete)
  }
  const h = kind === 'low' ? 0.32 : 0.82, o0 = deep - 0.14
  /** Side wall of the steps, sloping down with them. */
  const flank = (top: number, thick: Rgb, inner: Rgb) => {
    const lo: [number, number] = [start, foot + top], hi: [number, number] = [land, floor + top], pts = lowLeft ? [lo, hi] : [hi, lo]
    f.m.quad(f.at(pts[0][0], bottom, deep), f.at(pts[1][0], bottom, deep), f.at(pts[1][0], pts[1][1], deep), f.at(pts[0][0], pts[0][1], deep), thick, layer)
    f.m.quad(f.at(pts[1][0], bottom, o0), f.at(pts[0][0], bottom, o0), f.at(pts[0][0], pts[0][1], o0), f.at(pts[1][0], pts[1][1], o0), inner, layer)
    f.m.quad(f.at(pts[0][0], pts[0][1], deep + 0.03), f.at(pts[1][0], pts[1][1], deep + 0.03), f.at(pts[1][0], pts[1][1] + 0.05, o0 - 0.03), f.at(pts[0][0], pts[0][1] + 0.05, o0 - 0.03), trim, LAYER.stucco)
    f.m.quad(f.at(pts[0][0], pts[0][1] - 0.08, deep + 0.03), f.at(pts[1][0], pts[1][1] - 0.08, deep + 0.03), f.at(pts[1][0], pts[1][1], deep + 0.03), f.at(pts[0][0], pts[0][1], deep + 0.03), trim, LAYER.stucco)
    f.block(start - 0.09 + dir * 0.06, start + 0.09 + dir * 0.06, bottom, foot + top + 0.06, o0 - 0.02, deep + 0.02, thick, 'fblrt', layer)
    f.m.block(f.at((start + land) / 2, bottom, deep - 0.07), f.along, run, 0.14, drop + top)
  }
  if (kind === 'rail') {
    f.block(p0, p1, floor + h, floor + h + 0.05, deep - 0.08, deep - 0.03, IRON, 'fbtu', LAYER.metal)
    f.block(p0, p1, floor + 0.08, floor + 0.12, deep - 0.075, deep - 0.035, IRON, 'fbtu', LAYER.metal)
    if (detail) for (let s = p0 + 0.02; s <= p1; s += Math.max(0.12, (p1 - p0) / 24)) f.block(s - 0.01, s + 0.01, floor, floor + h, deep - 0.065, deep - 0.045, IRON, 'fblr', LAYER.metal)
    f.m.block(f.at((p0 + p1) / 2, floor, deep - 0.05), f.along, p1 - p0, 0.08, h)
  } else if (kind === 'balusters') {
    f.block(p0, p1, floor + h - 0.12, floor + h, o0 - 0.02, deep + 0.03, trim, 'fblrtu', LAYER.stucco)
    f.block(p0, p1, floor, floor + 0.1, o0, deep, colour, 'fbt', layer)
    for (const s of [p0 + 0.1, p1 - 0.1]) f.block(s - 0.1, s + 0.1, floor, floor + h + 0.04, o0 - 0.01, deep + 0.01, colour, 'fblrt', layer)
    const count = Math.max(2, Math.round((p1 - p0 - 0.4) / 0.23))
    if (detail) for (let i = 0; i < count; i++) {
      const c = f.at(p0 + 0.2 + ((i + 0.5) * (p1 - p0 - 0.4)) / count, floor + 0.1, deep - 0.07), tall = h - 0.22
      f.m.column(c, 0.04, 0.085, tall * 0.4, trim, 6, false, LAYER.stucco)
      f.m.column([c[0], c[1] + tall * 0.4, c[2]], 0.085, 0.035, tall * 0.6, trim, 6, false, LAYER.stucco)
    }
  } else {
    f.block(p0, p1, floor, floor + h, o0, deep, colour, 'fblr', layer)
    f.block(p0 - 0.02, p1 + 0.02, floor + h, floor + h + 0.07, o0 - 0.03, deep + 0.03, trim, 'fblrtu', LAYER.stucco)
  }
  if (kind !== 'rail' && run > 0.5) flank(h, colour, shade(colour, 0.85))
  if (!detail) return
  if (extra.includes('p') && kind !== 'rail') for (let s = p0 + 0.45, i = 0; s < p1 - 0.3; s += 1.05, i++) pot(f, s, floor + h + (kind === 'balusters' ? 0 : 0.07), deep - 0.07, seed + i * 5)
  if (kind === 'low' || drop < 0.55) return
  // The white line that follows the steps down.
  const y = floor - 0.12, white = (a: number, b: number, c: number, d: number) => f.panel(Math.min(a, b), Math.max(a, b), c, d, deep + 0.012, trim, LAYER.stucco)
  white(land, end - dir * 0.15, y, y + 0.06)
  for (let i = 0; i < n; i++) {
    const s = land - dir * tread * i, down = y - rise * (i + 1)
    if (down < foot) break
    white(s - 0.03, s + 0.03, down, y - rise * i + 0.06)
    white(s, s - dir * tread, down, down + 0.06)
  }
}

/** White mouldings under the roof line, and the low wall above them. Returns how high the wall reaches. */
function crownOn(f: Face, s0: number, s1: number, top: number, { colour, layer, trim }: Skin, crest: House['crest'], detail: boolean) {
  f.block(s0, s1, top - 0.42, top - 0.16, 0, 0.07, trim, 'flru', LAYER.stucco)
  f.block(s0, s1, top - 0.16, top - 0.06, 0, 0.16, trim, 'flru', LAYER.stucco)
  f.block(s0, s1, top - 0.06, top + 0.05, 0, 0.27, trim, 'flrtu', LAYER.stucco)
  const wall = 0.5
  if (crest === 'balusters') {
    f.block(s0, s1, top + wall + 0.08, top + wall + 0.18, -0.2, 0.04, trim, 'fblrtu', LAYER.stucco)
    f.block(s0, s1, top + 0.05, top + 0.14, -0.18, 0, colour, 'fbt', layer)
    if (detail) balusters(f, s0 + 0.15, s1 - 0.15, top + 0.14, top + wall + 0.08, -0.09, trim, 0.24, 0.07)
    return
  }
  if (crest === 'wavy') {
    // Three soft waves, like the museum's.
    const n = 24, at = (i: number) => 0.55 + 0.32 * Math.abs(Math.sin((i / n) * Math.PI * 3)) ** 0.7
    for (let i = 0; i < n; i++) {
      const [a, b] = [s0 + ((s1 - s0) * i) / n, s0 + ((s1 - s0) * (i + 1)) / n], [ya, yb] = [top + at(i), top + at(i + 1)]
      f.m.quad(f.at(a, top, 0), f.at(b, top, 0), f.at(b, yb, 0), f.at(a, ya, 0), colour, layer, [a, 0, b, 0.7])
      f.m.quad(f.at(b, top, -0.24), f.at(a, top, -0.24), f.at(a, ya, -0.24), f.at(b, yb, -0.24), colour, layer, [a, 0, b, 0.7])
      f.m.quad(f.at(a, ya, 0.05), f.at(b, yb, 0.05), f.at(b, yb, -0.28), f.at(a, ya, -0.28), trim, LAYER.stucco)
      f.m.quad(f.at(a, ya - 0.08, 0.05), f.at(b, yb - 0.08, 0.05), f.at(b, yb, 0.05), f.at(a, ya, 0.05), trim, LAYER.stucco)
    }
    return
  }
  f.block(s0, s1, top + 0.05, top + wall, -0.22, 0, colour, 'fblr', layer)
  f.block(s0, s1, top + wall, top + wall + 0.07, -0.26, 0.05, trim, 'fblrtu', LAYER.stucco)
  if (crest === 'stepped') {
    const mid = (s0 + s1) / 2, w = (s1 - s0) * 0.26
    f.block(mid - w, mid + w, top + wall, top + wall + 0.34, -0.22, 0.01, colour, 'fblr', layer)
    f.block(mid - w - 0.03, mid + w + 0.03, top + wall + 0.34, top + wall + 0.42, -0.26, 0.05, trim, 'fblrtu', LAYER.stucco)
  }
}

export type Around = { heightAt: (x: number, z: number) => number; /** Metres of open ground in front of a wall. */ room: (p: Pt) => number; /** Another building stands here. */ taken: (x: number, z: number) => boolean; detail: boolean; colour: (b: Building) => number; r: () => number; roof: (m: Mesher, ring: Pt[], y: number, colour: Rgb) => void }

/** Whether this building is dressed here instead of by the rules for the rest of the city. */
export const isHouse = (b: Building, kind: string) => !!houseAt(b) || (kind === 'bokaap' && isCottage(b))

export function addHouse(m: Mesher, b: Building, { heightAt, room, taken, detail, colour: painted, r, roof }: Around) {
  const known = houseAt(b), edges = b.ring.map((_, i) => edgeOf(b.ring, i))
  const faces = (i: number) => Number(b.w[i]) >= WALL.street
  // The front is the street wall that looks the right way; without a hint, the longest one a house would have.
  const score = (i: number) => {
    if (!faces(i) || edges[i].len < 2.5) return -1
    if (known?.looks) return Math.max(0, known.looks[0] * edges[i].out[0] + known.looks[1] * edges[i].out[1] - 0.6) * edges[i].len
    return edges[i].len > 13 ? 13 - edges[i].len * 0.2 : edges[i].len
  }
  const front = edges.map((_, i) => i).reduce((a, i) => (score(i) > score(a) ? i : a), 0), has = score(front) > 0
  const L = edges[front].len, units = known ? 1 + (known.parts?.length ?? 0) : L < 13 ? 1 : Math.round(L / 7)
  const wall0 = known?.wall ?? painted(b), plan = Array.from({ length: units }, (_, k) => (known ? [known, ...(known.parts ?? [])][k] : invent(b, k ? PAINT[(PAINT.indexOf(wall0) + k * 7) % PAINT.length] : wall0, L / units, r)))
  const main = plan[0], up = has ? main.up ?? 0.35 : 0.16
  const levels = edges[front], floor = Math.max(heightAt(...levels.a), heightAt(...levels.b)) + 0.13 + up
  const storeys = 1 + (main.upper?.length ?? 0), tall = storeys > 1 ? 6.9 : 4.2, top = floor + (known ? known.high ?? tall : Math.min(tall + 0.5, Math.max(tall - 0.8, b.base + b.height - 0.5 - floor))), first = storeys > 1 ? floor + (top - floor) * 0.53 : top
  const skinOf = (h: House): Skin => ({ colour: sunned(h.wall), layer: LAYER.stucco, trim: h.trim ? hex(h.trim) : WHITE, frame: hex(h.frame ?? 0xf3efe6) })
  const crown = top + 0.5

  edges.forEach((e, i) => {
    if (e.len < 0.05) return
    const f = new Face(m, e), bottom = Math.min(heightAt(...e.a), heightAt(...e.b)) - 0.4
    if (i !== front || !has) {
      const skin = skinOf(plan[0]), party = b.w[i] === '0'
      const windows = !party && e.len > 3 && detail && top - floor > 2.6 ? Math.max(1, Math.round(e.len / 5)) : 0
      // Side and back walls: plain paint, a small window here and there.
      if (!windows) f.panel(0, e.len, bottom, crown, 0, skin.colour, skin.layer, undefined, 0.8)
      else {
        const low = Math.max(floor, Math.max(heightAt(...e.a), heightAt(...e.b)) + 0.2)
        f.panel(0, e.len, bottom, low, 0, skin.colour, skin.layer, undefined, 0.8)
        f.panel(0, e.len, top, crown, 0, skin.colour, skin.layer)
        for (let k = 0; k < windows; k++) {
          const [a, c] = [(k * e.len) / windows, ((k + 1) * e.len) / windows], dress = { skin, door: WHITE, extra: '', seed: i * 11 + k * 5 }
          for (let s = 0; s < storeys; s++) windowIn(f, a, c, s ? first : low, s === storeys - 1 ? top : first, s ? first : low + 0.25, dress, true)
        }
      }
      f.block(0, e.len, crown, crown + 0.06, -0.2, 0.04, skin.trim, 'ftu', LAYER.stucco)
      if (faces(i)) f.block(0, e.len, top - 0.2, top, 0, 0.09, skin.trim, 'flrtu', LAYER.stucco)
      return
    }
    const wide = e.len / units, middle: Pt = [(e.a[0] + e.b[0]) / 2 + e.out[0] * 0.2, (e.a[1] + e.b[1]) / 2 + e.out[1] * 0.2]
    // Nothing stands out into the narrow gaps between houses.
    const tight = [0.05, 0.5, 0.95].some((t) => [1, 2].some((o) => taken(e.a[0] + e.dir[0] * e.len * t + e.out[0] * o, e.a[1] + e.dir[1] * e.len * t + e.out[1] * o)))
    const space = tight ? 0 : room(middle), deep = Math.min(1.35, space - 0.75)
    plan.forEach((h, k) => {
      const s0 = k * wide, s1 = s0 + wide, skin = skinOf(h), seed = Math.floor(r() * 900), extra = h.extra ?? ''
      const dress: Dress = { skin, door: hex(h.door ?? 0xf3efe6), extra, seed }, cells = [...h.front], cell = wide / cells.length
      const doorAt = s0 + (Math.max(0, cells.findIndex((c) => c === 'D' || c === 'A')) + 0.5) * cell
      f.panel(s0, s1, bottom, floor, 0, skin.colour, skin.layer, undefined, 0.75)
      if (!detail) {
        f.panel(s0, s1, floor, first, 0, skin.colour, LAYER.sashRow, [0, 0, cells.length, 1])
        if (storeys > 1) f.panel(s0, s1, first, top, 0, skin.colour, LAYER.sashRow, [0, 0, h.upper![0].length, 1])
      } else {
        cells.forEach((c, j) => {
          const a = s0 + j * cell, z = a + cell, bay = { ...dress, seed: seed + j * 17 }
          if (c === 'W') windowIn(f, a, z, floor, first, floor, bay, false)
          else if (c === 'D') doorIn(f, a, z, floor, first, floor, bay)
          else if (c === 'A') archIn(f, a, z, floor, first, floor, skin)
          else {
            f.panel(a, z, floor, first, 0, skin.colour, skin.layer)
            if (c === 'G') f.block((a + z) / 2 - 0.5, (a + z) / 2 + 0.5, bottom, floor + 1.75, 0, 0.03, WHITE, 'flrt', LAYER.planks)
          }
        })
        h.upper?.forEach((row) => [...row].forEach((c, j) => {
          const a = s0 + (j * wide) / row.length, z = a + wide / row.length
          if (c === 'W') windowIn(f, a, z, first, top, first, { ...dress, seed: seed + 50 + j * 7 }, true)
          else f.panel(a, z, first, top, 0, skin.colour, skin.layer)
        }))
        if (storeys > 1) f.block(s0, s1, first - 0.06, first + 0.06, 0, 0.05, skin.trim, 'flrtu', LAYER.stucco)
        if (extra.includes('q')) for (let y = floor, j = 0; y + 0.3 < top - 0.5; y += 0.34, j++) for (const right of [false, true]) {
          const w = j % 2 ? 0.26 : 0.4
          f.block(right ? s1 - w : s0, right ? s1 : s0 + w, y, y + 0.3, 0, 0.04, skin.trim, 'flrtu', LAYER.stucco)
        }
      }
      crownOn(f, s0, s1, top, skin, h.crest ?? 'plain', detail)
      if (deep > 0.55) stoepOn({ f, s0, s1, deep, groundAt: (s, o) => { const p = f.at(s, 0, o); return heightAt(p[0], p[2]) } }, floor, h.stoep ?? 'low', skin, doorAt, extra, seed, detail)
      else stoepOn({ f, s0, s1, deep: 0.5, groundAt: (s, o) => { const p = f.at(s, 0, o); return heightAt(p[0], p[2]) } }, floor, 'none', skin, doorAt, extra, seed, detail)
      if (h.attic && wide > 4) {
        const back = new Face(m, { ...e, a: [e.a[0] - e.out[0] * 2.6, e.a[1] - e.out[1] * 2.6], b: [e.b[0] - e.out[0] * 2.6, e.b[1] - e.out[1] * 2.6] }), y = top + 0.1, tall = 2.65, over = { ...skin, colour: sunned(h.attic) }
        const deepest = Math.min(5, orientedBox(b.ring).half[0] * 2 - 4.5)
        if (deepest > 1.5) {
          const [a, z] = [s0 + 0.35, s1 - 0.35]
          if (detail) for (const [p, q] of [[a, (a + z) / 2], [(a + z) / 2, z]]) windowIn(back, p, q, y, y + tall, y, { ...dress, skin: over, seed: seed + 91 }, true)
          else back.panel(a, z, y, y + tall, 0, over.colour, LAYER.sashRow, [0, 0, 2, 1])
          back.block(a, z, y, y + tall, -deepest, 0, over.colour, 'blrt', over.layer)
          back.block(a - 0.04, z + 0.04, y + tall, y + tall + 0.12, -deepest, 0.08, skin.trim, 'fblrtu', LAYER.stucco)
        }
      }
      if (detail && extra.includes('d')) {
        const p = f.at(s1 - 0.8, top + 0.5, -0.6)
        m.column(p, 0.025, 0.025, 0.7, GREY, 5, false, LAYER.metal)
        m.column([p[0], p[1] + 0.62, p[2]], 0.08, 0.42, 0.13, GREY, 10, false, LAYER.metal)
      }
    })
  })
  roof(m, b.ring, top + 0.08, hex(between([0xa9a49a, 0x8a857c, 0xb7b1a5], r())))
}
