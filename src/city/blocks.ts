/** Shapes for the office blocks of Long Street that the rules for the street can't make. docs/reference-photos.md says which photographs they follow. */
import { WALL } from '../shared/format'
import { orientedBox } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { Building } from './data'
import { Face, canopy, edgeOf, pane, pierced, shopBay, windowBay } from './kit'
import type { Hole, Skin } from './kit'
import { hex, shade } from './mesher'
import type { Mesher, Rgb } from './mesher'
import { LAYER } from './surfaces'

export type Arcade = {
  /** Metres between the pillars along the kerb, and how thick they are. */
  every: number; thick: number; colour: Rgb
  /** Height of the slab they carry. */
  slab: number
  /** Round arches spring from pillar to pillar. */
  round?: boolean
  /** Painted bands round each pillar. */
  bands?: Rgb
}

/** Covered pavement in front of the shops: pillars along the kerb carrying a deep slab, or a row of wide round arches. */
export function arcade(f: Face, first: number, deep: number, spec: Arcade, heightAt: (x: number, z: number) => number) {
  const { every, thick, colour, slab, round, bands } = spec, L = f.len, n = Math.max(1, Math.round(L / every)), wide = L / n, w = thick / 2, under = first - 0.25, top = under + slab, dark = shade(colour, 0.62), { m } = f
  const springing = under - (round ? 1.5 : 0)
  for (let i = 0; i <= n; i++) {
    const s = Math.min(L - w, Math.max(w, i * wide)), [x, , z] = f.at(s, 0, deep - w), foot = heightAt(x, z) - 0.05
    m.box([x, foot, z], f.along, [thick, springing - foot, thick], colour, 'fblr', LAYER.concrete)
    if (bands) for (const y of [foot + 1.4, foot + 2.9]) f.block(s - w - 0.03, s + w + 0.03, y, y + 0.55, deep - thick - 0.03, deep + 0.03, bands, 'fblr', LAYER.concrete)
  }
  if (!round) f.block(0, L, under, top, 0, deep, colour, 'flrtu', LAYER.concrete)
  else {
    const steps = 10, r = wide / 2 - w, high = Math.min(r, first + slab - springing - 0.5), lid = springing + high + 0.45
    for (let i = 0; i < n; i++) {
      const c = (i + 0.5) * wide, at = (k: number): [number, number] => { const a = Math.PI * (1 - k / steps); return [c + Math.cos(a) * r, springing + Math.sin(a) * high] }
      for (const [l, h] of [[c - wide / 2, c - r], [c + r, c + wide / 2]]) f.panel(l, h, springing, lid, deep, colour, LAYER.concrete)
      for (let k = 0; k < steps; k++) {
        const [p, q] = [at(k), at(k + 1)]
        m.quad(f.at(p[0], p[1], deep), f.at(q[0], q[1], deep), f.at(q[0], lid, deep), f.at(p[0], lid, deep), colour, LAYER.concrete)
        m.quad(f.at(p[0], p[1], 0), f.at(q[0], q[1], 0), f.at(q[0], q[1], deep), f.at(p[0], p[1], deep), dark, LAYER.concrete)
      }
    }
    f.shelf(0, L, lid, 0, deep, shade(colour, 0.9), LAYER.concrete)
    f.block(0, L, lid, lid + 0.18, 0, deep + 0.06, shade(colour, 1.15), 'flrtu', LAYER.concrete)
  }
  for (let s = 1.6; s < L - 0.6; s += 3.2) f.shelf(s - 0.5, s + 0.5, (round ? first : under) - 0.01, deep * 0.45, deep * 0.45 + 0.12, hex(0xfff3d6), LAYER.plain, true)
}

/** Canopy whose edge hangs in shallow scallops, one to a bay. */
export function wavyCanopy(f: Face, y: number, deep: number, bays: number, colour: Rgb) {
  const wide = f.len / bays, steps = 6, { m } = f
  const low = (k: number) => y - 0.5 * Math.sin((k / steps) * Math.PI)
  f.shelf(0, f.len, y + 0.5, 0, deep, shade(colour, 0.95), LAYER.concrete)
  for (let i = 0; i < bays; i++) for (let k = 0; k < steps; k++) {
    const [s, t] = [(i + k / steps) * wide, (i + (k + 1) / steps) * wide]
    m.quad(f.at(s, low(k), deep), f.at(t, low(k + 1), deep), f.at(t, y + 0.5, deep), f.at(s, y + 0.5, deep), colour, LAYER.concrete)
    m.quad(f.at(s, low(k), 0), f.at(t, low(k + 1), 0), f.at(t, low(k + 1), deep), f.at(s, low(k), deep), shade(colour, 0.7), LAYER.concrete)
  }
}

