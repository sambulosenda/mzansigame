/** The mountain's own sandstone: pale grey, pitted, stained dark by water and patched with lichen. The ground, the boulders and the dry-stone walls all wear it. */
import { CanvasTexture, IcosahedronGeometry, LinearFilter, MeshStandardMaterial } from 'three'
import type { WebGLProgramParametersWithUniforms } from 'three'
import type { Mesher, Rgb, V3 } from '../city/mesher'
import type { Pt } from '../shared/geometry'
import type { Top } from './load'

export const NOISE = /* glsl */ `
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float layered(vec2 p) { return noise(p) * 0.5 + noise(p * 2.1 + 7.0) * 0.3 + noise(p * 4.7 + 3.0) * 0.2; }`
/** Stone is measured from here, not from the middle of the town: that far out, rounding shows as a grid on whatever is close to the eye. Take it away before the graphics chip spreads positions over a face. */
const MIDDLE = 'vec3(-1330.0, 1060.0, 3950.0)'
/** `high` comes back as how far each point stands out, for the light to catch. */
const SANDSTONE = /* glsl */ `
  vec3 facing(vec2 q, out float high) {
    float a = layered(q * 0.35), b = layered(q * 1.5 + a * 2.0), c = layered(q * 6.5), d = noise(q * 31.0);
    vec3 col = mix(vec3(0.2, 0.185, 0.165), vec3(0.43, 0.41, 0.37), smoothstep(0.32, 0.68, a * 0.45 + b * 0.55));
    col = mix(col, vec3(0.5, 0.51, 0.47), smoothstep(0.56, 0.68, layered(q * 2.4 + 9.0)) * 0.55);
    col = mix(col, vec3(0.36, 0.2, 0.09), smoothstep(0.78, 0.84, noise(q * 2.7 + 20.0)) * 0.4);
    float crack = smoothstep(0.0, 0.035, abs(layered(q * 0.8 + 31.0) - 0.5));
    col *= mix(0.42, 1.0, smoothstep(0.26, 0.42, b)) * (0.72 + 0.46 * c) * (0.86 + 0.28 * d) * mix(0.5, 1.0, crack);
    high = b * 0.5 + c * 0.16 + d * 0.02 + crack * 0.06;
    return col;
  }
  /** Seen from the three sides, each fading into the next where a stone turns a corner. */
  vec3 sandstone(vec3 p, vec3 n, out float high) {
    vec3 k = pow(abs(n) * vec3(1.0, 1.15, 1.0), vec3(9.0)), col = vec3(0.0);
    k = max(k / (k.x + k.y + k.z) - 0.04, 0.0); k /= k.x + k.y + k.z;
    float h; high = 0.0;
    if (k.y > 0.0) { col += facing(p.xz, h) * k.y; high += h * k.y; }
    if (k.x > 0.0) { col += facing(p.zy * vec2(1.0, 1.7), h) * k.x; high += h * k.x; }
    if (k.z > 0.0) { col += facing(p.xy * vec2(1.0, 1.7), h) * k.z; high += h * k.z; }
    return col;
  }
  /** Small stones, one here and there. */
  float pebbles(vec2 p) { vec2 i = floor(p); float a = hash(i + 3.0), b = hash(i + 17.0); vec2 d = fract(p) - 0.3 - 0.4 * vec2(a, b); d = vec2(d.x * 0.8 + d.y * 0.6, d.y * 0.8 - d.x * 0.6) * vec2(1.0, 1.4 + b); return step(0.55, hash(i + 29.0)) * (1.0 - smoothstep(0.1 + 0.12 * a, 0.16 + 0.14 * a, length(d))); }
  /** Leans the light by how a height changes across the screen. Seen edge-on it changes too fast to follow, and would sparkle. */
  vec3 leaning(vec3 n, vec3 seen, float high, float much) {
    vec3 dx = dFdx(seen), dy = dFdy(seen), r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1);
    vec3 grad = sign(det) * (dFdx(high) * r1 + dFdy(high) * r2);
    much *= smoothstep(0.02, 0.14, abs(dot(n, normalize(seen))));
    return normalize(abs(det) * n - clamp(much * grad, -abs(det) * 1.5, abs(det) * 1.5));
  }`

