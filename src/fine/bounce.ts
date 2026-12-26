/** Follows light through the rough copy of the street on the graphics card, a few directions a frame, and stores what reaches each point. */
import {
  AddEquation, CustomBlending, Data3DTexture, DataTexture, DataUtils, GLSL3, HalfFloatType, LinearFilter, Matrix4, NearestFilter, NoBlending, OneFactor, RGBAFormat, RawShaderMaterial, RepeatWrapping, UnsignedByteType, Vector3, WebGLRenderTarget,
} from 'three'
import type { WebGLRenderer } from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import type { Assets } from '../city/assets'
import { SKY } from '../city/daylight'
import { FINE } from './state'
import { NX, NY, NZ, SHOP } from './voxels'

/** The grid is stored as a sheet of flat slices, `COLS` to a row. */
export const COLS = 9, ROWS = Math.ceil(NY / COLS)
const WAYS = 72
/** Directions followed in one frame. */
const EACH = 3
/** The same just after arriving somewhere, so its light is there in moments without a stutter. */
const HURRY = 12

const HEAD = /* glsl */ `
  precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2D;
  const ivec3 N = ivec3(${NX}, ${NY}, ${NZ});
  uniform sampler3D cells;
  ivec3 cellHere() { ivec2 p = ivec2(gl_FragCoord.xy), slice = p / N.xz; return ivec3(p.x - slice.x * N.x, slice.y * ${COLS} + slice.x, p.y - slice.y * N.z); }
  ivec2 onSheet(ivec3 c) { return ivec2(c.y % ${COLS}, c.y / ${COLS}) * N.xz + c.xz; }
  bool within(ivec3 c) { return all(greaterThanEqual(c, ivec3(0))) && all(lessThan(c, N)); }
`
const quad = (fragmentShader: string, uniforms: RawShaderMaterial['uniforms'], add = false) => new FullScreenQuad(new RawShaderMaterial({
  glslVersion: GLSL3, vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: HEAD + fragmentShader, uniforms, depthTest: false, depthWrite: false,
  ...(add ? { blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor } : { blending: NoBlending }),
}))

/** Marks the points the sun reaches, looking from each along the way to it. */
const SUNLIT = /* glsl */ `
  uniform vec3 sun; out vec4 seen;
  void main() {
    ivec3 c = cellHere();
    vec3 p = vec3(c) + 0.5, s = sign(sun), d = max(abs(sun), 1e-5);
    vec3 next = 0.5 / d, step_ = 1.0 / d; ivec3 way = ivec3(s);
    float clear = 1.0;
    for (int i = 0; i < 110; i++) {
      if (next.x < next.y && next.x < next.z) { c.x += way.x; next.x += step_.x; } else if (next.y < next.z) { c.y += way.y; next.y += step_.y; } else { c.z += way.z; next.z += step_.z; }
      if (!within(c)) break;
      clear *= 1.0 - texelFetch(cells, c, 0).a;
      if (clear < 0.02) break;
    }
    seen = vec4(clear);
  }`

/** One direction, from every point at once. What the ray meets sends back sunlight, and light that had already bounced. */
const GATHER = /* glsl */ `
  uniform sampler2D sunlit, oldR, oldG, oldB, skies; uniform vec3 way, wayOut, sun, sunlight, shops; uniform float share, again, skyPower; uniform vec3 haze;
  layout(location = 0) out vec4 r; layout(location = 1) out vec4 g; layout(location = 2) out vec4 b;
  void main() {
    ivec3 c = cellHere(), last;
    vec3 s = sign(way), d = max(abs(way), 1e-5);
    vec3 next = 0.5 / d, step_ = 1.0 / d; ivec3 go = ivec3(s);
    float clear = 1.0; vec3 light = vec3(0.0); int face = 1; bool out_ = false;
    for (int i = 0; i < 72; i++) {
      last = c;
      if (next.x < next.y && next.x < next.z) { c.x += go.x; next.x += step_.x; face = 0; } else if (next.y < next.z) { c.y += go.y; next.y += step_.y; face = 1; } else { c.z += go.z; next.z += step_.z; face = 2; }
      if (!within(c)) { out_ = true; break; }
      vec4 cell = texelFetch(cells, c, 0);
      if (cell.a < 0.01) continue;
      // The side of the cell that was met, and the air in front of it.
      vec3 n = vec3(0.0); n[face] = -s[face];
      ivec2 at = onSheet(last);
      vec3 l1 = vec3(texelFetch(oldR, at, 0).yzw[face], texelFetch(oldG, at, 0).yzw[face], texelFetch(oldB, at, 0).yzw[face]) * n[face];
      vec3 l0 = vec3(texelFetch(oldR, at, 0).x, texelFetch(oldG, at, 0).x, texelFetch(oldB, at, 0).x);
      vec3 got = sunlight * max(dot(n, sun), 0.0) * texelFetch(sunlit, at, 0).r * 0.3183099 + max(l0 + l1 * 0.667, l0 * 0.15) * again;
      vec3 paint = cell.rgb * cell.rgb;
      light += clear * cell.a * mix(vec3(dot(paint, vec3(0.3, 0.6, 0.1))), paint, 0.75) * got;
      // Shops light the pavement through their windows.
      if (abs(cell.a * 255.0 - ${SHOP}.0) < 0.4) light += clear * shops;
      clear *= 1.0 - cell.a;
      if (clear < 0.03) break;
    }
    // Past the edge of the block stands more street, so only the higher sky is sure to be seen.
    vec3 above = textureLod(skies, vec2(atan(wayOut.z, wayOut.x) / 6.2831853 + 0.5, asin(clamp(wayOut.y, -1.0, 1.0)) / 3.1415927 + 0.5), 0.0).rgb * skyPower;
    // Skylight in a street is less blue than the sky itself: the sun's own glow and thin cloud are part of it.
    above = mix(vec3(dot(above, vec3(0.3, 0.6, 0.1))), above, 0.62);
    light += clear * mix(haze * 0.22 * skyPower, above, smoothstep(0.02, 0.3, wayOut.y));
    // The grid keeps its own axes, so the direction is stored along them.
    vec4 k = vec4(1.0, way * 3.0) * share;
    r = k * light.r; g = k * light.g; b = k * light.b;
  }`

