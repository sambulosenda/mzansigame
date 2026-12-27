/** Everything seen from the top: the hills and the sea, the whole city as blocks with their real roofs, its trees, its lights after dark, and ships in the bay. */
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, MeshStandardMaterial, ShaderMaterial, Sphere, Vector3,
} from 'three'
import type { WebGLProgramParametersWithUniforms } from 'three'
import { WIND, SKY } from '../city/daylight'
import { seeded } from '../city/buildings'
import { Mesher, hex } from '../city/mesher'
import { mountainMaterial } from '../city/mountain'
import type { Surfaces } from '../city/surfaces'
import type { MountainFile } from '../shared/format'
import { PICTURES } from '../shared/mountain'
import type { ViewFile } from '../shared/mountain'
import type { Pictures } from './load'

/** The earth curves away: thirty metres lower at twenty kilometres, a quarter of a kilometre at sixty. */
export const CURVE = 'vec4 toEye = modelMatrix * vec4(transformed, 1.0); { vec2 off_ = toEye.xz - cameraPosition.xz; transformed.y -= dot(off_, off_) / 1.478e7; }'
/** Air between here and there, thicker near the sea than up on the mountain. Blue goes first. */
export const AIR = /* glsl */ `
  uniform vec3 hazeTone, duskTone, sunWay2;
  vec3 through(vec3 c, float far, float low) {
    vec3 left = exp(-far * vec3(1.0 / 76000.0, 1.0 / 52000.0, 1.0 / 35000.0) * mix(0.8, 1.25, low));
    return c * left + (hazeTone + duskTone * 0.12) * (1.0 - left);
  }`
export const airUniforms = (shader: WebGLProgramParametersWithUniforms) => { Object.assign(shader.uniforms, { hazeTone: SKY.haze, duskTone: SKY.dusk, sunWay2: SKY.sun }) }
export const must = (code: string, was: string, now: string) => { if (!code.includes(was)) throw new Error(`The shader no longer has ${was.slice(0, 50)}`); return code.replace(was, () => now) }

const boxes = Object.fromEntries((['city', 'near', 'far'] as const).map((k) => { const b = PICTURES[k]; return [k, `vec4(${b.x0.toFixed(1)}, ${b.z0.toFixed(1)}, ${(b.x1 - b.x0).toFixed(1)}, ${(b.z1 - b.z0).toFixed(1)})`] })) as Record<'city' | 'near' | 'far', string>
/** Looks the ground up in whichever picture is sharpest there. */
const LAND = /* glsl */ `
  uniform sampler2D cityPicture, nearPicture, farPicture, nearMask, farMask; uniform float lampsOn, seaTime;
  vec2 on(vec4 box, vec2 p) { return (p - box.xy) / box.zw; }
  vec3 calm(vec3 c) { float g = dot(c, vec3(0.3, 0.6, 0.1)); return mix(vec3(g), c, 0.82) * vec3(0.93, 0.98, 0.88); }
  float within(vec2 u, float edge) { vec2 d = min(u, 1.0 - u); return smoothstep(0.0, edge, min(d.x, d.y)); }
  /** Colour of the land, and in \`mask\`: water, shore, town. */
  vec3 landAt(vec2 p, out vec3 mask) {
    vec2 a = on(${boxes.city}, p), b = on(${boxes.near}, p), c = on(${boxes.far}, p);
    float inA = within(a, 0.02), inB = within(b, 0.03);
    vec3 col = texture2D(farPicture, clamp(c, 0.0, 1.0)).rgb, m = texture2D(farMask, clamp(c, 0.0, 1.0)).rgb;
    // From space the dry flats look pinker than they do from the mountain.
    col = mix(vec3(dot(col, vec3(0.3, 0.6, 0.1))), col, 0.55) * vec3(0.96, 1.02, 0.9);
    vec3 near_ = calm(texture2D(nearPicture, clamp(b, 0.0, 1.0)).rgb), nm = texture2D(nearMask, clamp(b, 0.0, 1.0)).rgb, city_ = calm(texture2D(cityPicture, clamp(a, 0.0, 1.0)).rgb);
    m.b = smoothstep(0.1, 0.35, dot(col, vec3(0.33))) * 0.6;
    col = mix(mix(col, near_, inB), city_, inA); mask = mix(m, nm, inB);
    return col;
  }`
