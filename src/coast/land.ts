/** What the land wears: red sandstone in level blocks above the road, pale granite below it down to the sea, and fynbos wherever anything can hold on. */
import { BufferAttribute, BufferGeometry, MeshStandardMaterial } from 'three'
import { LAYER } from '../city/surfaces'
import type { Surfaces } from '../city/surfaces'
import { AIR, CURVE, airUniforms, must } from '../mountain/view'
import { NOISE } from '../mountain/stone'
import { COAST_HORIZON, COAST_PICTURE } from '../shared/coast'
import type { Box } from '../shared/coast'
import type { MountainFile } from '../shared/format'
import { overRoad } from './ground'
import type { Piece } from './ground'
import type { Pictures } from './load'
import type { Road } from './road'

export const vec4Of = (b: Box) => `vec4(${b.x0.toFixed(1)}, ${b.z0.toFixed(1)}, ${(b.x1 - b.x0).toFixed(1)}, ${(b.z1 - b.z0).toFixed(1)})`

export function pieceGeometry({ v, f, n, over }: Piece) {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(v, 3)); g.setAttribute('normal', new BufferAttribute(n, 3)); g.setAttribute('over', new BufferAttribute(over, 1)); g.setIndex(new BufferAttribute(f, 1))
  g.computeBoundingSphere()
  return g
}
/** The hills past the surveyed strip. */
export function hillGeometry({ v, f }: MountainFile, road: Road) {
  const g = new BufferGeometry(), index: number[] = []
  for (let i = 0; i < f.length; i += 3) {
    const [a, p, c] = [f[i] * 3, f[i + 1] * 3, f[i + 2] * 3], up = (v[p + 2] - v[a + 2]) * (v[c] - v[a]) - (v[p] - v[a]) * (v[c + 2] - v[a + 2])
    index.push(f[i], up > 0 ? f[i + 1] : f[i + 2], up > 0 ? f[i + 2] : f[i + 1])
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3)); g.setAttribute('over', new BufferAttribute(overRoad(v, road), 1)); g.setIndex(index)
  g.computeVertexNormals()
  return g
}

