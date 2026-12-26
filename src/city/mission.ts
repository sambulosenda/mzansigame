/** The mission church at 40 Long Street, now a museum: its whole Long Street front, shaped from Mapillary photographs (docs/reference-photos.md). */
import { Face, bars, cornice, pane, pierced } from './kit'
import type { Hole, Skin } from './kit'
import { hex, shade } from './mesher'
import type { Rgb } from './mesher'
import { LAYER } from './surfaces'

const SAND = hex(0xd2bd92), CREAM = hex(0xeee8d8), BROWN = hex(0x5c4a42), DOOR = hex(0x26382f)

/** Moulded band following the round head of an opening. */
function archBand(f: Face, h: Hole, wide: number, out: number) {
  const c = (h.l + h.r) / 2, w = (h.r - h.l) / 2, spring = h.t - w * 0.9
  const at = (i: number, r: number, o: number) => { const a = (i / 12) * Math.PI; return f.at(c + Math.cos(a) * (w + r), spring + Math.sin(a) * (w * 0.9 + r), o) }
  for (let k = 0; k < 12; k++) {
    f.m.quad(at(k, 0, out), at(k, wide, out), at(k + 1, wide, out), at(k + 1, 0, out), CREAM, LAYER.stucco)
    f.m.quad(at(k, wide, out), at(k, wide, 0), at(k + 1, wide, 0), at(k + 1, wide, out), CREAM, LAYER.stucco)
  }
  return spring
}

function urn(f: Face, s: number, y: number, big: number) {
  f.block(s - 0.28 * big, s + 0.28 * big, y, y + 0.3 * big, -0.4, -0.4 + 0.56 * big, CREAM, 'fblrt', LAYER.stucco)
  const at = (h: number) => f.at(s, y + h * big, -0.4 + 0.28 * big), { m } = f
  m.column(at(0.3), 0.1 * big, 0.3 * big, 0.35 * big, CREAM, 10, false, LAYER.stucco)
  m.column(at(0.65), 0.3 * big, 0.3 * big, 0.2 * big, CREAM, 10, true, LAYER.stucco)
  m.column(at(0.85), 0.24 * big, 0.03, 0.4 * big, CREAM, 10, false, LAYER.stucco)
}

/** Three tall bays between fluted pilasters, under a scrolled gable with an oval vent and urns. */
export function missionFront(f: Face, foot: number, level: number, top: number, seed: number) {
  const L = f.len, { m } = f, dado = level + 1.9, skin: Skin = { colour: SAND, layer: LAYER.stucco, trim: CREAM, frame: CREAM }
  const edges = [0, L * 0.35, L * 0.65, L]
  f.panel(0, L, foot, level, 0.02, BROWN, LAYER.stucco)
  for (let k = 0; k < 3; k++) {
    const [s0, s1] = [edges[k], edges[k + 1]], c = (s0 + s1) / 2, middle = k === 1, w = 1.12
    const high: Hole = { l: c - w, r: c + w, b: top - 5.1, t: top - 1.75, deep: 0.3, arch: true }, split = high.b - 0.5
    pierced(f, s0, s1, split, top, high, skin)
    pane(f, high, -0.27, [s0, split, s1 - s0, 4, seed % 97, k])
    bars(f, high, -0.23, 5, 6, 0.05, CREAM)
    const spring = archBand(f, high, 0.32, 0.12)
    for (const s of [high.l - 0.32, high.r]) f.block(s, s + 0.32, middle ? level : dado, spring, 0, 0.12, CREAM, 'flr', LAYER.stucco)
    f.block(c - 0.16, c + 0.16, high.t - 0.05, high.t + 0.42, 0, 0.2, CREAM, 'flrtu', LAYER.stucco)
    if (middle) {
      // Tall green double door up two steps.
      const door: Hole = { l: c - w, r: c + w, b: level + 0.3, t: split - 0.35, deep: 0.45 }
      pierced(f, s0, s1, level, split, door, skin)
      f.panel(door.l, door.r, door.b, door.t, -0.43, DOOR, LAYER.gloss)
      f.block(c - 0.03, c + 0.03, door.b, door.t, -0.43, -0.37, shade(DOOR, 0.6), 'flr', LAYER.gloss)
      for (const s of [door.l + 0.2, c + 0.14]) for (const [a, b] of [[0.08, 0.42], [0.48, 0.92]]) {
        const y = (h: number) => door.b + (door.t - door.b) * h
        f.block(s, s + w - 0.34, y(a), y(b), -0.43, -0.39, shade(DOOR, 1.35), 'flrtu', LAYER.gloss)
      }
      f.block(door.l - 0.45, door.r + 0.45, split - 0.35, split - 0.05, 0, 0.3, CREAM, 'flrtu', LAYER.stucco)
      f.block(door.l - 0.4, door.r + 0.4, foot, level + 0.15, 0, 0.75, hex(0x77746e), 'flrt', LAYER.granite)
      f.block(door.l - 0.2, door.r + 0.2, level + 0.15, level + 0.3, 0, 0.4, hex(0x77746e), 'flrt', LAYER.granite)
    } else {
      const low: Hole = { l: c - w, r: c + w, b: dado + 0.25, t: split - 0.25, deep: 0.3 }
      pierced(f, s0, s1, level, split, low, skin)
      pane(f, low, -0.27, [s0, level, s1 - s0, 4, seed % 89, k + 3])
      bars(f, low, -0.23, 5, 4, 0.05, CREAM)
      f.block(low.l - 0.32, low.r + 0.32, dado, dado + 0.25, 0, 0.16, CREAM, 'flrtu', LAYER.stucco)
      // Brown base with a raised panel.
      f.panel(s0, s1, level, dado, 0.02, BROWN, LAYER.stucco)
      f.block(low.l, low.r, level + 0.45, dado - 0.35, 0.02, 0.07, shade(BROWN, 1.18), 'flrtu', LAYER.stucco)
    }
    // Plaster swags over the outer windows.
    if (!middle) for (let i = 0; i < 8; i++) {
      const at = (j: number, d: number) => { const t = j / 8, x = (t % 0.5) * 4 - 1; return f.at(c - 1.9 + t * 3.8, top - 1.02 - (1 - x * x) * 0.42 - d, 0.06) }
      if (i !== 3 && i !== 7) m.quad(at(i, 0.14), at(i + 1, 0.14), at(i + 1, 0), at(i, 0), CREAM, LAYER.stucco)
    }
  }
  // Fluted pilasters, in pairs beside the middle bay.
  for (const s of [0.4, edges[1] - 0.42, edges[1] + 0.38, edges[2] - 0.38, edges[2] + 0.42, L - 0.4]) {
    f.block(s - 0.36, s + 0.36, level, level + 1.1, 0, 0.3, CREAM, 'flrt', LAYER.stucco)
    f.block(s - 0.27, s + 0.27, level + 1.1, top - 0.95, 0, 0.2, CREAM, 'flr', LAYER.stucco)
    for (const x of [-0.13, 0, 0.13]) f.panel(s + x - 0.025, s + x + 0.025, level + 1.4, top - 1.3, 0.206, shade(CREAM, 0.72), LAYER.stucco)
    f.block(s - 0.38, s + 0.38, top - 0.95, top - 0.55, 0, 0.32, CREAM, 'flrtu', LAYER.stucco)
  }
  cornice(f, top - 0.4, CREAM, 1.5, true)
  gable(f, top + 0.1)
  for (const s of [0.55, L - 0.55]) {
    f.block(s - 0.5, s + 0.5, top, top + 1.1, -0.6, 0.12, SAND, 'fblr', LAYER.stucco)
    f.block(s - 0.58, s + 0.58, top + 1.1, top + 1.25, -0.68, 0.2, CREAM, 'fblrtu', LAYER.stucco)
    urn(f, s, top + 1.25, 1.1)
  }
}

