import { CanvasTexture, DoubleSide, MeshStandardMaterial, RepeatWrapping } from 'three'
import type { MeshStandardMaterialParameters, Texture } from 'three'
import { LAYER, LAYER_GAIN, LAYER_SCALE } from './surfaces'
import type { Surfaces } from './surfaces'

const N = LAYER_SCALE.length
const floats = (list: number[]) => `float[${list.length}](${list.map((v) => v.toFixed(5)).join(', ')})`

const HELPERS = /* glsl */ `
  precision highp sampler2DArray;
  uniform sampler2DArray surfaceColour;
  uniform sampler2DArray surfaceDetail;
  uniform samplerCube street;
  varying vec2 vMetres;
  flat varying float vLayer;
  varying vec3 vPlace;
  const float SCALE[${N}] = ${floats(LAYER_SCALE)};
  const float GAIN[${N}] = ${floats(LAYER_GAIN)};

  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  mat3 frameOf(vec3 n, vec2 uv) {
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
    vec2 s = dFdx(uv), t = dFdy(uv);
    vec3 a = cross(q1, n), b = cross(n, q0);
    vec3 T = a * s.x + b * t.x, B = a * s.y + b * t.y;
    float len = max(dot(T, T), dot(B, B));
    float k = len == 0.0 ? 0.0 : inversesqrt(len);
    return mat3(T * k, B * k, n);
  }

  /** A room behind each window, traced as a box, so glass has depth without any extra shapes. */
  vec3 room(vec2 uv, vec3 ray, bool shop) {
    vec2 cell = floor(uv), p = fract(uv);
    vec3 size = shop ? vec3(4.2, 3.9, 6.0) : vec3(3.2, 3.4, 4.5);
    vec3 d = ray / size;
    d.z = max(d.z, 0.02);
    vec3 far = vec3(d.x > 0.0 ? (1.0 - p.x) / d.x : -p.x / min(d.x, -1e-4), d.y > 0.0 ? (1.0 - p.y) / d.y : -p.y / min(d.y, -1e-4), 1.0 / d.z);
    float t = min(far.x, min(far.y, far.z));
    vec3 hit = vec3(p, 0.0) + d * t;
    float r = hash(cell + 3.7), r2 = hash(cell + 19.1);
    vec3 paint = mix(vec3(0.62, 0.56, 0.46), vec3(0.42, 0.5, 0.52), r);
    vec3 c;
    if (t == far.y) c = d.y > 0.0 ? vec3(0.6) : vec3(0.22, 0.15, 0.1);
    else c = paint * (t == far.z ? 1.0 : 0.7);
    float light = shop ? 0.5 : 0.16;
    if (shop) {
      // Shelves of goods along the walls, and rows of ceiling lamps.
      if (t != far.y && hit.y > 0.06 && hit.y < 0.66) {
        vec2 g = vec2((t == far.z ? hit.x * 14.0 : hit.z * 18.0), hit.y * 9.0);
        vec2 id = floor(g), q = fract(g);
        float h = hash(id + cell * 7.0);
        vec3 goods = 0.5 + 0.5 * cos(6.283 * (h + vec3(0.0, 0.33, 0.6)));
        goods = mix(vec3(0.7, 0.64, 0.54), goods, 0.28) * (0.35 + 0.5 * hash(id * 1.7 + 3.0));
        c = q.y < 0.12 ? vec3(0.3, 0.22, 0.15) : q.y < 0.35 + h * 0.6 && q.x > 0.08 ? goods : c * 0.35;
      }
      if (t == far.y && d.y > 0.0) {
        vec2 lamp = abs(fract(hit.xz * vec2(2.0, 3.0)) - 0.5);
        c += smoothstep(0.16, 0.1, max(lamp.x, lamp.y)) * vec3(6.0, 5.0, 3.6);
      }
      light *= 0.55 + 0.7 * r2;
    } else if (r2 > 0.86) { light = 0.45; c *= vec3(1.25, 1.0, 0.7); }
    c *= light * (1.0 - 0.6 * hit.z);
    if (!shop) {
      // Curtains and half-drawn blinds hang just inside the glass.
      float open = 0.1 + 0.26 * r;
      float fold = 0.75 + 0.25 * sin(p.x * 160.0);
      if (r2 < 0.45 && min(p.x, 1.0 - p.x) < 0.3 + open * 0.4) c = vec3(0.5, 0.47, 0.41) * fold * 0.5;
      else if (r2 > 0.6 && p.y > 0.42 + r * 0.4) c = vec3(0.52, 0.5, 0.45) * 0.5 * (0.85 + 0.15 * step(0.5, fract(p.y * 40.0)));
    }
    return c;
  }
`