const ROCK = /* glsl */ `
  precision highp sampler2DArray;
  uniform sampler2DArray surfaceColour; uniform sampler2D nearPicture, farPicture;
  varying vec3 vPlace, vUp; varying float vOver;
  float high_ = 0.0;
  /** One side of a cliff, \`q\` metres along and up it. \`old\` is nought for granite and one for sandstone. */
  vec3 cliffFace(vec2 q, float old, out float high) {
    vec3 scan = texture(surfaceColour, vec3(q / vec2(19.0, 13.0), ${LAYER.rock})).rgb * 2.0, scan2 = texture(surfaceColour, vec3(q.yx / vec2(4.3, 5.1), ${LAYER.rock})).rgb * 2.0;
    // The light follows a smoother copy: every grain leaning its own way would look like gravel stuck to the cliff.
    float rough_ = dot(texture(surfaceColour, vec3(q / vec2(19.0, 13.0), ${LAYER.rock}), 2.5).rgb, vec3(0.66)), grain = dot(texture(surfaceColour, vec3(q.yx / vec2(4.3, 5.1), ${LAYER.rock}), 2.0).rgb, vec3(0.66));
    // Beds a metre or two thick, each cracked across into blocks of its own width.
    float h = q.y + layered(q * vec2(0.021, 0.035)) * 5.0 + noise(q * vec2(0.16, 0.3)) * 1.1, thick = 1.5, row = floor(h / thick), f = fract(h / thick), wide = 1.3 + 3.4 * hash(vec2(row, 3.0));
    float across = q.x / wide + hash(vec2(row, 8.0)) * 7.0 + (noise(q * 0.7) - 0.5) * 0.55, own = hash(vec2(floor(across), row)), g = fract(across), blur = max(fwidth(h) / thick, fwidth(across)), clear_ = 1.0 - smoothstep(0.12, 0.6, blur);
    float gap = min(min(f, 1.0 - f) * thick, min(g, 1.0 - g) * wide), crack = mix(0.86, smoothstep(0.0, 0.13, gap), clear_), some = smoothstep(0.3, 0.75, own) * smoothstep(0.35, 0.6, noise(q * 0.23 + 40.0));
    crack = mix(1.0, crack, 0.18 + 0.82 * some);
    float band = noise(vec2(h * 0.19, q.x * 0.006)) * 0.6 + noise(vec2(h * 0.83, q.x * 0.013 + 7.0)) * 0.4;
    vec3 red = mix(vec3(0.17, 0.072, 0.04), vec3(0.4, 0.2, 0.105), smoothstep(0.25, 0.72, band));
    red = mix(red, vec3(0.5, 0.36, 0.235), smoothstep(0.55, 0.85, layered(q * vec2(0.07, 0.16) + 21.0)) * 0.7);
    // Grey where it has weathered longest, and black where water runs down.
    red = mix(red, vec3(0.27, 0.235, 0.2), smoothstep(0.45, 0.7, layered(q * vec2(0.05, 0.03) + 5.0)) * 0.75);
    red *= mix(1.0, 0.45, smoothstep(0.6, 0.82, noise(vec2(q.x * 0.42, q.y * 0.03))) * 0.75);
    red *= mix(1.0, 0.8 + 0.4 * own, clear_) * mix(0.4, 1.0, crack);
    float split = smoothstep(0.0, 0.05, abs(layered(vec2(q.x * 0.21 + 0.35 * layered(q * 0.13), q.y * 0.075)) - 0.5));
    vec3 grey = mix(vec3(0.24, 0.215, 0.185), vec3(0.5, 0.46, 0.39), layered(q * vec2(0.13, 0.08) + 3.0)) * mix(0.55, 1.0, split);
    high = mix(split * 0.22 + rough_ * 0.3, crack * 0.3 + own * 0.22 * clear_ + rough_ * 0.1, old) + grain * 0.03;
    return mix(grey, red, old) * mix(vec3(1.0), scan, 0.75) * mix(vec3(1.0), scan2, 0.6);
  }
  vec3 cliffs(vec3 p, vec3 n, float old, out float high) {
    vec3 k = pow(abs(n) * vec3(1.0, 0.8, 1.0), vec3(6.0)), col = vec3(0.0); k /= k.x + k.y + k.z; float h; high = 0.0;
    if (k.x > 0.01) { col += cliffFace(p.zy, old, h) * k.x; high += h * k.x; }
    if (k.z > 0.01) { col += cliffFace(vec2(p.x + 300.0, p.y), old, h) * k.z; high += h * k.z; }
    if (k.y > 0.01) { col += cliffFace(p.xz * vec2(1.0, 0.8) + 90.0, old * 0.35, h) * k.y; high += h * k.y; }
    return col;
  }
  /** How much of a pattern still shows when a pixel covers this much of it. */
  float left_(vec2 q) { vec2 w = fwidth(q); return 1.0 - smoothstep(0.2, 0.75, max(w.x, w.y)); }
  /** Noise for plants at three sizes. On a steep bank it is laid on from the side, or it would run down it in streaks. */
  vec3 growth(vec3 p, vec3 n) {
    vec2 a = p.xz, b = abs(n.x) > abs(n.z) ? p.zy : p.xy; float t = smoothstep(0.76, 0.92, n.y);
    vec3 v = mix(vec3(layered(b * 0.37), layered(b * 2.3), noise(b * 11.0)), vec3(layered(a * 0.37), layered(a * 2.3), noise(a * 11.0)), t);
    vec2 c = t > 0.5 ? a : b;
    return mix(vec3(0.5), v, vec3(1.0, left_(c * 4.6), left_(c * 11.0)));
  }
  /** Blades and stalks from the scan of a lawn, as how much lighter or darker they are than the whole. For the bank beside the car. */
  float stalks(vec3 p, vec3 n) {
    vec3 k = pow(abs(n), vec3(4.0)); k /= k.x + k.y + k.z; float l = ${LAYER.grass}.0;
    vec3 c = texture(surfaceColour, vec3(p.zy / 2.3, l)).rgb * k.x + texture(surfaceColour, vec3(p.xz / 2.3, l)).rgb * k.y + texture(surfaceColour, vec3(p.xy / 2.3, l)).rgb * k.z;
    return dot(c, vec3(0.33)) / max(0.02, dot(textureLod(surfaceColour, vec3(0.5, 0.5, l), 8.0).rgb, vec3(0.33)));
  }
  /** Leans the light by how a height changes across the screen. Seen edge-on it changes too fast to follow. */
  vec3 leaning(vec3 n, vec3 seen, float high, float much) {
    vec3 dx = dFdx(seen), dy = dFdy(seen), r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1);
    vec3 grad = sign(det) * (dFdx(high) * r1 + dFdy(high) * r2);
    much *= smoothstep(0.02, 0.16, abs(dot(n, normalize(seen))));
    return normalize(abs(det) * n - clamp(much * grad, -abs(det) * 0.85, abs(det) * 0.85));
  }`

