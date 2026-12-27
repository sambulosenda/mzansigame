/** The car for hire: an open two-seater in sea green, with round wings, a chrome grille and tan seats. No particular make. It faces +x and the driver sits on the right, as people do here. */
import { BufferAttribute, BufferGeometry } from 'three'
import { arch, loft } from '../city/loft'
import type { Axles } from '../city/loft'
import { Mesher, hex } from '../city/mesher'
import type { Rgb, V3 } from '../city/mesher'
import { placePlate } from '../city/plates'
import { LAYER } from '../city/surfaces'
import type { Pt } from '../shared/geometry'

export const AXLES: Axles = { front: 1.26, back: -1.24, out: 0.755, r: 0.315 }
const PAINT = hex(0x2f9a96), CHROME = hex(0xd3d7d8), TAN = hex(0xa9713f), DEEP = hex(0x7a4d2a), BLACK = hex(0x17181a), CARPET = hex(0x3a2a20), CREAM = hex(0xefe6d2), AXIS: Pt = [1, 0]
/** [x, half width, bottom, top of the wing, middle of the lid]. */
const LINES = [
  [2.02, 0.42, 0.36, 0.52, 0.54], [1.98, 0.58, 0.31, 0.6, 0.62], [1.86, 0.71, 0.27, 0.69, 0.69], [1.62, 0.78, 0.24, 0.775, 0.76], [1.26, 0.805, 0.22, 0.825, 0.83], [0.9, 0.785, 0.2, 0.81, 0.875], [0.5, 0.765, 0.19, 0.795, 0.905],
  [0.1, 0.765, 0.19, 0.76, 0.86], [-0.3, 0.775, 0.19, 0.745, 0.85], [-0.75, 0.795, 0.2, 0.795, 0.865], [-1.2, 0.81, 0.22, 0.85, 0.88], [-1.6, 0.775, 0.25, 0.805, 0.83], [-1.88, 0.69, 0.29, 0.71, 0.725], [-2.0, 0.56, 0.34, 0.6, 0.61], [-2.04, 0.4, 0.38, 0.52, 0.53],
]
function lineAt(x: number) {
  let i = 0
  while (i < LINES.length - 2 && x < LINES[i + 1][0]) i++
  const p = LINES[Math.max(0, i - 1)], a = LINES[i], b = LINES[i + 1], q = LINES[Math.min(LINES.length - 1, i + 2)], t = (a[0] - x) / (a[0] - b[0]), span = a[0] - b[0]
  return a.map((v, k) => { if (!k) return x; const m = ((b[k] - p[k]) / (p[0] - b[0] || 1)) * span * (p === a ? 0.6 : 1), n = ((q[k] - v) / (a[0] - q[0] || 1)) * span * (q === b ? 0.6 : 1), s = t * t, c = s * t; return v * (2 * c - 3 * s + 1) + m * (c - 2 * s + t) + b[k] * (3 * s - 2 * c) + n * (c - s) })
}
/** Where the seats are open to the sky. */
const OPEN: Pt = [0.34, -0.82], INNER = 0.62
function ring(x: number): V3[] {
  const [, w, low, wing, lid] = lineAt(x), wide = AXLES.r + 0.05, at = [AXLES.front, AXLES.back].find((v) => Math.abs(x - v) < wide), sill = at === undefined ? low : Math.max(low, AXLES.r + Math.sqrt(wide ** 2 - (x - at) ** 2)), mid = sill + (wing - sill) * 0.5
  const half: Pt[] = [[sill, w * 0.88], [sill + Math.min(0.07, (wing - sill) * 0.2), w * 0.975], [mid, w], [sill + (wing - sill) * 0.8, w * 0.985], [wing - 0.018, w * 0.93], [wing, w * 0.86], [wing + (lid - wing) * 0.25, INNER / 0.79 * w], [wing + (lid - wing) * 0.62, w * 0.5], [lid - 0.004, w * 0.24], [lid, 0]]
  return [...half.map(([y, z]): V3 => [x, y, z]), ...half.slice(0, -1).reverse().map(([y, z]): V3 => [x, y, -z])]
}
/** A round thing facing along x: lamps, dials and the wheel. */
const round = (x: number, y: number, z: number, r: number, n = 20): V3[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [x, y + Math.sin(a) * r, z + Math.cos(a) * r] })
const disc = (m: Mesher, p: V3[], c: V3, ahead: boolean, colour: Rgb, layer: number) => p.forEach((q, i) => { const e = p[(i + 1) % p.length]; m.face(c, ahead ? e : q, ahead ? q : e, colour, layer) })
const bar = (m: Mesher, a: V3, b: V3, r: number, colour: Rgb, layer: number, n = 8) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), u = d.map((v) => v / l), s = Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], p = [u[1] * s[2] - u[2] * s[1], u[2] * s[0] - u[0] * s[2], u[0] * s[1] - u[1] * s[0]], pl = Math.hypot(...p), e = p.map((v) => v / pl), f = [u[1] * e[2] - u[2] * e[1], u[2] * e[0] - u[0] * e[2], u[0] * e[1] - u[1] * e[0]]
  const at = (c: V3) => Array.from({ length: n }, (_, i): V3 => { const t = (i / n) * Math.PI * 2; return [0, 1, 2].map((k) => c[k] + (e[k] * Math.cos(t) + f[k] * Math.sin(t)) * r) as V3 })
  loft(m, [at(a), at(b)], () => ({ colour, layer }))
}