const SURFACE = /* glsl */ `
  int id = int(vLayer + 0.5);
  float surfaceRough = 0.62, surfaceMetal = 0.0, mirror = 0.0;
  vec3 surfaceNormal = vec3(0.0, 0.0, 1.0), glow = vec3(0.0);
  vec2 frameUv = vMetres;
  diffuseColor.rgb = vColor.rgb;
  if (id < ${N}) {
    vec2 uv = vMetres * SCALE[id];
    // Two sizes of the same scan hide the repeat.
    float far = smoothstep(12.0, 60.0, length(vViewPosition));
    vec3 scan = texture(surfaceColour, vec3(uv, id)).rgb;
    vec4 detail = texture(surfaceDetail, vec3(uv, id));
    if (id < ${LAYER.signsA}) {
      vec3 wide = texture(surfaceColour, vec3(uv * 0.27 + 0.37, id)).rgb;
      scan = mix(scan, sqrt(scan * wide), 0.35 + 0.3 * far);
    }
    diffuseColor.rgb *= scan * GAIN[id];
    surfaceNormal.xy = detail.xy * 2.0 - 1.0;
    surfaceNormal.z = sqrt(max(0.05, 1.0 - dot(surfaceNormal.xy, surfaceNormal.xy)));
    surfaceRough = detail.b;
    if (id == ${LAYER.stucco} || id == ${LAYER.plaster} || id == ${LAYER.concrete}) {
      // Rain streaks, blotches and sun-bleached patches.
      float streak = noise(vec2(vMetres.x * 5.0, vMetres.y * 0.35)) * noise(vec2(vMetres.x * 1.1 + 7.0, vMetres.y * 0.12));
      float blotch = noise(vMetres * 0.45 + vPlace.xz * 0.05);
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.66, 0.61, 0.54), smoothstep(0.25, 0.75, streak) * 0.55);
      diffuseColor.rgb *= 0.88 + 0.2 * blotch;
      surfaceRough = min(1.0, surfaceRough + 0.1);
    }
    if (id == ${LAYER.asphalt}) {
      float worn = noise(vPlace.xz * 0.22) * 0.6 + noise(vPlace.xz * 1.3) * 0.4;
      diffuseColor.rgb *= 0.62 + 0.42 * worn;
    }
    if (id == ${LAYER.slabs} || id == ${LAYER.brickPaving}) diffuseColor.rgb *= 0.78 + 0.34 * noise(vPlace.xz * 0.5);
    if (id == ${LAYER.iron}) surfaceRough = 0.55;
  } else if (id == ${LAYER.gloss}) { surfaceRough = 0.3; mirror = 1.0; }
  else if (id == ${LAYER.metal}) { surfaceRough = 0.42; surfaceMetal = 0.7; }
  else if (id >= ${LAYER.sashRow}) {
    // Windows seen from too far away to need real frames and sills.
    vec2 p = fract(vMetres);
    vec4 edge = id == ${LAYER.sashRow} ? vec4(0.32, 0.22, 0.68, 0.8) : id == ${LAYER.officeRow} ? vec4(0.06, 0.28, 0.94, 0.78) : id == ${LAYER.curtainRow} ? vec4(0.03, 0.05, 0.97, 0.95) : vec4(0.08, 0.1, 0.92, 0.72);
    vec2 w = fwidth(vMetres) * 0.7 + 0.002;
    vec2 in2 = smoothstep(edge.xy - w, edge.xy + w, p) * (1.0 - smoothstep(edge.zw - w, edge.zw + w, p));
    float pane = in2.x * in2.y;
    float r = hash(floor(vMetres) + 5.0);
    vec3 wall = diffuseColor.rgb * (0.86 + 0.18 * noise(vPlace.xy * 0.4 + vPlace.zy * 0.4));
    diffuseColor.rgb = mix(wall, vec3(0.05, 0.06, 0.07) + r * 0.05, pane);
    surfaceRough = mix(0.85, 0.08, pane);
    mirror = pane * 0.8;
  }
`

