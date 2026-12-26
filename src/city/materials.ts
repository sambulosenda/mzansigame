import { CanvasTexture, DoubleSide, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three'
import type { MeshStandardMaterialParameters, Texture } from 'three'
import { CLOTH_FRAGMENT, CLOTH_VERTEX } from './cloth'
import { FOLLOW, poses } from './poses'
import { LAYER, LAYER_GAIN, LAYER_SCALE } from './surfaces'
import type { Surfaces } from './surfaces'
import { LIT, LIT_ROOMS, SKY, WIND } from './daylight'
import { KOMBI, KOMBI_LIGHT } from './kombi'
import { OWN_BELOW, OWN_STEP } from './livery'
import { finish } from './finish'

const N = LAYER_SCALE.length
const floats = (list: number[]) => `float[${list.length}](${list.map((v) => v.toFixed(5)).join(', ')})`

const HELPERS = /* glsl */ `
  precision highp sampler2DArray;
  uniform sampler2DArray surfaceColour;
  uniform sampler2DArray surfaceDetail;
  uniform samplerCube street;
  uniform float lamps, mains;
  uniform vec4 roomAt[${LIT_ROOMS}], roomSize[${LIT_ROOMS}];
  uniform vec4 lit[${LIT}];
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
      float trade = hash(cell * 1.3 + 41.0);
      bool wall = t != far.y;
      vec2 w = vec2(t == far.z ? hit.x * size.x : hit.z * size.z, hit.y * size.y);
      if (trade < 0.4) {
        // Shelves of goods.
        if (wall && w.y > 0.2 && w.y < 2.5) {
          vec2 g = vec2(w.x * 4.5, w.y * 2.6), id = floor(g), q = fract(g);
          float h = hash(id + cell * 7.0);
          vec3 goods = mix(vec3(0.7, 0.64, 0.54), 0.5 + 0.5 * cos(6.283 * (h + vec3(0.0, 0.33, 0.6))), 0.3) * (0.35 + 0.5 * hash(id * 1.7 + 3.0));
          c = q.y < 0.1 ? vec3(0.3, 0.22, 0.15) : q.y < 0.35 + h * 0.6 && q.x > 0.08 ? goods : c * 0.35;
        }
      } else if (trade < 0.62) {
        // Clothes on rails.
        if (wall && w.y > 0.5 && w.y < 1.75) {
          float id = floor(w.x * 9.0), h = hash(vec2(id, cell.x));
          c = w.y > 1.66 ? vec3(0.5) : w.y > 0.55 + h * 0.4 ? mix(vec3(0.55, 0.5, 0.46), 0.5 + 0.5 * cos(6.283 * (h * 1.7 + vec3(0.0, 0.2, 0.45))), 0.16) * (0.2 + 0.8 * hash(vec2(id, 9.0))) * (0.5 + 0.5 * fract(w.x * 9.0)) : c * 0.5;
        }
      } else if (trade < 0.84) {
        // Café: warm walls, dark panelling, framed pictures and a counter.
        c *= vec3(0.95, 0.72, 0.5);
        if (wall && w.y < 1.1) c = vec3(0.14, 0.08, 0.045) * (0.8 + 0.3 * step(0.06, fract(w.x * 2.2)));
        vec2 q = abs(fract(vec2(w.x * 0.8, (w.y - 1.35) / 1.1)) - 0.5);
        if (wall && w.y > 1.35 && w.y < 2.45 && q.x < 0.3 && q.y < 0.36) c = q.x > 0.26 || q.y > 0.31 ? vec3(0.05) : vec3(0.5, 0.42, 0.33) * (0.4 + 0.7 * hash(floor(w * 5.0) + cell));
      } else if (wall) {
        // Gallery or office: pale and nearly empty.
        c = vec3(0.68, 0.67, 0.64) * (w.y < 0.12 ? 0.4 : 1.0);
      }
      if (t == far.y && d.y > 0.0) {
        vec2 lamp = abs(fract(hit.xz * vec2(2.0, 3.0)) - 0.5);
        c += (1.0 - smoothstep(0.07, 0.12, max(lamp.x, lamp.y))) * vec3(5.0, 4.2, 3.1) * mains;
      }
      light *= 0.55 + 0.7 * r2;
      light *= 1.0 + 0.5 * lamps;
      // Without power only daylight reaches in.
      light *= mix(mix(0.6, 0.05, lamps), 1.0, mains);
      c *= mix(vec3(1.0), vec3(1.15, 0.95, 0.7), lamps);
    } else if (r2 > mix(mix(0.99, 0.92, lamps), mix(0.86, 0.5, lamps), mains)) {
      // A few homes have candles or a battery when the power is off.
      light = mix(0.45, 0.8, lamps); c *= vec3(1.25, 1.0, 0.7); }
    else light *= 1.0 - 0.85 * lamps;
    c *= light * (1.0 - 0.6 * hit.z);
    if (!shop) {
      // Curtains and half-drawn blinds hang just inside the glass.
      float open = 0.1 + 0.26 * r;
      float fold = 0.88 + 0.12 * sin(p.x * 110.0);
      if (r2 < 0.45 && min(p.x, 1.0 - p.x) < 0.3 + open * 0.4) c = vec3(0.5, 0.47, 0.41) * fold * 0.5;
      else if (r2 > 0.6 && p.y > 0.42 + r * 0.4) c = vec3(0.52, 0.5, 0.45) * 0.5 * (0.85 + 0.15 * step(0.5, fract(p.y * 40.0)));
      else return c;
      // Cloth in a lit room glows, and goes dark in an empty one.
      c *= mix(vec3(1.0), r2 > mix(0.92, 0.5, mains) ? vec3(1.1, 0.8, 0.5) : vec3(0.05), lamps);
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
    if (id == ${LAYER.stickers}) { surfaceRough = 0.3; mirror = 1.0; }
    if (id == ${LAYER.signsA} || id == ${LAYER.signsB} || id == ${LAYER.boardsA} || id == ${LAYER.boardsB}) glow = diffuseColor.rgb * 0.45 * lamps * mains;
  } else if (id == ${LAYER.gloss}) { surfaceRough = 0.3; mirror = 1.0; }
  else if (id == ${LAYER.metal}) { surfaceRough = 0.42; surfaceMetal = 0.7; }
  else if (id == ${LAYER.glow}) glow = diffuseColor.rgb * 1.6 * lamps * mains;
  else if (id >= ${LAYER.sashRow} && id <= ${LAYER.shopRow}) {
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
    glow = vec3(1.0, 0.7, 0.4) * pane * step(mix(0.95, 0.62, mains), r) * (0.25 + 0.5 * r) * lamps;
  }
`

/** For people: they move with their bones. The player also gets a soft light beside the camera, for photos. */
export type Walk = { fill?: { value: number } }

/** The one material for buildings, streets and furniture: each corner says which surface it is made of. `kombi` lights it as the inside of the taxi the player rides in. */
export function cityMaterial(surfaces: Surfaces, street: { value: Texture | null }, options: MeshStandardMaterialParameters = {}, walk?: Walk, kombi = false) {
  const material = new MeshStandardMaterial({ vertexColors: true, ...(walk && { side: DoubleSide }), ...options })
  // The high-quality look for computers adds its own code here. On phones there is none.
  const { parts } = finish
  if (kombi) material.defines = { ...material.defines, KOMBI: '' }
  material.onBeforeCompile = (shader) => {
    if (kombi) Object.assign(shader.uniforms, { kombi: KOMBI.in, kombiOpen: KOMBI.open })
    Object.assign(shader.uniforms, parts?.uniforms, { surfaceColour: { value: surfaces.colour }, surfaceDetail: { value: surfaces.detail }, street, lamps: SKY.lamps, mains: SKY.mains, windTime: WIND.time, wind: WIND.strength, lit: SKY.lit, roomAt: SKY.roomAt, roomSize: SKY.roomSize, ...(walk && { people: { value: surfaces.people }, poses: { value: poses } }), ...(walk?.fill && { fill: walk.fill }) })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float layer${walk ? '' : ', livery'};\nuniform float windTime, wind;\nvarying vec2 vMetres;\nflat varying float vLayer;\nvarying vec3 vPlace;` + (parts?.vertex.head ?? '') + (walk ? `\n#define WHO int(gait.y + 0.5)\n${FOLLOW}\n${CLOTH_VERTEX.head}${parts ? parts.person.vertexHead : ''}` : ''))
      // Colours are stored as square roots to keep dark tones smooth in 8 bits.
      .replace('#include <color_vertex>', `
        vColor = vec4(color.rgb * color.rgb, 1.0);
        #ifdef USE_INSTANCING_COLOR
          if (color.b > 0.99) vColor.rgb *= instanceColor.rgb;
        #endif
        vMetres = uv; vLayer = layer;
        ${walk ? '' : `// Each taxi has its own row of stickers. Whatever has no \`livery\` gets the first.
        if (int(layer + 0.5) == ${LAYER.stickers} && uv.y < ${OWN_BELOW.toFixed(4)}) vMetres.y -= livery * ${OWN_STEP.toFixed(4)};`}
        ${walk ? CLOTH_VERTEX.main + (parts?.person.vertex ?? '') : ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${walk ? `vec3 posed = position; ${parts?.person.shape ?? ''}follow(posed, objectNormal, limb);` : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${walk ? 'transformed = posed;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 placed = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          placed = instanceMatrix * placed;
        #endif
        vPlace = (modelMatrix * placed).xyz;
        ${parts?.vertex.main ?? ''}
        if (int(layer + 0.5) == ${LAYER.stripes}) {
          // Canvas lifts and snaps. Corners that touch move together, because only their place counts.
          float flap = sin(windTime * 9.0 + vPlace.x * 2.1 + vPlace.z * 1.7) + 0.6 * sin(windTime * 14.3 + vPlace.x * 3.7);
          mvPosition.xyz += (viewMatrix * vec4(0.35, 1.0, -0.35, 0.0)).xyz * (1.6 + flap) * 0.035 * wind * wind;
          gl_Position = projectionMatrix * mvPosition;
        }`)
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${HELPERS}\n${kombi ? KOMBI_LIGHT.head : ''}${parts?.fragment.head ?? ''}\n${walk ? `uniform sampler2D people;\n${walk.fill ? 'uniform float fill;' : ''}\n${CLOTH_FRAGMENT.head}${parts?.person.head ?? ''}` : ''}\nvoid main() {`)
      .replace('#include <color_fragment>', SURFACE + (walk ? CLOTH_FRAGMENT.main + (parts?.person.surface ?? '') : '') + (parts?.fragment.surface ?? ''))
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${parts?.fragment.ambient ?? ''}`)
      .replace('#include <opaque_fragment>', `${parts?.fragment.end ?? ''}\n#include <opaque_fragment>`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = surfaceRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = surfaceMetal;')
      .replace('#include <normal_fragment_maps>', `${walk ? '// Hair and hems are thin, so both sides are lit like the outside. Turning them round makes bright dots along edges.\nnormal *= faceDirection;' : ''}
        if (id < ${N}) normal = normalize(frameOf(normal, frameUv) * surfaceNormal);
        ${walk ? CLOTH_FRAGMENT.normal + (parts?.person.normal ?? '') + CLOTH_FRAGMENT.glow : ''}
        if (id == ${LAYER.glass} || id == ${LAYER.shopGlass}) {
          // Windows stand upright, so their frame follows from the wall's direction.
          vec3 above = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
          mat3 f = mat3(normalize(cross(above, normal)), above, normal);
          vec3 look = -normalize(vViewPosition);
          ${parts ? `vec3 toward = vec3(dot(look, f[0]), dot(look, f[1]), -dot(look, normal)); bool shop = id == ${LAYER.shopGlass};
#if FINE
${parts.fragment.room}
#else
glow = room(vMetres, toward, shop);
#endif` : `glow = room(vMetres, vec3(dot(look, f[0]), dot(look, f[1]), -dot(look, normal)), id == ${LAYER.shopGlass});`}
          diffuseColor.rgb = vec3(0.012, 0.016, 0.016);
          roughnessFactor = 0.07;
          mirror = 1.0;
          // Old panes are never quite flat.
          vec2 wave = vec2(noise(vMetres * vec2(5.0, 7.0)), noise(vMetres * vec2(6.0, 4.0) + 9.0)) - 0.5;${parts ? '\n#if FINE\nwave *= shop ? 0.12 : 0.6;\n#endif' : ''}
          normal = normalize(normal + (f[0] * wave.x + f[1] * wave.y) * 0.035);
        }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        if (lamps > 0.01) {
          vec3 facingOut = inverseTransformDirection(normal, viewMatrix), sum = vec3(0.0);
          for (int i = 0; i < ${LIT}; i++) {
            vec3 to = lit[i].xyz - vPlace;
            float d2 = dot(to, to);
            if (d2 > 900.0) continue;
            float drop = lit[i].w * (1.0 - smoothstep(300.0, 900.0, d2)) / (d2 + 1.5);
            // Lamps point down, and soft light wraps a little round shapes.
            sum += vec3(1.0, 0.62, 0.3) * drop * saturate(dot(facingOut, to) / sqrt(d2) * 0.8 + 0.2) * (0.25 + 0.75 * saturate(to.y / sqrt(d2)));
          }
          reflectedLight.indirectDiffuse += diffuseColor.rgb * sum * 26.0 * lamps;
        }
        ${walk?.fill ? 'if (fill > 0.0) reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.95, 0.88) * fill * (0.4 + 0.6 * saturate(dot(normal, normalize(vViewPosition + vec3(-0.5, 0.6, 0.0) * length(vViewPosition)))));' : ''}
        // Indoors, warm lamps burn day and night: pools of light under a row of shades, softer on walls and ceiling.
        for (int i = 0; i < ${LIT_ROOMS}; i++) {
          vec4 at = roomAt[i], size = roomSize[i];
          if (size.w <= 0.0 || abs(vPlace.y - size.z - 2.1) > 2.3) continue;
          vec2 fromCorner = vPlace.xz - at.xy, within = vec2(dot(fromCorner, at.zw), dot(fromCorner, vec2(at.w, -at.z)));
          if (any(lessThan(within, vec2(-0.02, 0.25))) || any(greaterThan(within, size.xy + 0.02))) continue;
          vec3 up = inverseTransformDirection(normal, viewMatrix);
          vec2 cell = cos((within - vec2(2.0, 1.75)) * vec2(2.0944, 2.2));
          float pool = 0.75 + 0.25 * cell.x * cell.y;
          reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.76, 0.5) * size.w * (0.62 + 0.5 * max(up.y, 0.0) * pool + 0.12 * up.y);
          if (id == ${LAYER.glow}) glow = diffuseColor.rgb * 2.2;
          break;
        }
        if (mirror > 0.0) {
          vec3 eye = normalize(vViewPosition);
          float facing = saturate(dot(eye, normal));
          float bounce_ = mix(0.07, 1.0, pow(1.0 - facing, 5.0));
          vec3 way = inverseTransformDirection(reflect(-eye, normal), viewMatrix);
          ${parts ? `${parts.fragment.mirror}\n#if !FINE` : ''}
          vec3 seen = textureLod(street, way, surfaceRough * 5.0).rgb;
          ${parts ? '#endif' : ''}
          reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, min(seen, 6.0) * bounce_, mirror);
          glow *= 1.0 - bounce_;
        }
        totalEmissiveRadiance += glow;${kombi ? KOMBI_LIGHT.end : ''}`)
  }
  material.customProgramCacheKey = () => (walk ? (walk.fill ? 'walker' : 'walkers') : 'city') + (kombi ? ' in kombi' : '')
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
    finish.parts?.plain(shader)
  }
  return material
}

/** Leaf sprays (left half) and a palm frond (right half), cut out of flat cards. */
export function leafMaterial() {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size * 2
  canvas.height = size
  const c = canvas.getContext('2d')!
  let s = 7
  const r = () => ((s = (s * 16807) % 2147483647) & 0xffff) / 0xffff
  const leaf = (x: number, y: number, a: number, long: number, wide: number, tone: number) => {
    c.save()
    c.translate(x, y)
    c.rotate(a)
    c.fillStyle = `rgb(${tone * 0.9},${tone},${tone * 0.72})`
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(long / 2, -wide, long, 0); c.quadraticCurveTo(long / 2, wide, 0, 0); c.fill()
    c.restore()
  }
  c.strokeStyle = '#6d6250'
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.28 + r(), far = 130 + r() * 90
    c.lineWidth = 5
    c.beginPath(); c.moveTo(256, 256); c.lineTo(256 + Math.cos(a) * far, 256 + Math.sin(a) * far); c.stroke()
    for (let k = 0; k < 17; k++) {
      const d = 40 + (k / 17) * far, side = k % 2 ? 1 : -1
      leaf(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, a + side * (0.5 + r() * 0.7), 42 + r() * 26, 13 + r() * 7, 120 + r() * 130)
    }
  }
  for (let k = 0; k < 60; k++) {
    const x = size + 14 + k * 8, half = Math.sin(Math.min(1, (k + 6) / 40) * 1.57) * (1 - k / 75) * 235
    for (const side of [-1, 1]) leaf(x, 256, side * (0.95 - k * 0.006), half * 1.15, 6, 130 + r() * 110)
  }
  c.strokeStyle = '#8d8a55'
  c.lineWidth = 8
  c.beginPath(); c.moveTo(size, 256); c.lineTo(size * 2 - 20, 256); c.stroke()
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  const material = new MeshStandardMaterial({ map, alphaTest: 0.35, alphaToCoverage: true, side: DoubleSide, vertexColors: true, roughness: 0.75 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.softLight = SKY.soft
    Object.assign(shader.uniforms, { windTime: WIND.time, wind: WIND.strength })
    shader.vertexShader = 'uniform float windTime, wind;\n' + shader.vertexShader.replace('#include <color_vertex>', 'vColor = vec4(color.rgb * color.rgb, 1.0);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        // Palm fronds use the right half of the picture, from stalk to tip, and hold on at the stalk.
        float loose = uv.x > 0.5 ? (uv.x - 0.5) * 2.0 : 0.28, slow = windTime * 1.7 + position.x * 0.31 + position.z * 0.23, fast = windTime * 6.1 + position.x * 2.3 + position.y * 1.9 + position.z * 1.7;
        float bend = wind * (0.55 + 0.3 * sin(slow)) + (0.05 + 0.3 * wind) * 0.35 * sin(fast);
        transformed += vec3(0.69, -0.18 * wind, -0.724) * bend * loose;`)
    // Both sides of a card share the crown's own rounded shading, plus light glowing through.
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.16, 0.2, 0.05) * softLight;')
    shader.fragmentShader = 'uniform float softLight;\n' + shader.fragmentShader
    finish.parts?.plain(shader)
  }
  return material
}