/** Loose stones and walls. Vertex colours tint them. */
export function stoneMaterial() {
  const m = new MeshStandardMaterial({ roughness: 0.94, vertexColors: true })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vNear, vUp;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvNear = position - ${MIDDLE}; vUp = normal;`).replace('#include <color_vertex>', 'vColor = vec4(color.rgb * color.rgb, 1.0);')
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `varying vec3 vNear, vUp;\n${NOISE}\n${SANDSTONE}\nfloat high_;\nvoid main() {`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb = sandstone(vNear, normalize(vUp), high_) * vColor.rgb * 2.0;')
      .replace('#include <normal_fragment_maps>', 'normal = leaning(normal, -vViewPosition, high_, 0.12 * (1.0 - smoothstep(4.0, 26.0, length(vViewPosition))));')
  }
  return m
}

/** The part of the top people see up close. */
export const NEAR = { x0: -1500, z0: 3830, x1: -1165, z1: 4085 }
/** Which ground lies where: heath in red, bare rock in green, paths in blue. */
export function groundMask(top: Top, phone: boolean) {
  const c = document.createElement('canvas'), k = phone ? 3.4 : 6
  c.width = Math.round((NEAR.x1 - NEAR.x0) * k); c.height = Math.round((NEAR.z1 - NEAR.z0) * k)
  const g = c.getContext('2d')!, trace = (r: Pt[]) => { g.beginPath(); r.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo']((x - NEAR.x0) * k, (z - NEAR.z0) * k)) }
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height)
  g.globalCompositeOperation = 'lighter'
  g.filter = `blur(${phone ? 1 : 2}px)`
  g.fillStyle = '#f00'; for (const r of top.heath) { trace(r); g.fill() }
  g.fillStyle = '#0f0'; for (const r of top.rock) { trace(r); g.fill() }
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#00f'
  for (const w of top.ways) if (w.up) { trace(w.line); g.lineWidth = (w.wide + 0.9) * k; g.stroke() }
  const t = new CanvasTexture(c)
  t.flipY = false; t.minFilter = LinearFilter; t.generateMipmaps = false
  return t
}

/** Puts real ground under people's feet, where the picture from space is far too coarse. */
export function closeUp(mask: CanvasTexture) {
  return (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.topMask = { value: mask }
    const must = (code: string, was: string, now: string) => { if (!code.includes(was)) throw new Error(`The ground shader no longer has ${was.slice(0, 50)}`); return code.replace(was, () => now) }
    shader.vertexShader = must(must(shader.vertexShader, '#include <common>', '#include <common>\nvarying vec3 vNear;'), '#include <project_vertex>', `vNear = transformed - ${MIDDLE};\n#include <project_vertex>`)
    let f = shader.fragmentShader
    f = must(f, 'vec3 landMask;', `vec3 landMask; uniform sampler2D topMask; varying vec3 vNear; float high_ = 0.0, near_g = 0.0;\n${SANDSTONE}`)
    f = must(f, '#include <color_fragment>', `
      { float far_ = length(vViewPosition); vec2 u_ = (vPlace.xz - vec2(${NEAR.x0.toFixed(1)}, ${NEAR.z0.toFixed(1)})) / vec2(${(NEAR.x1 - NEAR.x0).toFixed(1)}, ${(NEAR.z1 - NEAR.z0).toFixed(1)});
        float in_ = within(u_, 0.03) * smoothstep(1030.0, 1050.0, vPlace.y);
        near_g = max(in_ * (1.0 - 0.45 * smoothstep(120.0, 400.0, far_)), (1.0 - smoothstep(25.0, 90.0, far_)) * 0.9);
        if (near_g > 0.0) {
          vec3 m_ = texture2D(topMask, clamp(u_, 0.0, 1.0)).rgb * in_; vec2 p_ = vNear.xz; float hs_, wander = layered(p_ * 0.22), fine_ = layered(p_ * 3.1), grain = noise(p_ * 26.0);
          vec3 stone_ = sandstone(vNear, normalize(vUp), hs_);
          float grit = noise(p_ * 63.0), pebble = pebbles(p_ * 7.0) + pebbles(p_ * 15.0 + 40.0) * 0.7;
          vec3 sand_ = mix(vec3(0.17, 0.148, 0.118), vec3(0.33, 0.3, 0.25), fine_ * 0.6 + wander * 0.4) * (0.62 + 0.3 * grain + 0.36 * grit);
          sand_ = mix(sand_, vec3(0.36, 0.34, 0.3) * (0.7 + 0.5 * grain), pebble * 0.7);
          vec3 low_ = mix(vec3(0.07, 0.075, 0.032), vec3(0.2, 0.17, 0.09), smoothstep(0.35, 0.7, fine_)) * (0.65 + 0.6 * grain);
          // Between the beds that are on the map: rock where it wanders high, plants where it wanders low.
          float heath_ = smoothstep(0.25, 0.75, m_.r + (0.55 - wander) * 2.4 + (fine_ - 0.5) * 0.7 - m_.g * 0.8 - m_.b * 1.6), rock_ = smoothstep(0.3, 0.6, m_.g + (wander - 0.36) * 2.2 - m_.b * 0.9 - m_.r);
          vec3 col_ = mix(mix(sand_, stone_, rock_), low_, heath_);
          high_ = mix(mix(fine_ * 0.12 + grain * 0.02 + grit * 0.01 + pebble * 0.05, hs_, rock_), fine_ * 0.35 + grain * 0.05, heath_);
          diffuseColor.rgb = mix(diffuseColor.rgb, col_, near_g);
        } }
      #include <color_fragment>`)
    f = must(f, 'normal = normalize(normal + (viewMatrix * vec4(bump * 1.5, 0.0)).xyz);', 'normal = normalize(normal + (viewMatrix * vec4(bump * 1.5 * (1.0 - near_g), 0.0)).xyz);\n if (near_g > 0.0) normal = leaning(normal, -vViewPosition, high_, 0.13 * near_g * (1.0 - smoothstep(5.0, 30.0, length(vViewPosition))));')
    shader.fragmentShader = f
  }
}