/** Office bay between upright ribs, with a dark panel under the window and a round head on the top floor. */
export function ribbedBay(f: Face, s0: number, s1: number, y0: number, y1: number, skin: Skin, panel: Rgb, seed: number, head: boolean) {
  const h: Hole = { l: s0 + 0.2, r: s1 - 0.2, b: y0 + 1.1, t: y1 - (head ? 0.3 : 0.08), deep: 0.16, arch: head }
  pierced(f, s0, s1, y0, y1, h, skin)
  pane(f, h, -0.14, [s0, y0, s1 - s0, y1 - y0, seed % 97, seed % 61])
  f.panel(h.l, h.r, y0, h.b - 0.05, 0.012, panel, LAYER.concrete)
  f.block((s0 + s1) / 2 - 0.03, (s0 + s1) / 2 + 0.03, h.b, h.t - (head ? 0.2 : 0), -0.12, -0.07, skin.frame, 'flr', LAYER.metal)
  f.block(s0 - 0.17, s0 + 0.17, y0, y1, 0, 0.42, skin.colour, 'flr', skin.layer)
}

/** Tall window in a flat panel, with a dark hood slanting out from one side of it. */
export function slantBay(f: Face, s0: number, s1: number, y0: number, y1: number, skin: Skin, hood: Rgb, seed: number, shift: number) {
  const c = (s0 + s1) / 2 + shift, w = 0.62, h: Hole = { l: c - w, r: c + w, b: y0 + 0.55, t: y1 - 0.65, deep: 0.2 }, { m } = f
  pierced(f, s0, s1, y0, y1, h, skin)
  pane(f, h, -0.18, [s0, y0, s1 - s0, y1 - y0, seed % 97, seed % 61])
  f.block(c - 0.03, c + 0.03, h.b, h.t, -0.16, -0.12, skin.frame, 'flr', LAYER.metal)
  const out = 0.42, l = h.l - 0.5
  m.quad(f.at(l, h.b, 0.01), f.at(h.l, h.b, out), f.at(h.l, h.t, out), f.at(l, h.t, 0.01), hood, LAYER.metal)
  m.quad(f.at(h.l, h.b, out), f.at(h.l, h.b, 0), f.at(h.l, h.t, 0), f.at(h.l, h.t, out), shade(hood, 0.6), LAYER.metal)
  m.face(f.at(l, h.t, 0.01), f.at(h.l, h.t, out), f.at(h.l, h.t, 0.01), hood, LAYER.metal)
  m.face(f.at(l, h.b, 0.01), f.at(h.l, h.b, 0.01), f.at(h.l, h.b, out), shade(hood, 0.6), LAYER.metal)
  f.panel(s0, s1, y0, y0 + 0.04, 0.006, shade(skin.colour, 0.6), LAYER.plain)
}

/** Window in a concrete box standing out from the wall, over a grille, between brick panels. */
export function boxedBay(f: Face, s0: number, s1: number, y0: number, y1: number, skin: Skin, box: Rgb, seed: number) {
  const c = (s0 + s1) / 2, w = (s1 - s0) * 0.3, out = 0.5, h: Hole = { l: c - w, r: c + w, b: y0 + 1.15, t: y1 - 0.4, deep: 0.1 }
  pierced(f, s0, s1, y0, y1, h, skin)
  pane(f, h, -0.08, [s0, y0, s1 - s0, y1 - y0, seed % 97, seed % 61])
  f.block(c - 0.03, c + 0.03, h.b, h.t, -0.06, -0.02, skin.frame, 'flr', LAYER.metal)
  f.panel(h.l, h.r, y0 + 0.5, h.b, 0.06, shade(box, 0.55), LAYER.metal)
  for (const s of [h.l - 0.1, h.r + 0.1]) f.block(s - 0.1, s + 0.1, y0 + 0.4, h.t, 0, out, box, 'flrtu', LAYER.concrete)
  f.block(h.l - 0.2, h.r + 0.2, y0 + 0.25, y0 + 0.5, 0, out + 0.15, box, 'flrtu', LAYER.concrete)
  f.block(s0, s1, y1 - 0.28, y1 - 0.1, 0, 0.12, box, 'ftu', LAYER.concrete)
  f.block(s0 - 0.12, s0 + 0.12, y0, y1, 0, 0.12, box, 'flr', LAYER.concrete)
}