/** Sweeping sides up to a round head. */
function gable(f: Face, base: number) {
  const L = f.len, c = L / 2, { m } = f, high = 5.6
  const side: [number, number][] = [[L / 2 - 1, 0], [L / 2 - 1, 0.7]]
  for (let i = 1; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); side.push([2.2 + (L / 2 - 3.2) * (1 - Math.sin(a)), 0.7 + 2.9 * (1 - Math.cos(a))]) }
  side.push([1.95, 3.7])
  for (let i = 1; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); side.push([1.95 * Math.cos(a), 3.7 + (high - 3.7) * Math.sin(a)]) }
  const at = (s: number, y: number, o: number) => f.at(c + s, base + y, o)
  for (const k of [1, -1]) for (let i = 0; i + 1 < side.length; i++) {
    const [p, q] = k > 0 ? [side[i], side[i + 1]] : [side[i + 1], side[i]], sp = p[0] * k, sq = q[0] * k
    const rim = ([s, y]: [number, number]): [number, number] => [Math.max(0, s - 0.28), Math.max(0, y - 0.24)]
    const wall = (o: number, flip: boolean, colour: Rgb) => {
      const uv: [number, number][] = [[c, base], [c + sp, base + p[1]], [c + sq, base + q[1]]]
      if (flip) m.face(at(0, 0, o), at(sq, q[1], o), at(sp, p[1], o), colour, LAYER.stucco, [uv[0], uv[2], uv[1]])
      else m.face(at(0, 0, o), at(sp, p[1], o), at(sq, q[1], o), colour, LAYER.stucco, uv)
    }
    wall(0, false, SAND)
    wall(-0.45, true, SAND)
    const [a, b] = [rim(p), rim(q)]
    m.quad(at(a[0] * k, a[1], 0.14), at(sp, p[1], 0.14), at(sq, q[1], 0.14), at(b[0] * k, b[1], 0.14), CREAM, LAYER.stucco)
    m.quad(at(sp, p[1], 0.14), at(sp, p[1], -0.5), at(sq, q[1], -0.5), at(sq, q[1], 0.14), CREAM, LAYER.stucco)
  }
  // Oval vent in a raised ring, between two thin pilasters.
  const oval = (i: number, r: number, o: number) => { const a = (i / 18) * Math.PI * 2; return at(Math.cos(a) * 0.62 * r, 3.35 + Math.sin(a) * 0.85 * r, o) }
  for (let i = 0; i < 18; i++) {
    m.face(at(0, 3.35, 0.03), oval(i, 1, 0.03), oval(i + 1, 1, 0.03), hex(0x3a3732), LAYER.stucco)
    m.quad(oval(i, 1, 0.14), oval(i, 1.36, 0.14), oval(i + 1, 1.36, 0.14), oval(i + 1, 1, 0.14), CREAM, LAYER.stucco)
  }
  for (let y = 2.75; y < 4.05; y += 0.17) { const w = 0.6 * Math.sqrt(Math.max(0, 1 - ((y - 3.35) / 0.85) ** 2)); f.block(c - w, c + w, base + y, base + y + 0.06, 0.03, 0.09, CREAM, 'ftu', LAYER.stucco) }
  for (const s of [-1.5, 1.5]) f.block(c + s - 0.2, c + s + 0.2, base, base + 3.7, 0, 0.12, CREAM, 'flrt', LAYER.stucco)
  urn(f, c, base + high, 0.8)
}