/** A stone broken roughly square by hand, for dry walls: its edges are worn off and no two corners agree. `base` is the middle of its underside. */
export function rubble(m: Mesher, base: V3, turn: number, size: V3, r: () => number, tint: Rgb, plain = false) {
  const c = Math.cos(turn), s = Math.sin(turn), worn = plain ? 0 : Math.min(0.045, size[1] * 0.2)
  const corner = [0, 1, 2, 3, 4, 5, 6, 7].map((i): V3 => [((i & 1 ? 1 : -1) * size[0] * (0.42 + r() * 0.1)), (i & 2 ? size[1] * (0.86 + r() * 0.22) : -size[1] * r() * 0.06), ((i & 4 ? 1 : -1) * size[2] * (0.42 + r() * 0.1))])
  const put = ([x, y, z]: V3, n: V3) => { const high = 0.66 + 0.34 * Math.min(1, Math.max(0, y / size[1])); return m.vertex([base[0] + x * c - z * s, base[1] + y, base[2] + x * s + z * c], [n[0] * c - n[2] * s, n[1], n[0] * s + n[2] * c], tint.map((v) => v * high) as Rgb, x, z, 0) }
  // Every corner belongs to three faces, and each face keeps its own copy of it, moved in from the worn edge.
  const of = corner.map((p, i) => [0, 1, 2].map((axis) => {
    const q = p.map((v, k) => (k === axis ? v : v - Math.sign(k === 0 ? (i & 1 ? 1 : -1) : k === 1 ? (i & 2 ? 1 : -1) : i & 4 ? 1 : -1) * worn)) as V3, n: V3 = [0, 0, 0]
    n[axis] = [i & 1, i & 2, i & 4][axis] ? 1 : -1
    for (const k of [0, 1, 2]) if (k !== axis) n[k] = (r() - 0.5) * 0.3 + (worn ? ([i & 1, i & 2, i & 4][k] ? 0.32 : -0.32) : 0)
    const long = Math.hypot(...n)
    return put(q, n.map((v) => v / long) as V3)
  }))
  const at = (id: number): V3 => [m.pos[id * 3], m.pos[id * 3 + 1], m.pos[id * 3 + 2]], mid = [base[0], base[1] + size[1] / 2, base[2]]
  /** Whichever way round faces out. */
  const tri = (a: number, b: number, e: number) => {
    const [p, q, t] = [at(a), at(b), at(e)], u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], w = [t[0] - p[0], t[1] - p[1], t[2] - p[2]]
    const out = (u[1] * w[2] - u[2] * w[1]) * (p[0] - mid[0]) + (u[2] * w[0] - u[0] * w[2]) * (p[1] - mid[1]) + (u[0] * w[1] - u[1] * w[0]) * (p[2] - mid[2])
    if (out > 0) m.tri(a, b, e); else m.tri(a, e, b)
  }
  const flat = (a: number, b: number, e: number, d: number) => { tri(a, b, e); tri(a, e, d) }
  for (const [axis, one, two] of [[0, 2, 4], [1, 1, 4], [2, 1, 2]]) for (const side of [0, 1]) {
    // Nobody sees the underside.
    if (axis === 1 && !side) continue
    const i = side * (1 << axis)
    flat(of[i][axis], of[i + one][axis], of[i + one + two][axis], of[i + two][axis])
  }
  if (plain) return
  for (const [axis, one, two] of [[0, 1, 2], [1, 0, 2], [2, 0, 1]]) for (const a of [0, 1]) for (const b of [0, 1]) {
    const i = a * (1 << one) + b * (1 << two), j = i + (1 << axis)
    if (!(i & 2) && !(j & 2)) continue
    flat(of[i][one], of[j][one], of[j][two], of[i][two])
  }
  for (const i of [2, 3, 6, 7]) tri(of[i][0], of[i][1], of[i][2])
}

