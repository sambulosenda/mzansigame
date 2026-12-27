/** Sand, rocks and the Atlantic. The water knows how deep it is everywhere, so it breaks and foams where the real shore makes it. */
import {
  BufferAttribute, BufferGeometry, DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, NoColorSpace, RGBAFormat, RepeatWrapping, UnsignedByteType, Vector4,
} from 'three'
import type { Surfaces } from '../city/surfaces'
import { LAYER } from '../city/surfaces'
import { WIND } from '../city/daylight'
import { finish } from '../city/finish'
import { toWorld } from '../shared/projection'
import type { Shore } from './load'

const NOISE = /* glsl */ `
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`

/** The beach, rocks and shallow sea bed, in strips the camera can skip. */
export function shoreGeometry({ file, bed, sand }: Shore) {
  const { x, z, step, cols, rows } = file.grid, BAND = 110, out: BufferGeometry[] = []
  const high = (c: number, r: number) => { const v = bed[Math.max(0, Math.min(rows.length - 1, r)) * cols + Math.max(0, Math.min(cols - 1, c))]; return Number.isNaN(v) ? undefined : v }
  for (let from = 0; from < rows.length - 1; from += BAND) {
    const pos: number[] = [], nor: number[] = [], soft: number[] = [], idx: number[] = [], slot = new Map<number, number>()
    const put = (c: number, r: number) => {
      const key = r * cols + c, had = slot.get(key)
      if (had !== undefined) return had
      const y = bed[key], nx = (high(c - 1, r) ?? y) - (high(c + 1, r) ?? y), nz = (high(c, r - 1) ?? y) - (high(c, r + 1) ?? y), len = Math.hypot(nx, step * 2, nz)
      pos.push(x + c * step, y, z + r * step)
      nor.push(nx / len, (step * 2) / len, nz / len)
      soft.push(sand[key])
      slot.set(key, pos.length / 3 - 1)
      return pos.length / 3 - 1
    }
    for (let r = from; r < Math.min(rows.length - 1, from + BAND); r++) for (let c = 0; c + 1 < cols; c++) {
      if ([high(c, r), high(c + 1, r), high(c, r + 1), high(c + 1, r + 1)].some((v) => v === undefined)) continue
      const a = put(c, r), b = put(c + 1, r), d = put(c, r + 1), e = put(c + 1, r + 1)
      idx.push(a, d, b, b, d, e)
    }
    if (!idx.length) continue
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
    g.setAttribute('sand', new BufferAttribute(new Float32Array(soft), 1))
    g.setIndex(idx)
    g.computeBoundingSphere()
    out.push(g)
  }
  return out
}

