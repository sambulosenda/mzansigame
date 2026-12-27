/** Fynbos at the top: restios like stiff brown grass, round grey-green bushes, and the red crassula that flowers between the rocks in summer. All of it moves in the wind. */
import { BufferAttribute, BufferGeometry, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, MeshStandardMaterial, Sphere, Vector3 } from 'three'
import { SKY, WIND } from '../city/daylight'
import { seeded } from '../city/buildings'
import { PAVEMENT } from '../city/streets'
import { inside, signedArea } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { Mountain } from './load'
import { gapTo } from './top'

export type Kind = 'restio' | 'bush' | 'crassula'
/** One plant a metre high. The third number of `sway` is how light the leaf is. */
export function shape(kind: Kind, rich: boolean) {
  const r = seeded(kind.length, 23), pos: number[] = [], nor: number[] = [], tone: number[] = [], idx: number[] = []
  const leaf = (a: number[], b: number[], c: number[], d: number[] | null, n: number[], lo: number, hi: number) => {
    const i = pos.length / 3
    for (const [p, t] of [[a, lo], [b, lo], [c, hi], ...(d ? [[d, hi]] : [])] as [number[], number][]) { pos.push(...p); nor.push(...n); tone.push(t) }
    idx.push(i, i + 1, i + 2); if (d) idx.push(i, i + 2, i + 3)
  }
  if (kind === 'restio') for (let k = 0; k < (rich ? 46 : 20); k++) {
    const t = r() * 6.28, out = 0.1 + r() * 0.42, w = 0.011 + r() * 0.008, high = 0.6 + r() * 0.5, x = Math.cos(t), z = Math.sin(t), b = r() * 0.12, wide = rich ? w : w * 2
    const at = (h: number, s: number) => [x * (b + out * h * h) - z * s, high * h, z * (b + out * h * h) + x * s], n = [x * 0.5, 0.8, z * 0.5]
    leaf(at(0, -wide), at(0, wide), at(0.55, wide * 0.9), at(0.55, -wide * 0.9), n, 0.3, 0.8)
    leaf(at(0.55, -wide * 0.9), at(0.55, wide * 0.9), at(1, 0), null, n, 0.8, 1.15)
  } else {
    const flower = kind === 'crassula', n = flower ? 14 : rich ? 230 : 80
    for (let k = 0; k < n; k++) {
      const t = r() * 6.28, up = flower ? 0.85 : Math.acos(1 - r()) , c = Math.sin(up), e = [Math.cos(t) * c, Math.cos(up), Math.sin(t) * c], d = flower ? 1 : 0.78 + r() * 0.24, s = flower ? 0.1 : (rich ? 0.05 : 0.085) + r() * 0.035
      const p = flower ? [Math.cos(t) * r() * 0.2, 0.86 + r() * 0.12, Math.sin(t) * r() * 0.2] : [e[0] * 0.62 * d, 0.06 + e[1] * 0.86 * d, e[2] * 0.62 * d], a = r() * 6.28, u = [Math.cos(a), (r() - 0.5) * 0.7, Math.sin(a)], v = [-Math.sin(a) * 0.6, 0.8, Math.cos(a) * 0.6]
      const q = (i: number, j: number) => p.map((x, h) => x + u[h] * i * s + v[h] * j * s), light = (0.35 + 0.75 * e[1]) * (0.8 + r() * 0.4)
      leaf(q(-0.45, -1), q(0.45, -1), q(0.7, 0.4), q(-0.7, 0.4), flower ? [0, 1, 0] : e, flower ? 3 : light * 0.7, flower ? 3.2 : light)
      leaf(q(-0.7, 0.4), q(0.7, 0.4), q(0, 1.2), null, flower ? [0, 1, 0] : e, flower ? 3.2 : light, flower ? 3.4 : light * 1.1)
    }
    if (flower) for (let k = 0; k < 10; k++) { const t = k * 1.9, h = 0.1 + k * 0.075, x = Math.cos(t), z = Math.sin(t); leaf([x * 0.02, h, z * 0.02], [x * 0.1 - z * 0.05, h + 0.03, z * 0.1 + x * 0.05], [x * 0.2, h + 0.1, z * 0.2], [x * 0.1 + z * 0.05, h + 0.03, z * 0.1 - x * 0.05], [x * 0.3, 0.9, z * 0.3], 0.6, 1) }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); g.setAttribute('tone', new BufferAttribute(new Float32Array(tone), 1)); g.setIndex(idx)
  return g
}

/** The same noise the ground is coloured with, so plants stand where it is green. */
const part = (x: number) => x - Math.floor(x)
const hash = (x: number, y: number) => { let a = part(x * 0.1031), b = part(y * 0.1031), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return part((a + b) * c) }
const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), s = (t: number) => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v }
const layered = (x: number, y: number) => noise(x, y) * 0.5 + noise(x * 2.1 + 7, y * 2.1 + 7) * 0.3 + noise(x * 4.7 + 3, y * 4.7 + 3) * 0.2