/** Fills points inside walls with their neighbours' light, so nothing dark bleeds out of a wall. */
const SPREAD = /* glsl */ `
  uniform sampler2D newR, newG, newB;
  layout(location = 0) out vec4 r; layout(location = 1) out vec4 g; layout(location = 2) out vec4 b;
  void main() {
    ivec3 c = cellHere();
    float all_ = 0.0; r = g = b = vec4(0.0);
    for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      ivec3 q = c + ivec3(x, y, z);
      if (!within(q)) continue;
      float open = 1.0 - texelFetch(cells, q, 0).a, far = float(x * x + y * y + z * z);
      // An open point mostly keeps its own light. A solid one takes all of it from around.
      float w = far == 0.0 ? open * 14.0 : open * open * exp(-far * 0.7) * (0.4 + 1.6 * step(0.5, texelFetch(cells, c, 0).a));
      if (w <= 0.0) continue;
      ivec2 at = onSheet(q);
      r += texelFetch(newR, at, 0) * w; g += texelFetch(newG, at, 0) * w; b += texelFetch(newB, at, 0) * w; all_ += w;
    }
    if (all_ > 0.0) { r /= all_; g /= all_; b /= all_; }
  }`

/** The photographed sky, shrunk to a few soft patches. */
function softSky(light: Assets['sky']['light']) {
  const { data, width, height } = light.image as unknown as { data: Uint16Array; width: number; height: number }, W = 32, H = 16, out = new Float32Array(W * H * 4), n = new Float32Array(W * H)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    // Row 0 of the picture is the top of the sky.
    const o = Math.floor((1 - (y + 0.5) / height) * H) * W + Math.floor((x / width) * W), i = (y * width + x) * 4
    for (let k = 0; k < 3; k++) out[o * 4 + k] += Math.min(4, DataUtils.fromHalfFloat(data[i + k]))
    n[o]++
  }
  n.forEach((v, o) => { for (let k = 0; k < 4; k++) out[o * 4 + k] = k === 3 ? 1 : out[o * 4 + k] / v })
  const half = Uint16Array.from(out, (v) => DataUtils.toHalfFloat(v)), t = new DataTexture(half, W, H, RGBAFormat, HalfFloatType)
  t.wrapS = RepeatWrapping
  t.minFilter = t.magFilter = LinearFilter
  t.needsUpdate = true
  return t
}