/** Deep white frame standing out round every window of a front, with sloping blinds under each floor where a colour is given. */
export function eggCrate(f: Face, first: number, high: number, storeys: number, bays: number, colour: Rgb, blinds?: Rgb) {
  const L = f.len, wide = L / bays, top = first + storeys * high, deep = 0.9
  for (let k = 0; k <= bays; k++) f.block(Math.max(0, k * wide - 0.13), Math.min(L, k * wide + 0.13), first, top, 0, deep, colour, 'flr', LAYER.stucco)
  for (let s = 0; s <= storeys; s++) {
    const y = first + s * high
    f.block(0, L, y - 0.11, y + 0.11, 0, deep, colour, 'flrtu', LAYER.stucco)
    if (blinds && s) for (let k = 0; k < bays; k++) {
      const [l, r] = [k * wide + 0.15, (k + 1) * wide - 0.15]
      f.m.quad(f.at(l, y - 0.95, deep - 0.05), f.at(r, y - 0.95, deep - 0.05), f.at(r, y - 0.13, 0.35), f.at(l, y - 0.13, 0.35), blinds, LAYER.stucco)
    }
  }
}

/** White steel tubes leaning this way and that in front of upright concrete ribs. */
export function lattice(f: Face, first: number, top: number, bays: number, rib: Rgb, tube: Rgb) {
  const L = f.len, { m } = f, o = 1.15
  for (let k = 0; k <= bays * 2; k++) { const s = Math.min(L - 0.18, (k * L) / (bays * 2)); f.block(s, s + 0.18, first, top, 0, 0.5, rib, 'flr', LAYER.concrete) }
  const rod = (a: [number, number], b: [number, number]) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]), [x, y] = [((a[1] - b[1]) / long) * 0.1, ((b[0] - a[0]) / long) * 0.1]
    const at = (p: [number, number], side: number, out: number) => f.at(p[0] + x * side, p[1] + y * side, out)
    m.quad(at(a, -1, o), at(b, -1, o), at(b, 1, o), at(a, 1, o), tube, LAYER.gloss)
    m.quad(at(a, 1, o), at(b, 1, o), at(b, 1, o - 0.18), at(a, 1, o - 0.18), tube, LAYER.gloss)
    m.quad(at(a, -1, o - 0.18), at(b, -1, o - 0.18), at(b, -1, o), at(a, -1, o), shade(tube, 0.7), LAYER.gloss)
  }
  const foot = first + 0.9, up = top + 0.5, high = up - foot, lean = [0.42, -0.3, 0.55, -0.48, 0.36, -0.6], n = Math.round(L / 5.2)
  for (const y of [foot, foot + high * 0.44, up]) rod([0.1, y], [L - 0.1, y])
  for (const s of [0.1, L - 0.1]) rod([s, foot], [s + 0.001, up])
  // Each tube is cut off where it would leave the front.
  for (let k = 0; k <= n; k++) for (const turn of [0, 3]) {
    const s = (k * L) / n, d = lean[(k + turn) % lean.length] * high * 0.55, t = d > 0 ? Math.min(1, (L - 0.1 - s) / d) : Math.min(1, (s - 0.1) / -d)
    if (t > 0.05) { const a: [number, number] = [s, foot], b: [number, number] = [s + d * t, foot + high * t]; if (d < 0) rod([b[0], b[1]], a); else rod(a, b) }
  }
}

/** Screens of dark upright slats, one to a floor of each bay, some standing further out than others. */
export function louvres(f: Face, first: number, high: number, storeys: number, bays: number, colour: Rgb) {
  const wide = f.len / bays
  for (let s = 0; s < storeys; s++) for (let k = 0; k < bays; k++) {
    if ((k * 5 + s * 3) % 7 === 0) continue
    const y = first + s * high, o = 0.45 + ((k + s * 2) % 3) * 0.2, l = k * wide + 0.04, r = (k + 1) * wide - 0.04, n = Math.max(2, Math.round((r - l) / 0.42))
    for (let i = 0; i < n; i++) { const at = l + ((i + 0.5) * (r - l)) / n; f.block(at - 0.07, at + 0.07, y + 0.1, y + high - 0.25, o - 0.12, o, colour, 'flr', LAYER.metal) }
    for (const h of [0.1, high - 0.25]) f.block(l, r, y + h - 0.05, y + h + 0.05, 0, o, shade(colour, 0.8), 'ftu', LAYER.metal)
  }
}

/** Bands of glass round a corner made of many short walls. */
export function turning(f: Face, first: number, high: number, storeys: number, glass: Rgb, sill: Rgb) {
  for (let s = 0; s < storeys; s++) {
    const y = first + s * high
    f.panel(0, f.len, y + high * 0.42, y + high * 0.86, 0.01, glass, LAYER.metal)
    f.block(0, f.len, y - 0.1, y + high * 0.36, 0, 0.3, sill, 'ftu', LAYER.concrete)
  }
}