/** `plain` is for hills nobody comes near: the picture from space, with cliffs only where they show. */
export function landMaterial(pics: Pictures, surfaces: Surfaces) {
  const m = new MeshStandardMaterial({ roughness: 0.95, fog: false })
  m.onBeforeCompile = (shader) => {
    airUniforms(shader)
    Object.assign(shader.uniforms, { surfaceColour: { value: surfaces.colour }, nearPicture: { value: pics.near }, farPicture: { value: pics.far } })
    shader.vertexShader = must(must(shader.vertexShader, '#include <common>', '#include <common>\nattribute float over; varying vec3 vPlace, vUp; varying float vOver;'), '#include <project_vertex>', `vPlace = transformed; vUp = normal; vOver = over;\n${CURVE}\n#include <project_vertex>`)
    let f = must(shader.fragmentShader, 'void main() {', `${NOISE}\n${AIR}\n${ROCK}\nvoid main() {`)
    f = must(f, '#include <color_fragment>', `
      vec3 up_ = normalize(vUp); vec2 p_ = vPlace.xz; float far_ = length(vViewPosition), close_ = 1.0 - smoothstep(60.0, 420.0, far_);
      vec3 seen_ = texture2D(nearPicture, clamp((p_ - ${vec4Of(COAST_PICTURE)}.xy) / ${vec4Of(COAST_PICTURE)}.zw, 0.0, 1.0)).rgb;
      // The foot of a cliff leans halfway to the flat ground it stands on, which would draw plants up the rock. Its own slope says what it is.
      float own_ = abs(normalize(cross(dFdx(vPlace), dFdy(vPlace))).y), lie_ = mix(min(up_.y, own_), up_.y, smoothstep(0.22, 0.48, own_));
      float shine_ = dot(seen_, vec3(0.3, 0.6, 0.1));
      seen_ = mix(vec3(shine_), seen_, 0.78) * vec3(0.95, 1.0, 0.84);
      float wander_ = layered(p_ * 0.031), fine_, leaf_, tiny_; { vec3 g_ = growth(vPlace, up_); fine_ = g_.x; leaf_ = g_.y; tiny_ = g_.z; }
      // Granite gives way to sandstone a little above the road, not quite level.
      float old_ = smoothstep(-3.5, 1.5, vOver + (wander_ - 0.5) * 9.0);
      vec3 stone_ = cliffs(vPlace, up_, old_, high_);
      // Bushes at three sizes, greener in the gullies and browner on the spurs.
      float scrub_ = fine_ * 0.55 + leaf_ * 0.45;
      vec3 bush_ = mix(vec3(0.034, 0.048, 0.017), vec3(0.15, 0.142, 0.062), smoothstep(0.3, 0.68, scrub_)) * (0.72 + 0.5 * tiny_ * close_ + 1.5 * shine_);
      bush_ = mix(bush_, vec3(0.055, 0.075, 0.03) * (0.6 + scrub_), smoothstep(0.52, 0.72, wander_) * 0.6);
      vec3 cover_ = mix(seen_, bush_, 0.35 + 0.5 * close_);
      float near_ = 1.0 - smoothstep(25.0, 110.0, far_), stalk_ = near_ > 0.0 ? stalks(vPlace, up_) : 1.0;
      cover_ *= mix(1.0, 0.35 + 0.65 * stalk_ * stalk_, near_);
      // Loose sand and stones between them.
      cover_ = mix(cover_, vec3(0.3, 0.215, 0.14) * (0.55 + 0.7 * leaf_), smoothstep(0.62, 0.72, layered(p_ * 0.19 + 13.0)) * 0.55 * smoothstep(0.75, 0.9, up_.y));
      float bare_ = 1.0 - smoothstep(0.6, 0.84, lie_ + (wander_ - 0.5) * 0.24 + (fine_ - 0.5) * 0.3);
      // The sea keeps the lowest rocks bare, and black where it reaches.
      float spray_ = 1.0 - smoothstep(2.0, 11.0, vPlace.y + (fine_ - 0.5) * 9.0), steep_ = 1.0 - smoothstep(0.86, 0.97, up_.y);
      bare_ = max(bare_, spray_ * steep_);
      vec3 col_ = mix(cover_, stone_, bare_);
      // Ledges in the cliff hold plants.
      col_ = mix(col_, bush_, bare_ * smoothstep(0.42, 0.7, lie_) * smoothstep(0.5, 0.62, fine_) * 0.85 * (1.0 - spray_));
      col_ = mix(col_, vec3(0.045, 0.04, 0.034), (1.0 - smoothstep(0.5, 2.6, vPlace.y + (fine_ - 0.5) * 1.6)) * 0.8 * steep_);
      col_ = mix(col_, vec3(0.6, 0.54, 0.45), (1.0 - smoothstep(1.5, 4.0, vPlace.y)) * (1.0 - steep_) * step(-0.5, vPlace.y));
      // Gravel beside the tar.
      float verge_ = (1.0 - smoothstep(0.15, 0.7, abs(vOver + 0.3))) * smoothstep(0.9, 0.97, up_.y) * close_;
      col_ = mix(col_, vec3(0.31, 0.25, 0.19) * (0.55 + 0.55 * leaf_ + 0.35 * tiny_), verge_);
      // The light goes by the smooth lean of the hill, or every edge between two faces would show as a seam.
      high_ = mix(scrub_ * 0.2 + stalk_ * 0.03 * near_, high_, max(1.0 - smoothstep(0.6, 0.84, up_.y + (wander_ - 0.5) * 0.24 + (fine_ - 0.5) * 0.3), spray_ * steep_));
      diffuseColor.rgb = col_;`)
    // A stone on the dark side of the hill can't lean into the sun, where the hill's own shadow would speckle it.
    f = must(f, '#include <normal_fragment_maps>', `vec3 flat_ = normal;
      normal = leaning(normal, -vViewPosition, high_, 0.9 * (1.0 - smoothstep(30.0, 500.0, length(vViewPosition))) + 0.25);
      #if NUM_DIR_LIGHTS > 0
        vec3 sun_ = directionalLights[0].direction; float faces_ = dot(flat_, sun_);
        normal = normalize(normal - sun_ * max(0.0, dot(normal, sun_) - 1.2 * smoothstep(0.0, 0.3, faces_)));
      #endif`)
    f = must(f, '#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = through(gl_FragColor.rgb, length(vViewPosition), 1.0 - smoothstep(0.0, 900.0, vPlace.y));')
    shader.fragmentShader = f
  }
  return m
}