export function createBounce(assets: Assets) {
  const sheet = (count: number, filter: typeof NearestFilter | typeof LinearFilter) => new WebGLRenderTarget(NX * COLS, NZ * ROWS, { count, type: HalfFloatType, format: RGBAFormat, minFilter: filter, magFilter: filter, depthBuffer: false })
  const cells = new Data3DTexture(new Uint8Array(NX * NY * NZ * 4), NX, NY, NZ)
  cells.format = RGBAFormat; cells.type = UnsignedByteType; cells.minFilter = cells.magFilter = NearestFilter; cells.needsUpdate = true
  const sunlit = sheet(1, NearestFilter), fresh = sheet(3, NearestFilter), kept = sheet(3, LinearFilter), skies = softSky(assets.sky.light)
  const block = { value: cells }
  const lit = quad(SUNLIT, { cells: block, sun: { value: new Vector3() } })
  const gather = quad(GATHER, {
    cells: block, sunlit: { value: sunlit.texture }, oldR: { value: kept.textures[0] }, oldG: { value: kept.textures[1] }, oldB: { value: kept.textures[2] }, skies: { value: skies },
    way: { value: new Vector3() }, wayOut: { value: new Vector3() }, sun: { value: new Vector3() }, sunlight: { value: new Vector3() }, shops: { value: new Vector3() }, share: { value: 1 / WAYS }, again: { value: 0 }, skyPower: { value: 1 }, haze: { value: new Vector3() },
  }, true)
  const spread = quad(SPREAD, { cells: block, newR: { value: fresh.textures[0] }, newG: { value: fresh.textures[1] }, newB: { value: fresh.textures[2] } })
  const of = (q: FullScreenQuad) => (q.material as RawShaderMaterial).uniforms
  const ways = Array.from({ length: WAYS }, (_, i) => {
    const y = 1 - ((i + 0.5) / WAYS) * 2, a = i * 2.399963, r = Math.sqrt(1 - y * y)
    return new Vector3(Math.cos(a) * r, y, Math.sin(a) * r)
  })
  // In a shuffled order, so a half-finished round is still even.
  const order = ways.map((_, i) => (i * 31) % WAYS)
  let at = -1, frame = new Matrix4(), back = new Matrix4(), first = true
  const dir = new Vector3()
  /** A direction in the world as steps through the grid. The grid leans with the hill, so this isn't a plain turn. */
  const into = (v: Vector3, to: Vector3) => to.copy(v).transformDirection(frame)

  return {
    get busy() { return at >= 0 },
    /** Starts a new round. `data` is a new copy of the street, if it changed. */
    start(gl: WebGLRenderer, data: Uint8Array | null, matrix: Matrix4 | null, sun: Vector3) {
      if (data && matrix) { (cells.image.data as Uint8Array).set(data); cells.needsUpdate = true; frame.copy(matrix); back.copy(matrix).invert() }
      into(sun, of(lit).sun.value)
      of(gather).sun.value.copy(of(lit).sun.value)
      const was = gl.getRenderTarget()
      gl.setRenderTarget(sunlit); lit.render(gl)
      gl.setRenderTarget(fresh); gl.setClearColor(0, 0); gl.clear()
      gl.setRenderTarget(was)
      at = 0
      // Light from an earlier round was stored on the old grid. It is close enough unless there was none.
      of(gather).again.value = first ? 0 : 1
    },
    /** Follows a few more directions. Returns true when a round is done and in use. */
    step(gl: WebGLRenderer, sunlight: { r: number; g: number; b: number }, power: number, soft: number, hurry = false) {
      if (at < 0) return false
      const u = of(gather), was = gl.getRenderTarget(), auto = gl.autoClear
      if (at === 0) {
        // One round is lit by one moment, however long it takes.
        u.sunlight.value.set(sunlight.r, sunlight.g, sunlight.b).multiplyScalar(power)
        u.skyPower.value = soft
        u.shops.value.set(1, 0.74, 0.46).multiplyScalar(SKY.mains.value * (0.2 + 0.32 * SKY.lamps.value))
        u.haze.value.set(SKY.haze.value.r, SKY.haze.value.g, SKY.haze.value.b)
      }
      gl.autoClear = false
      gl.setRenderTarget(fresh)
      for (let n = 0; n < (hurry ? HURRY : EACH) && at < WAYS; n++, at++) {
        u.way.value.copy(ways[order[at]])
        // Rays are spread evenly in the grid, which is close to even in the world on a gentle hill.
        u.wayOut.value.copy(dir.copy(ways[order[at]]).transformDirection(back))
        gather.render(gl)
      }
      let done = false
      if (at >= WAYS) {
        gl.setRenderTarget(kept); spread.render(gl)
        FINE.bounceR.value = kept.textures[0]; FINE.bounceG.value = kept.textures[1]; FINE.bounceB.value = kept.textures[2]
        FINE.bounceAt.value.copy(frame)
        FINE.bounceOn.value = 1
        at = -1; first = false; done = true
      }
      gl.setRenderTarget(was)
      gl.autoClear = auto
      return done
    },
    dispose() { for (const t of [sunlit, fresh, kept, cells, skies]) t.dispose(); for (const q of [lit, gather, spread]) { q.material.dispose(); q.dispose() }; FINE.bounceOn.value = 0 },
  }
}