const ball = [1, 2].map((d) => new IcosahedronGeometry(1, d))
/** A weathered block: rounded on top, flat underneath, lying in beds. */
export function boulder(m: Mesher, at: V3, size: V3, turn: number, r: () => number, tint: Rgb, big = false) {
  const p = ball[big ? 1 : 0].attributes.position, n = p.count, seen = new Map<string, number>(), k = [r() * 9, r() * 9, r() * 9], c = Math.cos(turn), s = Math.sin(turn), pts: V3[] = [], ids: number[] = []
  for (let i = 0; i < n; i++) {
    const v: V3 = [p.getX(i), p.getY(i), p.getZ(i)], key = v.map((x) => Math.round(x * 1000) + 0).join()
    let id = seen.get(key)
    if (id === undefined) {
      // Squared off a little, then dented.
      const q = v.map((x) => Math.sign(x) * Math.abs(x) ** 0.68), d = 1 + 0.1 * Math.sin(v[0] * 3.1 + k[0]) * Math.cos(v[2] * 2.7 + k[1]) + 0.07 * Math.sin(v[1] * 5 + v[0] * 4 + k[2]), x = q[0] * d * size[0], z = q[2] * d * size[2]
      id = pts.length
      pts.push([at[0] + x * c - z * s, at[1] + Math.max(-0.4, q[1] * d) * size[1], at[2] + x * s + z * c])
      seen.set(key, id)
    }
    ids.push(id)
  }
  const nor = pts.map((): V3 => [0, 0, 0])
  for (let i = 0; i < ids.length; i += 3) {
    const [a, b, e] = [pts[ids[i]], pts[ids[i + 1]], pts[ids[i + 2]]], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [e[0] - a[0], e[1] - a[1], e[2] - a[2]], f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
    for (const j of [0, 1, 2]) for (const h of [0, 1, 2]) nor[ids[i + j]][h] += f[h]
  }
  const v = pts.map((q, i) => { const l = Math.hypot(...nor[i]) || 1, dark = 0.72 + 0.28 * Math.min(1, Math.max(0, (q[1] - at[1]) / size[1] + 0.35)); return m.vertex(q, nor[i].map((x) => x / l) as V3, tint.map((x) => x * dark) as Rgb, q[0], q[2], 0) })
  for (let i = 0; i < ids.length; i += 3) m.tri(v[ids[i]], v[ids[i + 1]], v[ids[i + 2]])
}