const WATER = /* glsl */ `
  float wet = smoothstep(0.42, 0.58, landMask.r) * (1.0 - smoothstep(4.0, 9.0, vPlace.y));
  float sheen = 0.0;
  if (wet > 0.0) {
    // Open sea is deep blue. Over sand by the shore it turns to turquoise, with a white line where it breaks.
    float shore_ = 1.0 - smoothstep(0.55, 0.98, landMask.g), open = smoothstep(-2600.0, -3400.0, vPlace.x) + smoothstep(3500.0, 6000.0, vPlace.x);
    vec3 deep = mix(vec3(0.008, 0.045, 0.085), vec3(0.012, 0.075, 0.115), noise(vPlace.xz * 0.0006 + 3.0));
    deep = mix(deep, vec3(0.02, 0.19, 0.22), shore_ * 0.75);
    deep = mix(deep, land, 0.3);
    float roll = sin(landMask.g * 46.0 + seaTime * 0.35 + noise(vPlace.xz * 0.012) * 7.0);
    float foam = smoothstep(0.45, 0.95, roll) * smoothstep(0.80, 0.62, landMask.g) * smoothstep(0.35, 0.62, noise(vPlace.xz * 0.02 + seaTime * 0.02)) * clamp(open, 0.0, 1.0);
    land = mix(land, mix(deep, vec3(0.75, 0.8, 0.82), foam), wet);
    sheen = wet * (1.0 - foam);
  }`