/** The block at the foot of the street: shops, three decks of parking behind grey screens, and a tower set back on its roof. */
export function parkingBlock(m: Mesher, b: Building, heightAt: (x: number, z: number) => number, roof: (m: Mesher, ring: Pt[], y: number, colour: Rgb, layer?: number) => void, detail: boolean) {
  const grey = hex(0x74797e), pale = hex(0xc6c9c8), dark = hex(0x2b2e31), white = hex(0xd9d5c6), frame = hex(0x3a3f42)
  const street = b.base + 5, sill = street + 3, deck = sill + 9.6, top = b.base + b.height
  const skin: Skin = { colour: grey, layer: LAYER.concrete, trim: pale, frame }
  b.ring.forEach((_, i) => {
    const e = edgeOf(b.ring, i), f = new Face(m, e), L = e.len, level = Math.max(heightAt(...e.a), heightAt(...e.b)) + 0.16, bottom = Math.min(heightAt(...e.a), heightAt(...e.b)) - 0.4
    if (L < 0.05) return
    const front = Number(b.w[i]) >= WALL.street
    f.panel(0, L, bottom, level, 0, grey, LAYER.granite, undefined, 0.7)
    if (!front || !detail) return f.panel(0, L, level, deck + 0.9, 0, front ? shade(grey, 0.8) : grey, LAYER.concrete)
    const n = Math.max(1, Math.round(L / 3.8)), wide = L / n
    for (let k = 0; k < n; k++) shopBay(f, k * wide, (k + 1) * wide, level, street, 'modern', { ...skin, frame: dark }, k % 3, k * 13 + i, k % 7 === 2)
    f.panel(0, L, street, deck + 0.9, 0, grey, LAYER.concrete)
    canopy(f, street - 0.4, Number(b.w[i]) === WALL.longStreet ? 2.2 : 1.4, pale)
    for (let s = 0; s < 3; s++) {
      const y = sill + s * 3.2
      f.panel(1.2, L - 1.2, y, y + 2.75, 0.02, dark, LAYER.metal)
      for (let k = 0.45; k < 2.7; k += 0.45) f.block(1.2, L - 1.2, y + k - 0.05, y + k + 0.05, 0.05, 0.18, grey, 'ftu', LAYER.metal)
      for (let k = 1.2; k < L - 1.1; k += 1.6) f.block(k, k + 0.09, y, y + 2.75, 0.1, 0.24, pale, 'flr', LAYER.metal)
      f.block(1, L - 1, y - 0.22, y, 0, 0.4, pale, 'flrtu', LAYER.metal)
    }
    f.block(0, L, deck + 0.4, deck + 0.9, -0.25, 0.5, frame, 'fblrtu', LAYER.metal)
  })
  roof(m, b.ring, deck + 0.7, hex(0x8a857c))
  const { centre: [cx, cz], axis: [ux, uz], half: [l, w] } = orientedBox(b.ring), [p, q] = [l * 0.62, w * 0.62]
  const at = (s: number, t: number): Pt => [cx + ux * s - uz * t, cz + uz * s + ux * t], ring = [at(-p, -q), at(p, -q), at(p, q), at(-p, q)]
  const storeys = Math.round((top - deck) / 3.3), high = (top - deck) / storeys, tower: Skin = { colour: white, layer: LAYER.concrete, trim: white, frame: hex(0x6a5a44) }
  ring.forEach((_, i) => {
    const e = edgeOf(ring, i), f = new Face(m, e), L = e.len, n = Math.round(L / 5.2), wide = L / n
    for (let s = 0; s < storeys; s++) {
      const y = deck + s * high
      if (!detail) f.panel(0, L, y, y + high, 0, white, LAYER.officeRow, [0, 0, n, 1])
      else for (let k = 0; k < n; k++) windowBay(f, k * wide, (k + 1) * wide, y, y + high, 'strip', tower, k * 13 + s * 29 + i, false)
      f.block(0, L, y - 0.1, y + high * 0.22, 0, 0.35, white, 'ftu', LAYER.concrete)
    }
    for (let k = 0; k <= n; k++) f.block(Math.max(0, k * wide - 0.3), Math.min(L, k * wide + 0.3), deck, top + 0.6, 0, 0.75, shade(white, 0.86), 'flrt', LAYER.concrete)
    f.block(0, L, top, top + 0.9, -0.25, 0.4, white, 'fblrtu', LAYER.concrete)
  })
  roof(m, ring, top + 0.02, hex(0xa9a49a))
}