/** White sand that darkens where the sea has been, and rust-brown rock, black and slippery near the water. */
export function shoreMaterial(surfaces: Surfaces) {
  const material = new MeshStandardMaterial({ roughness: 0.95 })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { surfaceColour: { value: surfaces.colour }, surfaceDetail: { value: surfaces.detail } })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float sand; varying vec3 vPlace, vUp; varying float vSand;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvPlace = transformed; vUp = normal; vSand = sand;')
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `
      precision highp sampler2DArray;
      uniform sampler2DArray surfaceColour, surfaceDetail;
      varying vec3 vPlace, vUp; varying float vSand;
      ${NOISE}
      vec3 grit; float wet, isSand;
      void main() {`)
      .replace('#include <map_fragment>', `
        vec2 p = vPlace.xz;
        float broad = noise(p * 0.11), fine = noise(p * 1.3), high = vPlace.y;
        // The edge of the sand breaks up between the rocks.
        isSand = smoothstep(0.35, 0.62, vSand + (noise(p * 0.7) - 0.5) * 0.35);
        // Ledges run with the coast, so the scan is stretched that way.
        vec2 along = vec2(p.x * 0.63 - p.y * 0.777, p.x * 0.777 + p.y * 0.63);
        vec3 up = abs(normalize(vUp));
        vec2 ledge = vec2(along.x * 0.09, along.y * 0.15 + high * 0.13);
        vec3 scan = texture(surfaceColour, vec3(ledge, ${LAYER.rock})).rgb * 2.0, scan2 = texture(surfaceColour, vec3(ledge * 3.7 + 0.31, ${LAYER.rock})).rgb * 2.0;
        grit = texture(surfaceDetail, vec3(ledge * 1.9, ${LAYER.rock})).rgb * 2.0 - 1.0;
        wet = 1.0 - smoothstep(0.35, 1.25, high + (broad - 0.5) * 0.5);
        vec3 stone = mix(vec3(0.105, 0.068, 0.048), vec3(0.2, 0.145, 0.105), broad) * mix(vec3(1.0), scan, 0.85) * mix(vec3(1.0), scan2, 0.7);
        // Kelp and weed below, bleached tops above.
        stone = mix(stone, vec3(0.035, 0.032, 0.018), wet * 0.75);
        stone = mix(stone, vec3(0.3, 0.255, 0.2), smoothstep(1.5, 2.6, high) * 0.35 * fine);
        float feet = noise(p * 2.6) * noise(p * 3.9 + 7.0), grain = hash(floor(p * 90.0));
        vec3 beach = mix(vec3(0.62, 0.53, 0.43), vec3(0.72, 0.64, 0.54), broad) * (0.93 + 0.1 * grain) * (1.0 - 0.22 * smoothstep(0.25, 0.6, feet) * (1.0 - wet));
        // Broken shell and dry weed left in lines by the last tides.
        float line = smoothstep(0.03, 0.0, abs(high - 0.95 - (noise(p * 0.25) - 0.5) * 0.35)) * smoothstep(0.45, 0.75, noise(p * 3.1));
        beach = mix(beach, vec3(0.1, 0.075, 0.045), line * 0.75);
        float damp = 1.0 - smoothstep(0.3, 0.62, high + (noise(p * 0.3) - 0.5) * 0.12);
        beach *= 1.0 - 0.5 * damp;
        wet = mix(wet, damp, isSand);
        diffuseColor.rgb = mix(stone, beach, isSand);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.95, mix(0.3, 0.42, isSand), wet);')
      .replace('#include <normal_fragment_maps>', `
        vec3 rough = mix(vec3(grit.x, 0.0, grit.y) * 0.9 + vec3(noise(p * 1.7) - 0.5, 0.0, noise(p * 1.7 + 31.0) - 0.5) * 1.1, vec3(noise(p * 2.6) - 0.5, 0.0, noise(p * 2.6 + 17.0) - 0.5) * 0.45 * (1.0 - wet), isSand);
        normal = normalize(normal + (viewMatrix * vec4(rough, 0.0)).xyz);`)
    finish.parts?.shore(shader)
  }
  return material
}

/** How far the detailed water reaches, in metres. */
const NEAR = { x0: -3860, z0: -2010, x1: -1960, z1: -110 }, CELL = 6, MAP = 3, REACH = 160

/** Depth below still water and distance from the wall, painted into a picture the water reads. */
function chart({ wall, bedAt, onLand }: Shore) {
  const w = Math.round((NEAR.x1 - NEAR.x0) / MAP), h = Math.round((NEAR.z1 - NEAR.z0) / MAP), COARSE = 5, cw = Math.ceil(w / COARSE) + 2, ch = Math.ceil(h / COARSE) + 2
  const away = new Float32Array(cw * ch)
  for (let r = 0; r < ch; r++) for (let c = 0; c < cw; c++) {
    const x = NEAR.x0 + c * COARSE * MAP, z = NEAR.z0 + r * COARSE * MAP
    let best = Infinity
    for (let i = 1; i < wall.length; i++) {
      const [ax, az] = wall[i - 1], dx = wall[i][0] - ax, dz = wall[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
      best = Math.min(best, (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2)
    }
    away[r * cw + c] = Math.sqrt(best) * (onLand(x, z) ? -1 : 1)
  }
  const data = new Uint8Array(w * h * 4)
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const u = c / COARSE, v = r / COARSE, i = Math.floor(u), k = Math.floor(v), fu = u - i, fv = v - k, at = k * cw + i
    const d = (away[at] * (1 - fu) + away[at + 1] * fu) * (1 - fv) + (away[at + cw] * (1 - fu) + away[at + cw + 1] * fu) * fv
    const y = d < -4 ? 3 : bedAt(NEAR.x0 + (c + 0.5) * MAP, NEAR.z0 + (r + 0.5) * MAP)
    data.set([Math.max(0, Math.min(255, ((y + 4) / 7) * 255)), Math.max(0, Math.min(255, (d / REACH) * 255)), 0, 255], (r * w + c) * 4)
  }
  const t = new DataTexture(data, w, h, RGBAFormat, UnsignedByteType)
  t.minFilter = t.magFilter = LinearFilter
  t.colorSpace = NoColorSpace
  t.needsUpdate = true
  return { texture: t, away: (x: number, z: number) => away[Math.round((z - NEAR.z0) / (COARSE * MAP)) * cw + Math.round((x - NEAR.x0) / (COARSE * MAP))] }
}

/** Slopes of small waves, as a tile that repeats without a seam. */
export function ripples() {
  const n = 256, data = new Uint8Array(n * n * 4), waves: [number, number, number, number][] = []
  let s = 11
  const r = () => ((s = (s * 16807) % 2147483647) & 0xffff) / 0xffff
  for (let i = 0; i < 34; i++) { const a = 0.7 + (r() - 0.5) * 2.4, k = 2 + r() * r() * 22; waves.push([Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), r() * 6.28, 1 / (k ** 0.9)]) }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let dx = 0, dy = 0
    for (const [a, b, at, size] of waves) { const v = Math.cos(((a * x + b * y) / n) * 6.28318 + at) * size; dx += v * a; dy += v * b }
    data.set([Math.max(0, Math.min(255, 128 + dx * 14)), Math.max(0, Math.min(255, 128 + dy * 14)), 0, 255], (y * n + x) * 4)
  }
  const t = new DataTexture(data, n, n, RGBAFormat, UnsignedByteType)
  t.wrapS = t.wrapT = RepeatWrapping
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

export function buildSea(shore: Shore) {
  const { texture, away } = chart(shore), small = ripples()
  // A fine sheet near the shore, and one flat ring of it out to the horizon.
  const pos: number[] = [], idx: number[] = [], cols = Math.round((NEAR.x1 - NEAR.x0) / CELL), rows = Math.round((NEAR.z1 - NEAR.z0) / CELL), slot = new Int32Array((cols + 1) * (rows + 1)).fill(-1)
  const put = (c: number, r: number) => { const k = r * (cols + 1) + c; if (slot[k] < 0) { slot[k] = pos.length / 3; pos.push(NEAR.x0 + c * CELL, 0, NEAR.z0 + r * CELL) } return slot[k] }
  // Coarser further out, where the swell is long.
  const BLOCK = 4
  for (let r = 0; r < rows; r += BLOCK) for (let c = 0; c < cols; c += BLOCK) {
    const d = away(NEAR.x0 + (c + 2) * CELL, NEAR.z0 + (r + 2) * CELL)
    if (d < -24) continue
    const step = d < 190 ? 1 : 2, w = Math.min(BLOCK, cols - c), h = Math.min(BLOCK, rows - r)
    for (let i = 0; i < h; i += step) for (let k = 0; k < w; k += step) {
      const x1 = Math.min(cols, c + k + step), z1 = Math.min(rows, r + i + step), a = put(c + k, r + i), b = put(x1, r + i), e = put(c + k, z1), f = put(x1, z1)
      idx.push(a, e, b, b, e, f)
    }
  }
  const far = 21000, quad = (x0: number, z0: number, x1: number, z1: number) => { const i = pos.length / 3; pos.push(x0, 0, z0, x1, 0, z0, x0, 0, z1, x1, 0, z1); idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3) }
  quad(-far, -far, far, NEAR.z0); quad(-far, NEAR.z0, NEAR.x0, NEAR.z1); quad(NEAR.x1, NEAR.z0, far, -1700); quad(-far, NEAR.z1, NEAR.x0 + 300, far)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(pos.map((_, i) => (i % 3 === 1 ? 1 : 0))), 3))
  geometry.setIndex(idx)
  geometry.computeBoundingSphere()

  const material = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.1, transparent: true })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { chart: { value: texture }, small: { value: small }, box: { value: new Vector4(NEAR.x0, NEAR.z0, NEAR.x1 - NEAR.x0, NEAR.z1 - NEAR.z0) }, time: WIND.time, wind: WIND.strength })
    const SHARED = `
      uniform sampler2D chart, small; uniform vec4 box; uniform float time, wind; varying vec3 vPlace; varying float vCrest;
      ${NOISE}
      /** Metres down to the bed, and metres from the wall. */
      vec2 depthAt(vec2 p) { vec2 q = (p - box.xy) / box.zw; if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return vec2(12.0, 400.0);
        vec2 c = texture2D(chart, q).rg; return vec2(4.0 - c.r * 7.0, c.g * ${REACH.toFixed(1)}); }
      /** A line of swell rolling in, steepening as it nears the shore. */
      float roller(vec2 p, float away) { float bend = (noise(p * 0.011) - 0.5) * 1.7; float k = away / 34.0 + time * 0.105 + bend; float c = 0.5 + 0.5 * cos(6.2832 * k + 0.6 * sin(6.2832 * k)); return pow(c, 5.0) * smoothstep(0.35, 0.62, noise(vec2(floor(k + 0.5) * 3.7, dot(p, vec2(0.63, -0.777)) * 0.013))); }`
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${SHARED}`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = position;
        vec2 d = depthAt(position.xz);
        float open = smoothstep(0.2, 3.5, d.x), edge = smoothstep(0.0, 90.0, min(min(position.x - box.x, position.z - box.y), box.x + box.z - position.x));
        float swell = 0.3 * sin(dot(position.xz, vec2(0.0697, 0.0565)) - time * 0.95) + 0.17 * sin(dot(position.xz, vec2(0.136, 0.055)) - time * 1.3 + 1.0) + 0.1 * sin(dot(position.xz, vec2(0.09, 0.22)) - time * 1.7);
        vCrest = roller(position.xz, d.y) * smoothstep(8.0, 30.0, d.y) * (1.0 - smoothstep(70.0, 125.0, d.y));
        transformed.y += (swell * open * (0.8 + 0.6 * wind) + vCrest * 0.65 * open) * edge + 0.09 * sin(time * 0.5 + position.x * 0.02) * (1.0 - open);
        vPlace = transformed;`)
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${SHARED}
      float foam, rough; vec2 slope;
      void main() {`)
      .replace('#include <map_fragment>', `
        vec2 p = vPlace.xz, d = depthAt(p);
        float far = length(vViewPosition), depth = d.x + vPlace.y, flat_ = smoothstep(60.0, 1800.0, far);
        vec2 a = texture2D(small, p * 0.043 + time * vec2(0.012, 0.009)).rg - 0.5, b = texture2D(small, p.yx * 0.13 + time * vec2(-0.021, 0.026)).rg - 0.5, c = texture2D(small, p * 0.0091 - time * vec2(0.0026, 0.0017)).rg - 0.5;
        slope = (a * 0.5 + b.yx * 0.32 * (1.0 - flat_) + c * 0.75) * (0.55 + 0.9 * wind) * mix(1.0, 0.35, flat_);
        // Lace left behind each breaker, a white lip on it, and wash round every rock.
        float lace = noise(p * 0.55 + slope * 3.0 + time * 0.05) * 0.55 + noise(p * 1.7 - time * 0.09) * 0.45, crest = roller(p, d.y), behind = roller(p, d.y - 6.0 - 3.0 * lace) + 0.6 * roller(p, d.y - 13.0);
        float surf = smoothstep(8.0, 26.0, d.y) * (1.0 - smoothstep(65.0, 118.0, d.y));
        foam = smoothstep(0.5, 0.85, crest * surf * 1.15 + lace * 0.25) + smoothstep(0.72, 1.05, behind * surf * 0.62 + lace * 0.72) * 0.75;
        float wash = (1.0 - smoothstep(0.02, 0.75, depth)) * (0.55 + 0.45 * sin(time * 0.6 + noise(p * 0.06) * 9.0));
        foam += smoothstep(0.62, 0.95, wash * 0.62 + lace * 0.62) + (1.0 - smoothstep(0.03, 0.1, abs(depth - 0.05))) * 0.65;
        // White horses when the wind gets up.
        foam += smoothstep(0.78, 0.92, noise(p * vec2(0.05, 0.11) + time * 0.12) * 0.75 + lace * 0.3) * smoothstep(0.35, 0.9, wind) * smoothstep(60.0, 160.0, d.y) * 0.7 * (1.0 - flat_);
        foam = clamp(foam, 0.0, 1.0);
        vec3 deep = mix(vec3(0.012, 0.062, 0.085), vec3(0.018, 0.09, 0.105), noise(p * 0.006)), pale = vec3(0.085, 0.27, 0.27);
        // Kelp darkens the water over the reef.
        float weed = smoothstep(0.5, 0.75, noise(p * 0.045 + 3.0)) * smoothstep(30.0, 60.0, d.y) * (1.0 - smoothstep(90.0, 150.0, d.y));
        vec3 water = mix(pale, deep, smoothstep(0.1, 2.6, depth)) + pale * 0.35 * crest * surf;
        water = mix(water, vec3(0.02, 0.03, 0.018), weed * 0.5);
        diffuseColor.rgb = mix(water, vec3(0.86, 0.89, 0.9), foam * (0.72 + 0.28 * lace));
        diffuseColor.a = clamp(max(smoothstep(0.0, 0.9, depth) * 0.75 + 0.22, foam), 0.0, 1.0) * smoothstep(-0.02, 0.06, depth);
        rough = mix(mix(0.07, 0.24, flat_), 0.85, foam);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <normal_fragment_begin>', `
        vec3 lie = normalize(cross(dFdy(vPlace), dFdx(vPlace)));
        lie = upright(lie);
        vec3 normal = normalize((viewMatrix * vec4(normalize(vec3(lie.x * (1.0 - flat_) - slope.x, max(lie.y, 0.2), lie.z * (1.0 - flat_) - slope.y)), 0.0)).xyz), nonPerturbedNormal = normal;`)
      .replace('void main() {', 'vec3 upright(vec3 n) { return n.y < 0.0 ? -n : n; }\nvoid main() {')
    finish.parts?.water(shader)
  }
  return { geometry, material, dispose: () => { texture.dispose(); small.dispose(); geometry.dispose(); material.dispose() } }
}

/** Robben Island: long, low and flat on the horizon, with its lighthouse. */
/** Pool water: turquoise over a pale floor, with small ripples and moving nets of light. */
export function poolMaterial() {
  const material = new MeshStandardMaterial({ color: '#2f9fb0', roughness: 0.09, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.time = WIND.time
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position.xz;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vSpot; uniform float time;
      vec2 ripple(vec2 p) { return vec2(sin(p.x * 3.1 + p.y * 1.7 + time * 1.6) + sin(p.x * 5.3 - p.y * 4.1 - time * 2.1), sin(p.y * 3.7 - p.x * 1.3 + time * 1.3) + sin(p.y * 6.1 + p.x * 3.3 + time * 1.9)); }`)
      .replace('#include <color_fragment>', `
        vec2 bent = vSpot + ripple(vSpot * 0.6) * 0.16;
        float net = pow(1.0 - abs(sin(bent.x * 4.6 + sin(bent.y * 3.9)) * sin(bent.y * 5.0 + sin(bent.x * 3.5))), 4.0);
        diffuseColor.rgb *= 0.9 + 0.28 * net;`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(ripple(vSpot).x * 0.022, 0.0, ripple(vSpot).y * 0.022, 0.0)).xyz);')
    finish.parts?.water(shader)
  }
  return material
}

export function robbenIsland() {
  const [cx, cz] = toWorld([18.3662, -33.8055]), n = 40, pos: number[] = [], idx: number[] = []
  // Seen from here it is about two kilometres wide and nowhere higher than thirty metres.
  pos.push(cx, 24, cz)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, k = 1 + 0.12 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 7), x = Math.cos(a) * 1000 * k, z = Math.sin(a) * 1650 * k
    pos.push(cx + x * 0.72, 16 + 7 * Math.sin(a * 2 + 0.6), cz + z * 0.72, cx + x, -1, cz + z)
  }
  for (let i = 0; i < n; i++) { const a = 1 + i * 2, b = 1 + ((i + 1) % n) * 2; idx.push(0, b, a, a, b, a + 1, b, b + 1, a + 1) }
  const base = pos.length / 3, lx = cx + 250, lz = cz + 900
  for (const y of [18, 42]) for (const [u, v] of [[-5, -5], [5, -5], [5, 5], [-5, 5]]) pos.push(lx + u, y, lz + v)
  for (let i = 0; i < 4; i++) { const a = base + i, b = base + ((i + 1) % 4); idx.push(a, a + 4, b, b, a + 4, b + 4) }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