/** Hills out to the horizon, coloured from space. */
export function farMaterial(pics: Pictures) {
  const m = new MeshStandardMaterial({ roughness: 1, fog: false })
  m.customProgramCacheKey = () => 'coast far'
  m.onBeforeCompile = (shader) => {
    airUniforms(shader)
    shader.uniforms.farPicture = { value: pics.far }
    shader.vertexShader = must(must(shader.vertexShader, '#include <common>', '#include <common>\nvarying vec3 vPlace;'), '#include <project_vertex>', `vPlace = transformed;\n${CURVE}\n#include <project_vertex>`)
    let f = must(shader.fragmentShader, 'void main() {', `${AIR}\nuniform sampler2D farPicture; varying vec3 vPlace;\nvoid main() {`)
    f = must(f, '#include <color_fragment>', `vec3 col_ = texture2D(farPicture, clamp((vPlace.xz - ${vec4Of(COAST_HORIZON)}.xy) / ${vec4Of(COAST_HORIZON)}.zw, 0.0, 1.0)).rgb;
      diffuseColor.rgb = mix(vec3(dot(col_, vec3(0.3, 0.6, 0.1))), col_, 0.55) * vec3(0.92, 0.98, 0.86);`)
    f = must(f, '#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = through(gl_FragColor.rgb, length(vViewPosition), 1.0 - smoothstep(0.0, 900.0, vPlace.y));')
    shader.fragmentShader = f
  }
  return m
}