/** The one material for buildings, streets and furniture: each corner says which surface it is made of. */
export function cityMaterial(surfaces: Surfaces, street: { value: Texture | null }, options: MeshStandardMaterialParameters = {}) {
  const material = new MeshStandardMaterial({ vertexColors: true, ...options })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { surfaceColour: { value: surfaces.colour }, surfaceDetail: { value: surfaces.detail }, street })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float layer;\nvarying vec2 vMetres;\nflat varying float vLayer;\nvarying vec3 vPlace;')
      // Colours are stored as square roots to keep dark tones smooth in 8 bits.
      .replace('#include <color_vertex>', `
        vColor = vec4(color.rgb * color.rgb, 1.0);
        #ifdef USE_INSTANCING_COLOR
          if (color.b > 0.99) vColor.rgb *= instanceColor.rgb;
        #endif
        vMetres = uv; vLayer = layer;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 placed = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          placed = instanceMatrix * placed;
        #endif
        vPlace = (modelMatrix * placed).xyz;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${HELPERS}\nvoid main() {`)
      .replace('#include <color_fragment>', SURFACE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = surfaceRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = surfaceMetal;')
      .replace('#include <normal_fragment_maps>', `
        if (id < ${N}) normal = normalize(frameOf(normal, frameUv) * surfaceNormal);
        if (id == ${LAYER.glass} || id == ${LAYER.shopGlass}) {
          mat3 f = frameOf(normal, frameUv);
          vec3 look = -normalize(vViewPosition);
          glow = room(vMetres, vec3(dot(look, normalize(f[0])), dot(look, normalize(f[1])), -dot(look, normal)), id == ${LAYER.shopGlass});
          diffuseColor.rgb = vec3(0.012, 0.016, 0.016);
          roughnessFactor = 0.07;
          mirror = 1.0;
          // Old panes are never quite flat.
          vec2 wave = vec2(noise(vMetres * vec2(5.0, 7.0)), noise(vMetres * vec2(6.0, 4.0) + 9.0)) - 0.5;
          normal = normalize(normal + (f[0] * wave.x + f[1] * wave.y) * 0.035);
        }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        if (mirror > 0.0) {
          vec3 eye = normalize(vViewPosition);
          float facing = saturate(dot(eye, normal));
          float bounce = mix(0.07, 1.0, pow(1.0 - facing, 5.0));
          vec3 way = inverseTransformDirection(reflect(-eye, normal), viewMatrix);
          vec3 seen = textureLod(street, way, surfaceRough * 5.0).rgb;
          reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, min(seen, 6.0) * bounce, mirror);
          glow *= 1.0 - bounce;
        }
        totalEmissiveRadiance += glow;`)
  }
  material.customProgramCacheKey = () => 'city'
  return material
}

/** Cast-iron balcony railings and trim, cut out of flat panels. */
export function laceMaterial() {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d')!
  c.strokeStyle = c.fillStyle = '#fff'
  const line = (w: number, path: () => void) => { c.lineWidth = w; c.beginPath(); path(); c.stroke() }
  c.fillRect(0, 0, size, 26)
  c.fillRect(0, size - 40, size, 22)
  c.fillRect(0, 96, size, 12)
  for (let x = 0; x <= size; x += 128) line(16, () => { c.moveTo(x, 0); c.lineTo(x, size) })
  for (let x = 64; x < size; x += 128) {
    line(9, () => { c.moveTo(x, 100); c.lineTo(x, size - 30) })
    line(9, () => c.arc(x, 62, 26, 0, 7))
    // Scrolls either side of the middle bar.
    for (const s of [-1, 1]) {
      line(10, () => { c.moveTo(x, 300); c.bezierCurveTo(x + s * 70, 280, x + s * 62, 150, x + s * 24, 168); c.bezierCurveTo(x + s * 4, 184, x + s * 26, 214, x + s * 34, 196) })
      line(10, () => { c.moveTo(x, 300); c.bezierCurveTo(x + s * 70, 320, x + s * 62, 450, x + s * 24, 432); c.bezierCurveTo(x + s * 4, 416, x + s * 26, 386, x + s * 34, 404) })
    }
    c.beginPath(); c.arc(x, 300, 17, 0, 7); c.fill()
  }
  const map = new CanvasTexture(canvas)
  map.wrapS = map.wrapT = RepeatWrapping
  map.anisotropy = 8
  const material = new MeshStandardMaterial({ alphaMap: map, alphaTest: 0.4, alphaToCoverage: true, side: DoubleSide, vertexColors: true, roughness: 0.5, metalness: 0.1 })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', 'vColor = vec4(color.rgb * color.rgb, 1.0);')
  }
  return material
}