/** Where the driver's hips are, and the hub of the wheel in front of them. */
export const SEAT: V3 = [-0.42, 0.42, 0.34], HUB: V3 = [0.16, 0.86, 0.34]
export function roadster() {
  const m = new Mesher(), xs = new Set<number>(LINES.map((l) => l[0]))
  for (let x = 2; x > -2.02; x -= 0.09) xs.add(x)
  for (const at of [AXLES.front, AXLES.back]) for (let k = 0; k <= 14; k++) xs.add(at + Math.cos((k / 14) * Math.PI) * (AXLES.r + 0.05))
  for (const x of OPEN) xs.add(x)
  const list = [...xs].sort((a, b) => b - a).filter((x, i, all) => !i || all[i - 1] - x > 0.004 || OPEN.includes(x)), rings = list.map(ring), last = rings[0].length - 1
  loft(m, rings, (i, j) => { const k = Math.min(j, last - 1 - j); return k >= 6 && list[i] <= OPEN[0] && list[i + 1] >= OPEN[1] ? null : k === 0 ? { colour: BLACK } : { colour: PAINT, layer: LAYER.gloss } }, false)
  disc(m, rings[0], [2.02, 0.45, 0], true, PAINT, LAYER.gloss); disc(m, rings[rings.length - 1], [-2.04, 0.45, 0], false, PAINT, LAYER.gloss)
  for (const x of [AXLES.front, AXLES.back]) for (const s of [-1, 1]) arch(m, x, AXLES.out * s, AXLES.r)

  // Inside: floor, padded sides, dashboard, two seats and the shelf behind them.
  const [x0, x1] = OPEN, long = x0 - x1, mid = (x0 + x1) / 2
  m.box([mid, 0.24, 0], AXIS, [long + 0.6, 0.03, 1.28], CARPET, 't')
  const lip = (x: number) => ring(x)[6]
  for (let i = 0; i < 12; i++) {
    const a = x0 - (long * i) / 12, b = x0 - (long * (i + 1)) / 12, [, ya, za] = lip(a), [, yb, zb] = lip(b)
    for (const s of [1, -1]) {
      const q: [V3, V3, V3, V3] = [[a, 0.26, za * s], [b, 0.26, zb * s], [b, yb, zb * s], [a, ya, za * s]]
      if (s > 0) m.quad(q[0], q[1], q[2], q[3], TAN, LAYER.stucco); else m.quad(q[1], q[0], q[3], q[2], TAN, LAYER.stucco)
      bar(m, [a, ya + 0.006, za * s], [b, yb + 0.006, zb * s], 0.024, DEEP, LAYER.stucco)
    }
  }
  m.quad([x0, 0.26, 0.64], [x0, 0.26, -0.64], [x0, 0.87, -0.6], [x0, 0.87, 0.6], PAINT, LAYER.gloss)
  m.quad([x1, 0.26, -0.64], [x1, 0.26, 0.64], [x1, 0.85, 0.62], [x1, 0.85, -0.62], TAN, LAYER.stucco)
  bar(m, [x0 - 0.01, 0.885, -0.6], [x0 - 0.01, 0.885, 0.6], 0.03, DEEP, LAYER.stucco); bar(m, [x1, 0.868, -0.6], [x1, 0.868, 0.6], 0.03, DEEP, LAYER.stucco)
  for (const z of [0.34, 0.14, -0.02]) { const r = z > 0.3 ? 0.062 : 0.045; disc(m, round(x0 - 0.012, 0.74, z, r + 0.008), [x0 - 0.012, 0.74, z], false, CHROME, LAYER.metal); disc(m, round(x0 - 0.016, 0.74, z, r), [x0 - 0.016, 0.74, z], false, CREAM, LAYER.plain) }
  for (const z of [0.34, -0.34]) {
    const cushion: [number, number, number][] = [[-0.16, 0.36, 0.24], [-0.2, 0.41, 0.25], [-0.6, 0.38, 0.25]]
    for (let i = 0; i < 5; i++) { const w = 0.094, c = z + (i - 2) * w; bar(m, [cushion[0][0], cushion[0][1], c], [cushion[2][0], cushion[2][1], c], 0.055, i % 2 ? TAN : DEEP, LAYER.stucco); bar(m, [-0.6, 0.4, c], [-0.76, 0.92, c], 0.052, i % 2 ? TAN : DEEP, LAYER.stucco) }
    bar(m, [-0.765, 0.93, z - 0.21], [-0.765, 0.93, z + 0.21], 0.055, TAN, LAYER.stucco)
  }
  // The wheel leans back towards the driver.
  const lean = 0.42, rim = Array.from({ length: 24 }, (_, i): V3 => { const a = (i / 24) * Math.PI * 2, r = 0.185; return [HUB[0] + Math.sin(a) * r * lean, HUB[1] + Math.sin(a) * r * 0.9, HUB[2] + Math.cos(a) * r] })
  rim.forEach((p, i) => bar(m, p, rim[(i + 1) % 24], 0.013, hex(0x5a3317), LAYER.gloss, 6))
  for (const i of [1, 11, 18]) bar(m, HUB, rim[i], 0.009, CHROME, LAYER.metal, 6)
  bar(m, HUB, [x0, 0.7, HUB[2]], 0.022, BLACK, LAYER.plain)

  // Windscreen frame.
  const foot = 0.42, head = 0.24, low = 0.89, top = 1.2, z0 = 0.62, z1 = 0.55
  bar(m, [foot, low, z0], [head, top, z1], 0.014, CHROME, LAYER.metal); bar(m, [foot, low, -z0], [head, top, -z1], 0.014, CHROME, LAYER.metal); bar(m, [head, top, -z1], [head, top, z1], 0.014, CHROME, LAYER.metal); bar(m, [foot, low, -z0], [foot, low, z0], 0.014, CHROME, LAYER.metal)
  bar(m, [head - 0.05, top - 0.05, -0.1], [head - 0.05, top - 0.05, 0.1], 0.026, CHROME, LAYER.metal)

  // Grille, lamps, bumpers and trim.
  const oval = (x: number, w: number, h: number) => Array.from({ length: 28 }, (_, i): V3 => { const a = (i / 28) * Math.PI * 2; return [x, 0.485 + Math.sin(a) * h, Math.cos(a) * w] })
  disc(m, oval(2.03, 0.31, 0.105), [2.03, 0.485, 0], true, CHROME, LAYER.metal); disc(m, oval(2.036, 0.285, 0.082), [2.036, 0.485, 0], true, BLACK, LAYER.plain)
  for (let k = -6; k <= 6; k++) { const h = 0.08 * Math.sqrt(1 - (k / 7) ** 2); m.box([2.04, 0.485 - h, k * 0.041], AXIS, [0.014, h * 2, 0.011], CHROME, 'rfb', LAYER.metal) }
  for (const s of [-1, 1]) {
    const x = 1.8, z = 0.585 * s, y = 0.63
    loft(m, [round(x + 0.13, y, z, 0.112).reverse(), round(x + 0.12, y, z, 0.128).reverse(), round(x - 0.12, y, z, 0.12).reverse()].reverse(), (i) => ({ colour: i ? CHROME : PAINT, layer: i ? LAYER.metal : LAYER.gloss }))
    disc(m, round(x + 0.13, y, z, 0.112), [x + 0.155, y, z], true, hex(0xf3f3ea), LAYER.glow)
    disc(m, round(1.985, 0.42, 0.47 * s, 0.036), [1.995, 0.42, 0.47 * s], true, hex(0xd8821e), LAYER.gloss)
    for (const [y2, r, c] of [[0.6, 0.05, 0xa01616], [0.49, 0.034, 0xd8821e]] as const) { disc(m, round(-2.0, y2, 0.5 * s, r + 0.01), [-2.0, y2, 0.5 * s], false, CHROME, LAYER.metal); disc(m, round(-2.012, y2, 0.5 * s, r), [-2.03, y2, 0.5 * s], false, hex(c), LAYER.glow) }
    // Mirrors on the wings and a strip along the doors.
    bar(m, [0.5, 0.8, 0.7 * s], [0.47, 0.93, 0.76 * s], 0.008, CHROME, LAYER.metal, 6); disc(m, round(0.46, 0.96, 0.78 * s, 0.055), [0.46, 0.96, 0.78 * s], false, CHROME, LAYER.metal); disc(m, round(0.462, 0.96, 0.78 * s, 0.058), [0.485, 0.96, 0.78 * s], true, CHROME, LAYER.metal)
    for (let x2 = 0.86; x2 > -0.84; x2 -= 0.17) { const q = (v: number) => ring(v)[2]; const a = q(x2), b = q(x2 - 0.17); bar(m, [a[0], 0.53, (a[2] + 0.002) * s], [b[0], 0.53, (b[2] + 0.002) * s], 0.009, CHROME, LAYER.metal, 6) }
    for (const x2 of [0.33, -0.6]) m.box([x2, 0.27, 0.772 * s], AXIS, [0.008, 0.47, 0.012], BLACK, 'fb')
    m.box([-0.46, 0.62, 0.785 * s], AXIS, [0.13, 0.02, 0.03], CHROME, 'fblrtu', LAYER.metal)
  }
  for (const [end, x, y] of [[1, 2.1, 0.36], [-1, -2.12, 0.4]] as const) {
    const p = (z: number): V3 => [x - end * 0.24 * (Math.abs(z) / 0.74) ** 3, y, z]
    for (let z = -0.74; z < 0.73; z += 0.148) bar(m, p(z), p(z + 0.148), 0.04, CHROME, LAYER.metal, 10)
    for (const z of [-0.34, 0.34]) bar(m, [p(z)[0] + end * 0.03, y - 0.08, z], [p(z)[0] + end * 0.03, y + 0.1, z], 0.026, CHROME, LAYER.metal)
    const low = y - 0.05 + (end < 0 ? 0.1 : -0.03), face = x + end * 0.053, z = end * 0.24
    m.box([x + end * 0.045, low, 0], AXIS, [0.012, 0.11, 0.5], hex(0xf1efe8), end > 0 ? 'rfbtu' : 'lfbtu')
    m.quad([face, low + 0.003, z], [face, low + 0.003, -z], [face, low + 0.107, -z], [face, low + 0.107, z], [1, 1, 1], LAYER.plates, placePlate('CA 026·514'))
  }
  // The line of the boot and its handle.
  for (const s of [-1, 1]) bar(m, [-1.02, 0.884, 0.36 * s], [-1.82, 0.752, 0.33 * s], 0.003, BLACK, LAYER.plain, 4)
  bar(m, [-1.02, 0.892, -0.36], [-1.02, 0.892, 0.36], 0.003, BLACK, LAYER.plain, 4); bar(m, [-1.93, 0.67, -0.07], [-1.93, 0.67, 0.07], 0.012, CHROME, LAYER.metal, 6)
  return m.build()
}
/** The glass of the windscreen, which is seen through. */
export function screenGeometry() {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array([0.42, 0.89, 0.62, 0.42, 0.89, -0.62, 0.24, 1.2, -0.55, 0.24, 1.2, 0.55]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals()
  return g
}