/** What all the land shares, laid over a standard material. */
function wearLand(shader: WebGLProgramParametersWithUniforms, pics: Pictures) {
  airUniforms(shader)
  Object.assign(shader.uniforms, { cityPicture: { value: pics.city }, nearPicture: { value: pics.near }, farPicture: { value: pics.far }, nearMask: { value: pics.maskNear }, farMask: { value: pics.maskFar }, lampsOn: SKY.lamps, seaTime: WIND.time })
  shader.vertexShader = must(shader.vertexShader, '#include <project_vertex>', `${CURVE}\n#include <project_vertex>`)
  let f = must(shader.fragmentShader, 'void main() {', `${AIR}\n${LAND}\nvec3 landMask;\nvoid main() {`)
  f = must(f, '#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.32, sheen);`)
  // Small waves, too far off to see one by one, spread the sun into a path of light.
  f = must(f, '#include <lights_physical_fragment>', `
    if (sheen > 0.0) {
      vec2 w = vPlace.xz; float far_ = length(vViewPosition), fine_ = 1.0 - smoothstep(3000.0, 14000.0, far_);
      vec3 wave_ = vec3(noise(w * 0.05 + seaTime * 0.3) - 0.5, 0.0, noise(w.yx * 0.05 - seaTime * 0.25) - 0.5) * 0.16 * fine_ + vec3(noise(w * 0.009 + 4.0) - 0.5, 0.0, noise(w.yx * 0.011) - 0.5) * 0.06;
      normal = normalize(mix(normal, normalize((viewMatrix * vec4(wave_ + vec3(0.0, 1.0, 0.0), 0.0)).xyz), sheen));
    }
    #include <lights_physical_fragment>`)
  f = must(f, '#include <opaque_fragment>', `
    // After dark the streets glow.
    totalEmissiveRadiance += vec3(1.0, 0.55, 0.2) * landMask.b * lampsOn * (0.012 + 0.06 * smoothstep(0.62, 0.9, hash(floor(vPlace.xz / 42.0))));
    outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
    #include <opaque_fragment>
    gl_FragColor.rgb = through(gl_FragColor.rgb, length(vViewPosition), 1.0 - smoothstep(0.0, 900.0, vPlace.y));`)
  shader.fragmentShader = f
}

/** The hills close by, with the same cliffs as seen from town. */
export function nearMaterial(pics: Pictures, surfaces: Surfaces, close?: (shader: WebGLProgramParametersWithUniforms) => void) {
  const m = mountainMaterial(pics.near, surfaces, false), make = m.onBeforeCompile
  m.customProgramCacheKey = () => `mountain top ${!!close}`
  m.onBeforeCompile = (shader, gl) => {
    make.call(m, shader, gl)
    wearLand(shader, pics)
    let f = shader.fragmentShader
    f = must(f, 'vec3 land = texture2D(map, vMapUv).rgb;', 'vec3 land = landAt(vPlace.xz, landMask); vec3 seen_ = land; float town = landMask.b;')
    f = must(f, 'float high = smoothstep(130.0, 210.0, vPlace.y)', 'float high = smoothstep(90.0, 190.0, vPlace.y) * (1.0 - town)')
    // The mountain's own shader greens every slope. Suburbs that climb it keep their streets.
    if (f.includes('float wild = smoothstep(120.0, 200.0, vPlace.y);')) f = f.replace('float wild = smoothstep(120.0, 200.0, vPlace.y);', 'float wild = smoothstep(120.0, 200.0, vPlace.y) * (1.0 - town);')
    f = must(f, '#include <color_fragment>', `
      { vec3 land = mix(diffuseColor.rgb, seen_ * 0.92, max(town * (1.0 - smoothstep(260.0, 330.0, vPlace.y)), 1.0 - smoothstep(110.0, 180.0, vPlace.y)));
        ${WATER}
        diffuseColor.rgb = land; sheen_ = sheen; }
      #include <color_fragment>`)
    f = must(f, 'vec3 landMask;', 'vec3 landMask; float sheen_ = 0.0;').replaceAll('sheen)', 'sheen_)').replaceAll('sheen > 0.0', 'sheen_ > 0.0')
    shader.fragmentShader = f
    close?.(shader)
  }
  return m
}

/** Everything further off, out to the horizon. */
export function farMaterial(pics: Pictures) {
  const m = new MeshStandardMaterial({ roughness: 0.95, side: DoubleSide })
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = must(shader.vertexShader, '#include <common>', '#include <common>\nvarying vec3 vPlace;')
    shader.vertexShader = must(shader.vertexShader, '#include <project_vertex>', 'vPlace = transformed;\n#include <project_vertex>')
    shader.fragmentShader = must(shader.fragmentShader, 'void main() {', `varying vec3 vPlace;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {`)
    wearLand(shader, pics)
    shader.fragmentShader = must(shader.fragmentShader, '#include <color_fragment>', `vec3 land = landAt(vPlace.xz, landMask) * 0.95;
      ${WATER}
      diffuseColor.rgb = land;`)
  }
  return m
}

