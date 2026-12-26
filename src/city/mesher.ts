import { BufferAttribute, BufferGeometry } from 'three'
import { LAYER } from './surfaces'

export type Rgb = [number, number, number]
export type V3 = [number, number, number]

/** sRGB hex to linear colour, which is what vertex colours need. */
export const hex = (value: number): Rgb =>
  [value >> 16, (value >> 8) & 255, value & 255].map((c) => ((c / 255 + 0.055) / 1.055) ** 2.4) as Rgb
export const shade = (c: Rgb, by: number): Rgb => [c[0] * by, c[1] * by, c[2] * by]

/** The ground a box or column covers, and how far up it reaches. */
export type Block = { ring: [number, number][]; y0: number; y1: number }

/** Collects textured, coloured quads into one geometry, so a whole tile is one draw call. */
export class Mesher {
  readonly pos: number[] = []
  readonly nor: number[] = []
  private col: number[] = []
  readonly uv: number[] = []
  readonly layer: number[] = []
  private idx: number[] = []
  /** Where boxes and columns stand, kept when asked for so people can bump into them (footing.ts). */
  readonly blocks: Block[] = []

  constructor(private readonly keep = false) {}

  get empty() { return this.idx.length === 0 }

  vertex(p: V3, n: V3, c: Rgb, u: number, v: number, layer: number) {
    this.pos.push(...p); this.nor.push(...n); this.uv.push(u, v); this.layer.push(layer)
    this.col.push(...c.map((x) => Math.round(Math.min(1, Math.sqrt(x)) * 255)))
    return this.pos.length / 3 - 1
  }

  tri(a: number, b: number, c: number) { this.idx.push(a, b, c) }

  /**
   * Corners run anticlockwise seen from the front: bottom left, bottom right, top right, top left.
   * Surface coordinates default to metres, so scans keep their real size.
   */
  quad(a: V3, b: V3, c: V3, d: V3, colour: Rgb, layer: number = LAYER.plain, uv?: [number, number, number, number], low = 1) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
    const n: V3 = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
    const len = Math.hypot(...n) || 1
    n[0] /= len; n[1] /= len; n[2] /= len
    const dark = low === 1 ? colour : shade(colour, low)
    const [u0, v0, u1, v1] = uv ?? [0, 0, Math.hypot(...e1), Math.hypot(...e2)]
    const i = this.vertex(a, n, dark, u0, v0, layer)
    this.vertex(b, n, dark, u1, v0, layer)
    this.vertex(c, n, colour, u1, v1, layer)
    this.vertex(d, n, colour, u0, v1, layer)
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  /** Flat triangle, anticlockwise from the front. */
  face(a: V3, b: V3, c: V3, colour: Rgb, layer: number = LAYER.plain, uvs: [number, number][] = [[0, 0], [1, 0], [0.5, 1]]) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const n: V3 = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
    const len = Math.hypot(...n) || 1
    n[0] /= len; n[1] /= len; n[2] /= len
    const i = this.vertex(a, n, colour, ...uvs[0], layer)
    this.vertex(b, n, colour, ...uvs[1], layer)
    this.vertex(c, n, colour, ...uvs[2], layer)
    this.idx.push(i, i + 1, i + 2)
  }

  /**
   * A box standing on `centre`, turned so its length follows `axis`.
   * `sides` limits which faces are drawn: f(ront) b(ack) l(eft) r(ight) t(op) u(nder).
   */
  box(centre: V3, axis: [number, number], size: V3, colour: Rgb, sides = 'fblrt', layer: number = LAYER.plain) {
    const [ux, uz] = axis, [len, high, deep] = [size[0] / 2, size[1], size[2] / 2]
    const at = (s: number, y: number, t: number): V3 =>
      [centre[0] + ux * len * s - uz * deep * t, centre[1] + y * high, centre[2] + uz * len * s + ux * deep * t]
    this.block(centre, axis, size[0], size[2], size[1])
    if (sides.includes('f')) this.quad(at(-1, 0, 1), at(1, 0, 1), at(1, 1, 1), at(-1, 1, 1), colour, layer)
    if (sides.includes('b')) this.quad(at(1, 0, -1), at(-1, 0, -1), at(-1, 1, -1), at(1, 1, -1), colour, layer)
    if (sides.includes('r')) this.quad(at(1, 0, 1), at(1, 0, -1), at(1, 1, -1), at(1, 1, 1), colour, layer)
    if (sides.includes('l')) this.quad(at(-1, 0, -1), at(-1, 0, 1), at(-1, 1, 1), at(-1, 1, -1), colour, layer)
    if (sides.includes('t')) this.quad(at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1), colour, layer)
    if (sides.includes('u')) this.quad(at(-1, 0, -1), at(1, 0, -1), at(1, 0, 1), at(-1, 0, 1), colour, layer)
  }

  /** Something drawn another way that people should bump into: its length, depth and height. */
  block(centre: V3, [ux, uz]: [number, number], long: number, deep: number, high: number) {
    if (this.keep) this.blocks.push({ ring: ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([s, t]) => [centre[0] + (ux * long * s - uz * deep * t) / 2, centre[2] + (uz * long * s + ux * deep * t) / 2]), y0: centre[1], y1: centre[1] + high })
  }

  /** Tapered column. Set `top` to 0 for a cone. */
  column(centre: V3, bottom: number, top: number, high: number, colour: Rgb, sides = 6, cap = false, layer: number = LAYER.plain) {
    if (this.keep) {
      const r = Math.max(bottom, top)
      this.blocks.push({ ring: Array.from({ length: 6 }, (_, i) => [centre[0] + Math.cos((i * Math.PI) / 3) * r, centre[2] + Math.sin((i * Math.PI) / 3) * r]), y0: centre[1], y1: centre[1] + high })
    }
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2, b = ((i + 1) / sides) * Math.PI * 2
      const at = (t: number, r: number, y: number): V3 => [centre[0] + Math.cos(t) * r, centre[1] + y, centre[2] + Math.sin(t) * r]
      if (top > 0) this.quad(at(b, bottom, 0), at(a, bottom, 0), at(a, top, high), at(b, top, high), colour, layer)
      else this.face(at(b, bottom, 0), at(a, bottom, 0), [centre[0], centre[1] + high, centre[2]], colour, layer)
      if (cap) this.face(at(b, top, high), at(a, top, high), [centre[0], centre[1] + high, centre[2]], colour, layer)
    }
  }

  build() {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3))
    g.setAttribute('normal', new BufferAttribute(new Int8Array(this.nor.map((v) => Math.round(v * 127))), 3, true))
    g.setAttribute('color', new BufferAttribute(new Uint8Array(this.col), 3, true))
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2))
    g.setAttribute('layer', new BufferAttribute(new Uint8Array(this.layer), 1))
    g.setIndex(this.idx)
    g.computeBoundingSphere()
    return g
  }
}