const CELL = 45
/** Plants in the beds the map shows, and thinly everywhere else that isn't trodden. */
export function plant({ city, top }: Pick<Mountain, 'city' | 'top'>, phone: boolean, taken: { at: Pt; size: number }[]) {
  const r = seeded(83, 5), { heightAt } = city.ground, ways = top.ways.filter((w) => w.up), rings = Object.values(top.rings).slice(0, 4) as Pt[][]
  const cells = new Map<string, Map<Kind, number[]>>()
  const grow = (p: Pt, kind: Kind, size: number) => {
    if (ways.some((w) => gapTo(p, w.line) < w.wide / 2 + size * 0.42 + 0.12) || rings.some((q) => inside(p, q)) || taken.some((t) => Math.abs(t.at[0] - p[0]) < t.size && Math.abs(t.at[1] - p[1]) < t.size)) return
    const key = `${Math.floor(p[0] / CELL)},${Math.floor(p[1] / CELL)}`, cell = cells.get(key) ?? new Map<Kind, number[]>(), list = cell.get(kind) ?? []
    cells.set(key, cell); cell.set(kind, list)
    list.push(p[0], heightAt(...p) + PAVEMENT - 0.04, p[1], size)
  }
  const near = (p: Pt, far: number) => ways.some((w) => w.kind !== 'wild' && gapTo(p, w.line) < far), some = phone ? 0.42 : 1
  for (const ring of top.heath) {
    const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, d = Math.max(...zs) - z0, area = Math.abs(signedArea(ring))
    if (!near([x0 + w / 2, z0 + d / 2], 40)) continue
    for (let k = Math.min(1500, (area ? (w * d) : 0) * 1.25 * some); k > 0; k--) { const p: Pt = [x0 + r() * w, z0 + r() * d]; if (inside(p, ring)) { const u = r(); grow(p, u < 0.6 ? 'restio' : u < 0.985 ? 'bush' : 'crassula', u < 0.6 ? 0.55 + r() * 0.5 : u < 0.985 ? 0.3 + r() * 0.55 : 0.35) } }
  }
  const xs = [-1480, -1168], zs = [3845, 4082]
  for (let k = 26000 * some; k > 0; k--) { const p: Pt = [xs[0] + r() * (xs[1] - xs[0]), zs[0] + r() * (zs[1] - zs[0])]; if (!near(p, 24) || !inside(p, top.plateau) || gapTo(p, top.rim) < 1 || layered((p[0] + 1330) * 0.22, (p[1] - 3950) * 0.22) > 0.4 + r() * 0.16) continue; const u = r(); grow(p, u < 0.62 ? 'restio' : u < 0.97 ? 'bush' : 'crassula', u < 0.62 ? 0.3 + r() * 0.45 : u < 0.97 ? 0.2 + r() * 0.35 : 0.3) }
  const shapes = { restio: shape('restio', !phone), bush: shape('bush', !phone), crassula: shape('crassula', !phone) }
  return [...cells.values()].flatMap((cell) => [...cell].map(([kind, list]) => {
    const g = new InstancedBufferGeometry(), s = shapes[kind], n = list.length / 4, c = new Vector3()
    for (const name of ['position', 'normal', 'tone']) g.setAttribute(name, s.attributes[name])
    g.setIndex(s.index); g.setAttribute('at', new InstancedBufferAttribute(new Float32Array(list), 4)); g.instanceCount = n
    for (let i = 0; i < n; i++) c.add(new Vector3(list[i * 4], list[i * 4 + 1], list[i * 4 + 2]))
    g.boundingSphere = new Sphere(c.divideScalar(n), CELL * 0.8)
    g.userData.kind = kind
    return g
  }))
}

export function plantMaterials() {
  const make = (a: string, b: string) => {
    const m = new MeshStandardMaterial({ roughness: 1, side: DoubleSide })
    m.customProgramCacheKey = () => `fynbos ${a}`
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { windTime: WIND.time, windStrong: WIND.strength, sky_: SKY.haze })
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 at; attribute float tone; uniform float windTime, windStrong; varying vec3 vTint;')
        .replace('#include <begin_vertex>', `float own_ = fract(sin(at.x * 12.3 + at.z * 7.7) * 437.5), c_ = cos(own_ * 6.28), s_ = sin(own_ * 6.28);
          vec3 transformed = vec3(position.x * c_ - position.z * s_, position.y, position.x * s_ + position.z * c_) * at.w;
          float bend_ = position.y * position.y * at.w * (0.03 + 0.2 * windStrong), t_ = windTime * (1.6 + windStrong * 2.0) + at.x * 0.35 + at.z * 0.22;
          transformed.xz += vec2(-0.6, -0.8) * bend_ * (0.7 + 0.5 * sin(t_) + 0.25 * sin(t_ * 2.7 + own_ * 9.0));
          // Far ones sink away, so there is no hard line where they end.
          transformed *= 1.0 - smoothstep(120.0, 170.0, distance(at.xyz, cameraPosition));
          transformed += at.xyz;
          vTint = tone > 2.0 ? vec3(0.5, 0.018, 0.02) * (tone - 2.2) : mix(${a}, ${b}, own_) * tone;`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal;')
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying vec3 vTint;\nvoid main() {').replace('#include <color_fragment>', 'diffuseColor.rgb = vTint;')
        // Lit as part of the whole plant, whichever side of a leaf is showing.
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;')
    }
    return m
  }
  return { restio: make('vec3(0.17, 0.125, 0.05)', 'vec3(0.13, 0.15, 0.05)'), bush: make('vec3(0.1, 0.13, 0.05)', 'vec3(0.2, 0.19, 0.075)'), crassula: make('vec3(0.1, 0.15, 0.05)', 'vec3(0.12, 0.16, 0.06)') }
}