export function terrain({ v, f }: MountainFile) {
  const g = new BufferGeometry(), b = PICTURES.near, uv = new Float32Array((v.length / 3) * 2), index: number[] = []
  for (let i = 0; i < v.length / 3; i++) uv.set([(v[i * 3] - b.x0) / (b.x1 - b.x0), (v[i * 3 + 2] - b.z0) / (b.z1 - b.z0)], i * 2)
  for (let i = 0; i < f.length; i += 3) {
    const [a, p, c] = [f[i] * 3, f[i + 1] * 3, f[i + 2] * 3], up = (v[p + 2] - v[a + 2]) * (v[c] - v[a]) - (v[p] - v[a]) * (v[c + 2] - v[a + 2])
    index.push(f[i], up > 0 ? f[i + 1] : f[i + 2], up > 0 ? f[i + 2] : f[i + 1])
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3))
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Sea all round the edge of the map, and beyond it to the east the mountains across the Cape Flats, which the pictures don't reach. */
export function rimOfTheWorld() {
  const b = PICTURES.far, step = 6000, n = 26, pos: number[] = [], idx: number[] = [], noise = (x: number, z: number) => Math.sin(x * 0.00021 + 1.3) * Math.cos(z * 0.00027) + 0.55 * Math.sin(x * 0.0006 + z * 0.00041) + 0.35 * Math.sin(z * 0.0011 + x * 0.0003)
  const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, wide = n * 2 + 1
  for (let r = -n; r <= n; r++) for (let c = -n; c <= n; c++) {
    const x = cx + c * step, z = cz + r * step, east = x > b.x1 - 100 && z > b.z0 - 60000 && z < b.z1 - 8000 && x < b.x1 + 42000
    pos.push(x, east ? Math.max(20, 620 + 620 * noise(x, z)) * Math.min(1, (x - b.x1 + 3000) / 9000) : -6, z)
  }
  for (let r = 0; r < n * 2; r++) for (let c = 0; c < n * 2; c++) {
    const a = r * wide + c, inHole = [a, a + 1, a + wide, a + wide + 1].every((i) => pos[i * 3] > b.x0 && pos[i * 3] < b.x1 && pos[i * 3 + 2] > b.z0 && pos[i * 3 + 2] < b.z1)
    if (!inHole) idx.push(a, a + wide, a + 1, a + 1, a + wide, a + wide + 1)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export const everywhere = new Sphere(new Vector3(), 1e6)
const inst = (g: InstancedBufferGeometry, name: string, size: number, data: Float32Array) => g.setAttribute(name, new InstancedBufferAttribute(data, size))

/** What a corner of a home belongs to: its walls, a lean-to at the back, the chimney or a roof with eaves. */
const PART = { walls: 0, room: 1, chimney: 2, roof: 3 }
const BOX = [[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1], [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]], RIDGE = [[-1, 2, 0], [1, 2, 0]]
const SIDES = [0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0], LID = [4, 7, 6, 4, 6, 5], PITCH = [0, 4, 5, 0, 5, 1, 2, 5, 4, 2, 4, 3, 1, 5, 2, 3, 4, 0]
/** Where the cable car sets out. Homes this side of town are seen from close by. */
const BELOW = [-1455, 2800]

/**
 * Every building in two draws: plain ones, and those within `close` metres of the cable car, which have eaves, chimneys and back rooms.
 * The first in the file show most, so phones stop early.
 */
export function homesGeometry({ homes: h }: Pick<ViewFile, 'homes'>, most: number, close: number, below = BELOW) {
  // The cable stations and the café have proper models of their own.
  const own = (x: number, z: number) => below === BELOW && (x > -1520 && x < -1395 && z > 2785 && z < 2870 || x > -1510 && x < -1380 && z > 3780 && z < 3970)
  const all = Array.from({ length: Math.min(most, h.x.length) }, (_, i) => i).filter((i) => !own(h.x[i] / 2, h.z[i] / 2)), near = (i: number) => Math.hypot(h.x[i] / 2 - below[0], h.z[i] / 2 - below[1]) < close
  const make = (list: number[], corners: number[][], part: number[], index: number[]) => {
    const g = new InstancedBufferGeometry(), at = new Float32Array(list.length * 4), size = new Float32Array(list.length * 4)
    g.setAttribute('position', new BufferAttribute(new Float32Array(corners.flat()), 3))
    g.setAttribute('part', new BufferAttribute(new Float32Array(part), 1))
    g.setIndex(index)
    list.forEach((i, k) => { at.set([h.x[i] / 2, h.base[i], h.z[i] / 2, (h.turn[i] * Math.PI) / 180], k * 4); size.set([h.long[i] / 2, h.high[i] / 2, h.wide[i] / 2, h.roof[i] / 10], k * 4) })
    inst(g, 'at', 4, at); inst(g, 'size', 4, size)
    g.instanceCount = list.length
    g.boundingSphere = everywhere
    return g
  }
  const from = (n: number, index: number[]) => index.map((i) => i + n), eaves = BOX.slice(4)
  return {
    // Four corners at the ground, four at the eaves, two along the ridge.
    plain: make(all.filter((i) => !near(i)), [...BOX, ...RIDGE], Array(10).fill(PART.walls), [...SIDES, ...from(4, PITCH)]),
    close: make(all.filter(near), [...BOX, ...eaves, ...RIDGE, ...BOX, ...BOX], [...Array(8).fill(PART.walls), ...Array(6).fill(PART.roof), ...Array(8).fill(PART.room), ...Array(8).fill(PART.chimney)], [...SIDES, ...from(8, PITCH), ...from(14, [...SIDES, ...LID]), ...from(22, [...SIDES, ...LID])]),
  }
}

/** `box` is what the near picture covers, where there is no sharper one of the town. */
export function homesMaterial(pics: Pick<Pictures, 'city' | 'near'>, box = boxes.near) {
  const m = new MeshStandardMaterial({ roughness: 0.86 })
  m.customProgramCacheKey = () => `homes ${box}`
  m.onBeforeCompile = (shader) => {
    airUniforms(shader)
    Object.assign(shader.uniforms, { cityPicture: { value: pics.city }, nearPicture: { value: pics.near }, lampsOn: SKY.lamps, mainsOn: SKY.mains })
    shader.vertexShader = must(shader.vertexShader, '#include <common>', `#include <common>
      attribute vec4 at, size; attribute float part; uniform sampler2D cityPicture, nearPicture; varying vec3 vPlace, vRoof; varying vec4 vWall; varying float vWho, vPart;
      float hash1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }`)
    shader.vertexShader = must(shader.vertexShader, '#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
    shader.vertexShader = must(shader.vertexShader, '#include <begin_vertex>', `
      float ridge_ = step(1.5, position.y), top_ = step(0.5, position.y), c_ = cos(at.w), s_ = sin(at.w);
      // Hipped at the ends unless it is nearly square.
      vec2 flat_ = vec2(position.x * (size.x - ridge_ * min(size.x * 0.8, size.z * 0.8) * step(0.45, size.w)), position.z * size.z);
      vWho = hash1(at.x + at.z * 0.37); vPart = part;
      float up_ = top_ * size.y + ridge_ * size.w * size.z, pitched_ = step(0.15, size.w);
      vWall = vec4(position.x * size.x, position.y * size.y, position.z * size.z, size.y);
      if (part > 2.5) { flat_ += sign(position.xz) * (1.0 - ridge_) * 0.4 * pitched_; up_ -= (1.0 - ridge_) * 0.22 * pitched_; }
      else if (part > 1.5) {
        // The chimney stands on the ridge, not on every house.
        float is_ = pitched_ * step(0.45, hash1(vWho * 31.0)) * step(size.y, 12.0);
        flat_ = vec2((vWho - 0.5) * size.x * 0.7, size.z * 0.22) + position.xz * vec2(0.45, 0.3) * is_;
        up_ = size.y + top_ * is_ * (size.w * size.z + 0.55);
      } else if (part > 0.5) {
        // A lower room built on at one side, with its roof falling away from the house.
        float is_ = step(0.3, hash1(vWho * 17.0)) * step(size.y, 12.0) * step(size.x, 14.0), side_ = step(0.5, hash1(vWho * 23.0)) * 2.0 - 1.0, deep_ = min(size.z * 0.5, 1.7);
        flat_ = vec2((hash1(vWho * 41.0) - 0.5) * size.x * 0.9 + position.x * size.x * 0.46, side_ * (size.z - 0.05 + deep_) + position.z * deep_) * is_;
        up_ = (top_ * (size.y - 0.9 - 0.8 * step(0.0, position.z * side_)) - (1.0 - top_)) * is_;
        vWall = vec4(flat_.x, max(0.0, up_), flat_.y, size.y);
      }
      vec3 transformed = vec3(at.x + flat_.x * c_ - flat_.y * s_, at.y + up_, at.z + flat_.x * s_ + flat_.y * c_);
      vec2 a_ = (at.xz - ${boxes.city}.xy) / ${boxes.city}.zw, b_ = (at.xz - ${box}.xy) / ${box}.zw;
      bool in_ = ${box === boxes.near} && a_.x > 0.01 && a_.y > 0.01 && a_.x < 0.99 && a_.y < 0.99;
      vRoof = in_ ? textureLod(cityPicture, a_, 0.0).rgb : textureLod(nearPicture, b_, 0.0).rgb;
      vPlace = transformed;`)
    shader.vertexShader = must(shader.vertexShader, '#include <project_vertex>', `${CURVE}\n#include <project_vertex>`)
    let f = must(shader.fragmentShader, 'void main() {', `${AIR}
      uniform float lampsOn, mainsOn; varying vec3 vPlace, vRoof; varying vec4 vWall; varying float vWho, vPart;
      float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      vec3 facing_; float lit_;
      void main() {
        facing_ = normalize(cross(dFdx(vPlace), dFdy(vPlace)));
        if (dot(facing_, cameraPosition - vPlace) < 0.0) facing_ = -facing_;`)
    f = must(f, '#include <color_fragment>', `
      float roof_ = smoothstep(0.25, 0.4, facing_.y);
      vec3 paint_ = mix(mix(vec3(0.62, 0.58, 0.5), vec3(0.72, 0.71, 0.68), hash2(vec2(vWho * 91.0, 2.0))), mix(vec3(0.42, 0.27, 0.19), vec3(0.34, 0.35, 0.37), step(0.5, hash2(vec2(vWho * 57.0, 5.0)))), step(0.78, vWho)) * 0.78;
      // Rows of windows, fading into an even tone where they are too small to see.
      float s_ = abs(dot(facing_.xz, facing_.xz)) > 0.0 && abs(vWall.x) > abs(vWall.z) * 0.0 ? 1.0 : 1.0;
      vec2 cell_ = vec2((abs(dFdx(vWall.x)) + abs(dFdy(vWall.x)) > abs(dFdx(vWall.z)) + abs(dFdy(vWall.z)) ? vWall.x : vWall.z) / 3.4, vWall.y / 3.3), in_ = fract(cell_);
      float small_ = max(length(vec2(dFdx(cell_.x), dFdy(cell_.x))), length(vec2(dFdx(cell_.y), dFdy(cell_.y)))), sharp_ = 1.0 - smoothstep(0.3, 1.1, small_);
      float pane_ = step(0.24, in_.x) * step(in_.x, 0.76) * step(0.3, in_.y) * step(in_.y, 0.78) * step(0.4, vWall.y);
      float dark_ = mix(0.25, pane_, sharp_);
      vec3 wall_ = mix(paint_, vec3(0.035, 0.05, 0.065), dark_ * 0.82) * mix(0.62, 1.0, smoothstep(0.0, 5.0, vWall.y));
      float who_ = hash2(floor(cell_) + vWho * 77.0);
      lit_ = (1.0 - roof_) * mix(0.1, pane_ * step(0.62, who_), sharp_) * s_;
      diffuseColor.rgb = mix(wall_, mix(vec3(dot(vRoof, vec3(0.33))), vRoof, 0.92) * vec3(0.84, 0.83, 0.79), roof_);
      if (vPart > 0.5) {
        // Close by, roofs have rows of tiles or sheets of iron, and every one its own age.
        float rows_ = vPlace.y * 5.0, fine_ = 1.0 - smoothstep(0.25, 0.9, fwidth(rows_)), iron_ = step(0.62, hash2(vec2(vWho * 13.0, 8.0)));
        vec3 aged_ = diffuseColor.rgb * mix(0.84, 1.14, hash2(vec2(vWho * 29.0, 4.0))) * (1.0 - 0.24 * fine_ * (1.0 - iron_) * smoothstep(0.25, 0.75, abs(fract(rows_) - 0.5) * 2.0));
        if (vPart > 0.5 && vPart < 1.5) aged_ = mix(aged_, vec3(0.3, 0.31, 0.32), 0.45);
        diffuseColor.rgb = mix(diffuseColor.rgb, aged_, roof_);
        if (vPart > 1.5 && vPart < 2.5) { diffuseColor.rgb = mix(paint_, vec3(0.2, 0.1, 0.07), 0.35); lit_ = 0.0; }
      }`)
    f = must(f, '#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(facing_, 0.0)).xyz);')
    f = must(f, '#include <opaque_fragment>', `
      outgoingLight += mix(vec3(1.0, 0.62, 0.28), vec3(0.9, 0.85, 0.7), step(0.8, vWho)) * lit_ * lampsOn * mainsOn * 0.55;
      #include <opaque_fragment>
      gl_FragColor.rgb = through(gl_FragColor.rgb, length(vViewPosition), 1.0);`)
    shader.fragmentShader = f
  }
  return m
}

export function treesGeometry({ trees: t }: ViewFile, most: number) {
  const g = new InstancedBufferGeometry(), blob = new IcosahedronGeometry(1, 1), n = Math.min(most, t.x.length), at = new Float32Array(n * 4)
  g.setAttribute('position', blob.attributes.position)
  g.setAttribute('normal', blob.attributes.normal)
  for (let i = 0; i < n; i++) at.set([t.x[i] / 2, t.y[i], t.z[i] / 2, t.r[i]], i * 4)
  inst(g, 'at', 4, at)
  g.instanceCount = n
  g.boundingSphere = everywhere
  return g
}
export function treesMaterial() {
  const m = new MeshStandardMaterial({ roughness: 1 })
  m.onBeforeCompile = (shader) => {
    airUniforms(shader)
    shader.vertexShader = must(shader.vertexShader, '#include <common>', '#include <common>\nattribute vec4 at; varying vec3 vTint;')
    shader.vertexShader = must(shader.vertexShader, '#include <begin_vertex>', `float own_ = fract(sin(at.x * 0.7 + at.z) * 437.5), own2_ = fract(own_ * 57.3);
      vec3 lump_ = position * (1.0 + 0.22 * sin(position.x * 5.0 + own_ * 9.0) * cos(position.z * 4.0 + own_ * 5.0));
      vec3 transformed = vec3(at.x, at.y + at.w * 0.75, at.z) + lump_ * at.w * vec3(1.0 + own2_ * 0.5, 0.85, 1.0 + own_ * 0.5);
      vTint = mix(vec3(0.028, 0.05, 0.02), vec3(0.075, 0.095, 0.035), own_) * (0.55 + 0.6 * smoothstep(-0.7, 0.8, position.y));`)
    shader.vertexShader = must(shader.vertexShader, '#include <project_vertex>', `${CURVE}\n#include <project_vertex>`)
    let f = must(shader.fragmentShader, 'void main() {', `${AIR}\nvarying vec3 vTint;\nvoid main() {`)
    f = must(f, '#include <color_fragment>', 'diffuseColor.rgb = vTint;')
    f = must(f, '#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = through(gl_FragColor.rgb, length(vViewPosition), 1.0);')
    shader.fragmentShader = f
  }
  return m
}

/** Street lamps, seen as points of light. */
export function lampsGeometry({ lamps: l }: ViewFile) {
  const g = new BufferGeometry(), pos = new Float32Array(l.x.length * 3)
  for (let i = 0; i < l.x.length; i++) pos.set([l.x[i] / 2, l.y[i], l.z[i] / 2], i * 3)
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.boundingSphere = everywhere
  return g
}
export const lampsMaterial = () => new ShaderMaterial({
  transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false, uniforms: { lamps: SKY.lamps, mains: SKY.mains, time: WIND.time, sharp: { value: 1 } },
  vertexShader: `uniform float sharp, time; varying float bright; varying float cool;
    void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.0); float own = fract(sin(position.x * 3.1 + position.z) * 437.5);
      gl_Position = projectionMatrix * p; float far = -p.z;
      gl_PointSize = clamp(9000.0 / far, 1.4, 5.0) * sharp;
      bright = exp(-far / 9000.0) * (0.75 + 0.25 * sin(time * 3.0 + own * 40.0)) * min(1.0, 2600.0 / far + 0.35); cool = step(0.72, own);
    }`,
  fragmentShader: `uniform float lamps, mains; varying float bright, cool;
    void main() { float k = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0); gl_FragColor = vec4(mix(vec3(1.0, 0.55, 0.2), vec3(0.85, 0.9, 1.0), cool) * k * bright * lamps * mix(0.12, 1.0, mains) * 2.4, 1.0); }`,
})

/** The stadium in Green Point, and ships waiting outside the harbour. */
export function landmarks() {
  const m = new Mesher(), white = hex(0xdfe2e2), pale = hex(0xb9bfc2), at: [number, number] = [-702, -2140], n = 40, base = 6
  const ring = (k: number, a: number, b: number, y: number): [number, number, number] => { const t = (k / n) * Math.PI * 2, c = Math.cos(0.25), s = Math.sin(0.25), u = Math.cos(t) * a, v = Math.sin(t) * b; return [at[0] + u * c - v * s, y, at[1] + u * s + v * c] }
  for (let k = 0; k < n; k++) {
    // A white bowl leaning outwards, with a roof open in the middle.
    m.quad(ring(k + 1, 134, 116, base), ring(k, 134, 116, base), ring(k, 147, 129, base + 38), ring(k + 1, 147, 129, base + 38), white)
    m.quad(ring(k + 1, 147, 129, base + 38), ring(k, 147, 129, base + 38), ring(k, 84, 62, base + 46), ring(k + 1, 84, 62, base + 46), pale)
    m.quad(ring(k, 84, 62, base + 46), ring(k + 1, 84, 62, base + 46), ring(k + 1, 70, 48, base + 2), ring(k, 70, 48, base + 2), hex(0x6d7478))
  }
  const r = seeded(5, 81)
  for (const [x, z, turn, long] of [[-1900, -6900, 0.5, 190], [900, -7800, 0.7, 240], [2900, -5600, 0.4, 170], [-4300, -9200, 0.6, 210], [4600, -8300, 0.55, 280], [-7200, -6100, 2.2, 230], [1500, -11200, 0.6, 200], [-12500, -1500, 1.7, 260]]) {
    const u: [number, number] = [Math.cos(turn), Math.sin(turn)], hull = [0x7d2420, 0x24405f, 0x2c2f33, 0x3c5a45][Math.floor(r() * 4)], go = (s: number): [number, number, number] => [x + u[0] * s, 0, z + u[1] * s]
    m.box([x, -1, z], u, [long, 13, 32], hex(hull)); m.box([...go(long * 0.52).slice(0, 1), -1, go(long * 0.52)[2]] as [number, number, number], u, [long * 0.1, 15, 20], hex(hull))
    m.box([go(-long * 0.4)[0], 12, go(-long * 0.4)[2]], u, [long * 0.08, 24, 28], hex(0xe8e6df))
    if (long > 220) for (let k = -3; k < 5; k++) m.box([go(k * long * 0.085)[0], 12, go(k * long * 0.085)[2]], u, [long * 0.075, 9 + r() * 9, 29], hex([0xb5482f, 0x2f5f8a, 0xd0a13a, 0x8a8f92][Math.floor(r() * 4)]))
    else m.box([go(long * 0.08)[0], 12, go(long * 0.08)[2]], u, [long * 0.7, 2.5, 26], hex(0x8b5a45))
  }
  return m.build()
}
/** Plain painted things far off, seen through the same air. */
export function farPaint() {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: DoubleSide })
  m.onBeforeCompile = (shader) => {
    airUniforms(shader)
    shader.vertexShader = must(must(shader.vertexShader, '#include <color_vertex>', 'vColor = vec4(color.rgb * color.rgb, 1.0);'), '#include <project_vertex>', `${CURVE}\n#include <project_vertex>`)
    shader.fragmentShader = must(must(shader.fragmentShader, 'void main() {', `${AIR}\nvoid main() {`), '#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = through(gl_FragColor.rgb, length(vViewPosition), 1.0);')
  }
  return m
}
