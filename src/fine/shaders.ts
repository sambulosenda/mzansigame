/** What the high-quality look adds to the street's one material. All of it is behind `FINE`, which is on while the extra lights are. */
import { ShaderChunk } from 'three'
import { LIT_ROOMS } from '../city/daylight'
import { LAYER } from '../city/surfaces'
import type { FineParts } from '../city/finish'
import { COLS, ROWS } from './bounce'
import { CABIN, CABIN_VERTEX } from './cabin'
import { DIFFER, PERSON_HEAD, PERSON_NORMAL, PERSON_SUN, PERSON_SURFACE, PERSON_VERTEX, manly } from './people'
import { ROOMS } from './rooms'
import { FINE } from './state'
import { NX, NY, NZ } from './voxels'

/** Three puts the number of shadowed lights in here: the sun, its close-up shadow, and the shadow of things that move. */
export const ON = '(NUM_DIR_LIGHT_SHADOWS > 2)'

/** Reads the bounced light at a place, for a surface facing `n`. `w` is how far inside the grid it is. */
export const BOUNCE = /* glsl */ `
  uniform sampler2D bounceR, bounceG, bounceB; uniform mat4 bounceAt; uniform float bounceOn;
  void bounced(sampler2D sheet, vec2 a, vec2 b, float f, out vec4 k) { k = mix(textureLod(sheet, a, 0.0), textureLod(sheet, b, 0.0), f); }
  vec4 bounce(vec3 place, vec3 n) {
    if (bounceOn < 0.5) return vec4(0.0);
    const vec3 N = vec3(${NX}.0, ${NY}.0, ${NZ}.0);
    vec3 q = (bounceAt * vec4(place + n * 0.95, 1.0)).xyz, m = normalize(mat3(bounceAt) * n);
    vec3 edge = min(q, N - q);
    float w = smoothstep(1.0, 9.0, min(edge.x, edge.z)) * smoothstep(-3.0, 0.0, q.y) * smoothstep(0.5, 5.0, edge.y + (q.y < N.y * 0.5 ? 9.0 : 0.0));
    if (w <= 0.0) return vec4(0.0);
    float y = clamp(q.y - 0.5, 0.0, N.y - 1.001), low = floor(y);
    vec2 xz = clamp(q.xz, vec2(0.5), N.xz - 0.5), size = N.xz * vec2(${COLS}.0, ${ROWS}.0);
    vec2 a = (vec2(mod(low, ${COLS}.0), floor(low / ${COLS}.0)) * N.xz + xz) / size, b = (vec2(mod(low + 1.0, ${COLS}.0), floor((low + 1.0) / ${COLS}.0)) * N.xz + xz) / size;
    vec4 r, g, bl;
    bounced(bounceR, a, b, y - low, r); bounced(bounceG, a, b, y - low, g); bounced(bounceB, a, b, y - low, bl);
    vec3 even = vec3(r.x, g.x, bl.x), lean = vec3(dot(r.yzw, m), dot(g.yzw, m), dot(bl.yzw, m)) * 0.667;
    return vec4(max(even + lean, even * 0.12), w);
  }`

/** Finds a reflection among what was on the screen a moment ago. Returns how sure it is in `w`. */
export const SCREEN = /* glsl */ `
  uniform sampler2D before, beforeDepth; uniform mat4 beforeView; uniform float beforeOn;
  float farAway(vec2 p) { float d = textureLod(beforeDepth, p, 0.0).r; return 0.25 * 20000.0 / (20000.0 - d * (20000.0 - 0.25)); }
  vec4 onScreen(vec3 from, vec3 way) {
    if (beforeOn < 0.5) return vec4(0.0);
    float t = 0.12, last = 0.0;
    for (int i = 0; i < 26; i++) {
      float at = t;
      vec4 c = beforeView * vec4(from + way * at, 1.0);
      if (c.w < 0.3) return vec4(0.0);
      vec2 p = c.xy / c.w * 0.5 + 0.5;
      if (any(lessThan(p, vec2(0.0))) || any(greaterThan(p, vec2(1.0)))) return vec4(0.0);
      float behind = c.w - farAway(p);
      if (behind > 0.02 && behind < (at - last) * 1.6 + 0.25) {
        float a = last, b = at;
        for (int k = 0; k < 5; k++) {
          float mid = (a + b) * 0.5; c = beforeView * vec4(from + way * mid, 1.0); p = c.xy / c.w * 0.5 + 0.5;
          if (c.w > farAway(p) + 0.01) b = mid; else a = mid;
        }
        vec2 rim = min(p, 1.0 - p);
        return vec4(min(textureLod(before, p, 0.0).rgb, 8.0), smoothstep(0.0, 0.08, rim.x) * smoothstep(0.0, 0.12, rim.y) * (1.0 - smoothstep(30.0, 60.0, at)));
      }
      last = at;
      t = t * 1.26 + 0.06;
    }
    return vec4(0.0);
  }`

const HEAD = /* glsl */ `
  #define FINE ${ON}
  #if FINE
    varying float vOver;
    uniform float wet;
    uniform vec4 boxSize; uniform vec3 boxAt, boxWay;
    float puddle = 0.0, shut = 1.0;
    ${BOUNCE}
    ${SCREEN}
    ${ROOMS}
    ${CABIN}
    /** Bends a reflection to where the houses opposite really stand, instead of treating them as endlessly far away. */
    vec3 boxed(vec3 way, vec3 place) {
      vec3 side = vec3(-boxWay.z, 0.0, boxWay.x), from = place - boxAt;
      vec2 p = vec2(dot(from, boxWay), dot(from, side)), d = vec2(dot(way, boxWay), dot(way, side));
      vec2 most = vec2(d.x > 0.0 ? boxSize.x : boxSize.y, d.y > 0.0 ? boxSize.w : boxSize.z);
      vec2 t = (most - abs(p) * sign(p * d)) / max(abs(d), 1e-4);
      float far = clamp(min(t.x, t.y), 0.5, 200.0);
      if (way.y < 0.0) far = min(far, max(0.2, (from.y + 2.45) / -way.y));
      return from + way * far;
    }
  #endif`

const walls = [LAYER.stucco, LAYER.plaster, LAYER.concrete, LAYER.brick, LAYER.sandstone].map((l) => `id == ${l}`).join(' || ')

/** Wear and dirt. Runs once a surface's colour, roughness and bumps are known. */
const SURFACE = /* glsl */ `
  #if FINE
  if (id < 17) {
    float near = 1.0 - smoothstep(4.0, 16.0, length(vViewPosition));
    if (near > 0.0) {
      // The same scan again, much smaller, so surfaces don't go soft when you stand close.
      vec3 fineUv = vec3(vMetres * SCALE[id] * 5.3, id);
      surfaceNormal.xy += (texture(surfaceDetail, fineUv).xy * 2.0 - 1.0) * 0.45 * near;
      diffuseColor.rgb *= mix(1.0, 0.62 + 0.76 * dot(texture(surfaceColour, fineUv).rgb, vec3(0.33)) / max(0.2, dot(textureLod(surfaceColour, fineUv, 9.0).rgb, vec3(0.33))) * 0.5, near * 0.55);
      surfaceNormal = normalize(surfaceNormal);
    }
  }
  // Rooms you can walk into are kept clean and painted.
  bool indoors = false;
  if (${walls}) for (int i = 0; i < ${LIT_ROOMS}; i++) {
    vec2 c = vPlace.xz - roomAt[i].xy, w = vec2(dot(c, roomAt[i].zw), dot(c, vec2(roomAt[i].w, -roomAt[i].z)));
    if (roomSize[i].w > 0.0 && abs(vPlace.y - roomSize[i].z - 2.1) < 2.3 && all(greaterThan(w, vec2(-0.05, 0.05))) && all(lessThan(w, roomSize[i].xy + 0.05))) indoors = true;
  }
  if (!indoors && (${walls})) {
    // Splashes and grime along the foot of a wall, and paint that has let go in patches.
    float ragged = noise(vMetres * vec2(1.7, 2.3) + vPlace.xz * 0.3), low = 1.0 - smoothstep(0.0, 0.35 + 0.75 * ragged, vOver);
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.5, 0.45, 0.39), low * 0.75);
    if (id == ${LAYER.stucco} || id == ${LAYER.plaster}) {
      float patch_ = noise(vMetres * 0.9 + 31.0) * 0.62 + noise(vMetres * 4.1 + 7.0) * 0.26 + noise(vMetres * 15.0) * 0.12;
      float worn = smoothstep(0.79, 0.8, patch_ + 0.13 * low), lip = smoothstep(0.775, 0.79, patch_ + 0.13 * low) - worn;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.38, 0.33) * (0.75 + 0.5 * noise(vMetres * 22.0)), worn * 0.8);
      diffuseColor.rgb *= 1.0 - 0.3 * lip;
    }
  }
  if (id == ${LAYER.asphalt} && vOver < 0.5) {
    vec2 p = vPlace.xz;
    // Squares cut out for pipes and filled again, oil under parked cars, and chewing gum.
    vec2 turned = vec2(p.x * 0.69 - p.y * 0.724, p.x * 0.724 + p.y * 0.69), block_ = floor(turned / vec2(7.0, 5.0)), in_ = turned - block_ * vec2(7.0, 5.0);
    float pick_ = hash(block_ + 3.0);
    if (pick_ > 0.8) {
      vec2 corner_ = vec2(0.6, 0.6) + vec2(hash(block_), hash(block_ + 9.0)) * 1.5, size_ = vec2(1.2, 0.8) + vec2(hash(block_ + 5.0), hash(block_ + 7.0)) * vec2(3.0, 1.6);
      vec2 e = min(in_ - corner_, corner_ + size_ - in_);
      float d = min(e.x, e.y) + (noise(p * 6.0) - 0.5) * 0.05, w = fwidth(d) + 0.004;
      diffuseColor.rgb *= mix(1.0, pick_ > 0.9 ? 0.66 : 0.84, smoothstep(-w, w, d));
      diffuseColor.rgb *= 1.0 - 0.16 * (1.0 - smoothstep(0.018, 0.03 + w, abs(d)));
    }
    float oil = smoothstep(0.66, 0.86, noise(p * 0.55 + 50.0) * 0.7 + noise(p * 2.6) * 0.3);
    diffuseColor.rgb *= 1.0 - 0.27 * oil;
    surfaceRough = mix(surfaceRough, 0.5, oil * 0.6);
  }
  if ((id == ${LAYER.slabs} || id == ${LAYER.brickPaving} || id == ${LAYER.granite}) && vOver < 0.5) {
    vec2 p = vPlace.xz, spot = floor(p * 3.1), off = fract(p * 3.1) - 0.5 - (vec2(hash(spot), hash(spot + 4.0)) - 0.5) * 0.7;
    float gum = step(0.88, hash(spot + 8.0)) * (1.0 - smoothstep(0.035, 0.06, length(off)));
    diffuseColor.rgb *= 1.0 - 0.42 * gum;
    float stain = smoothstep(0.5, 0.85, noise(p * 0.8 + 5.0) * 0.45 + noise(p * 3.3 + 2.0) * 0.3 + noise(p * 13.0) * 0.25);
    diffuseColor.rgb *= 1.0 - 0.24 * stain;
  }
  if (id == ${LAYER.gloss}) {
    surfaceRough = 0.07;
    // Polished paint is deepest seen square on. Low down it carries the dust of the road.
    diffuseColor.rgb *= mix(0.72, 1.06, abs(dot(normalize(vNormal), normalize(vViewPosition))));
    float dust = (1.0 - smoothstep(0.1, 0.62, vOver)) * (0.35 + 0.65 * noise(vPlace.xz * 7.0 + vPlace.y * 9.0)) * 0.42;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.17, 0.14), dust);
    surfaceRough += dust * 0.6;
  }
  if (id == ${LAYER.carGlass}) { glow = cabin(vMetres.x, vMetres.y > 0.5); diffuseColor.rgb = vec3(0.004); surfaceRough = 0.04; mirror = 1.0; }
  if (wet > 0.01 && vOver < 1.2) {
    // Rain darkens what soaks it up, and stands in the low places of the road.
    vec2 p = vPlace.xz;
    float ground = 1.0 - smoothstep(0.3, 1.2, vOver), low = noise(p * 0.31 + 3.0) * 0.6 + noise(p * 0.93) * 0.28 + noise(p * 3.7) * 0.12;
    if (id < 17) diffuseColor.rgb *= mix(vec3(1.0), diffuseColor.rgb * 0.35 + 0.42, wet * ground);
    // Lawns drink it, so they only get darker.
    if (id < 17 && id != ${LAYER.grass} && vOver < 0.34) {
      float tilt = inverseTransformDirection(normalize(vNormal), viewMatrix).y;
      puddle = tilt > 0.9 ? wet * smoothstep(0.52, 0.6, low + 0.12 * (wet - 1.0)) : 0.0;
      surfaceRough = mix(mix(surfaceRough, 0.3, wet * 0.85), 0.03, puddle);
      surfaceNormal = normalize(mix(surfaceNormal, vec3(0.0, 0.0, 1.0), max(puddle, wet * 0.55)));
      if (tilt > 0.9) mirror = max(mirror, wet * mix(0.5, 1.0, puddle));
    }
  }
  #endif`

/** Swaps the even light from the sky for what really gets down into the street. */
const AMBIENT = /* glsl */ `
  #if FINE
    vec3 facing_ = inverseTransformDirection(normal, viewMatrix);
    vec4 here = bounce(vPlace, facing_);
    vec3 open_ = irradiance;
    irradiance = mix(irradiance, here.rgb * PI, here.w);
    // Reflections of the sky dim where the sky can't be seen.
    shut = mix(1.0, clamp(dot(irradiance, vec3(0.33)) / max(1e-4, dot(open_, vec3(0.33))), 0.04, 1.0), here.w);
    radiance *= shut;
  #endif`

const MIRROR = /* glsl */ `
  #if FINE
    // What stands right against the glass is too near for the picture of the street to be right, so only its colour is used.
    vec3 met = boxed(way, vPlace); float gap_ = length(met - (vPlace - boxAt));
    vec3 seen = textureLod(street, met, max(max(surfaceRough * 6.0, 5.0 * (1.0 - smoothstep(1.5, 9.0, gap_))), 4.6 * smoothstep(0.02, 0.14, -way.y))).rgb;
    // Under a balcony there is a ceiling where the picture has sky.
    seen *= mix(1.0, min(1.0, shut * 1.6), smoothstep(-0.05, 0.45, way.y));
    // Only flat water and glass are smooth enough to show the street itself. Paint and polished wood show a blur of it.
    if (surfaceRough < 0.4 && (wet > 0.01 && id < 17 || (id == ${LAYER.glass} || id == ${LAYER.shopGlass}) && facing < 0.75)) {
      // Seen square on, a window shows its room far more than the street, so there it isn't worth looking.
      vec4 screen = onScreen(vPlace + inverseTransformDirection(normal, viewMatrix) * 0.03, way);
      seen = mix(seen, screen.rgb, screen.w * (1.0 - smoothstep(0.2, 0.4, surfaceRough)) * (id < 17 ? 1.0 : 1.0 - smoothstep(0.6, 0.75, facing)));
    }
    if (id == ${LAYER.glass} || id == ${LAYER.shopGlass}) { bounce_ = mix(0.13, 1.0, pow(1.0 - facing, 5.0)); glow *= id == ${LAYER.shopGlass} ? mix(0.5, 1.0, lamps) : 1.0; }
    if (id < 17) bounce_ = mix(0.02, 1.0, pow(1.0 - facing, 5.0)) * (1.0 - surfaceRough);
  #endif`

export const VERTEX = {
  head: /* glsl */ `
    #if ${ON}
      varying float vOver; ${CABIN_VERTEX.head} uniform sampler2D groundMap; uniform vec4 groundAt;
      float groundHeight(vec2 p) {
        ivec2 size = textureSize(groundMap, 0);
        vec2 u = clamp((p - groundAt.xy) / groundAt.z, vec2(0.0), vec2(size) - 1.001), f = fract(u); ivec2 c = ivec2(u);
        float a = texelFetch(groundMap, c, 0).r, b = texelFetch(groundMap, c + ivec2(1, 0), 0).r, d = texelFetch(groundMap, c + ivec2(0, 1), 0).r, e = texelFetch(groundMap, c + ivec2(1), 0).r;
        return f.x + f.y <= 1.0 ? a + (b - a) * f.x + (d - a) * f.y : e + (d - e) * (1.0 - f.x) + (b - e) * (1.0 - f.y);
      }
    #endif`,
  main: /* glsl */ `
    #if ${ON}
      vOver = vPlace.y - groundHeight(vPlace.xz);
      ${CABIN_VERTEX.main}
    #endif`,
}
export const FRAGMENT: FineParts['fragment'] = {
  // Sun on polished paint can be brighter than a picture can hold, which would leave black holes in reflections.
  end: `#if FINE\noutgoingLight = min(outgoingLight, vec3(30.0));\n#endif`,
  room: 'glow = roomsOn > 0.5 ? inside(vMetres, toward, shop) : room(vMetres, toward, shop);',
  head: HEAD, surface: SURFACE, ambient: AMBIENT, mirror: MIRROR }

const when = (code: string) => `\n#if ${ON}\n${code}\n#endif\n`
export const PERSON: FineParts['person'] = {
  shape: when('differ(posed, WHO, limb);'), vertexHead: when(`flat varying int vWho; varying float vMan;\n${DIFFER}`), vertex: when(PERSON_VERTEX),
  head: when(PERSON_HEAD), surface: when(PERSON_SURFACE), normal: when(PERSON_NORMAL), manly }

/** Bounced light for railings and leaves, which have materials of their own. */
export const plain: FineParts['plain'] = (shader) => {
  Object.assign(shader.uniforms, { bounceR: FINE.bounceR, bounceG: FINE.bounceG, bounceB: FINE.bounceB, bounceAt: FINE.bounceAt, bounceOn: FINE.bounceOn })
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <project_vertex>', '#include <project_vertex>\nvSpot = (modelMatrix * vec4(transformed, 1.0)).xyz;')
  shader.fragmentShader = shader.fragmentShader.replace('void main() {', `varying vec3 vSpot;\n#if ${ON}\n${BOUNCE}\n#endif\nvoid main() {`)
    .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      #if ${ON}
        vec4 here = bounce(vSpot, inverseTransformDirection(normal, viewMatrix));
        vec3 open_ = irradiance;
        irradiance = mix(irradiance, here.rgb * PI, here.w);
        radiance *= mix(1.0, clamp(dot(irradiance, vec3(0.33)) / max(1e-4, dot(open_, vec3(0.33))), 0.04, 1.0), here.w);
      #endif`)
}

/** Joins the sun's three shadows: a wide one, a sharp one near the player, and one for whatever moves. */
export function joinShadows() {
  const call = (i: number) => `getShadow( directionalShadowMap[ ${i} ], directionalLightShadows[ ${i} ].shadowMapSize, 1.0, directionalLightShadows[ ${i} ].shadowBias, directionalLightShadows[ ${i} ].shadowRadius, vDirectionalShadowCoord[ ${i} ] )`
  const from = ShaderChunk.lights_fragment_begin, start = from.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), end = from.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )')
  if (start < 0 || end < 0 || from.includes('fineSun')) return
  ShaderChunk.lights_fragment_begin = `${from.slice(0, start)}
#if defined( RE_Direct ) && defined( USE_SHADOWMAP ) && ${ON}
  {
    getDirectionalLightInfo( directionalLights[ 0 ], directLight );
    float fineSun = 1.0;
    if ( receiveShadow ) {
      vec2 rim = abs( vDirectionalShadowCoord[ 1 ].xy - 0.5 );
      float close = 1.0 - smoothstep( 0.42, 0.49, max( rim.x, rim.y ) );
      if ( close < 1.0 ) fineSun = ${call(0)};
      if ( close > 0.0 ) {
        // The sharp shadow can miss the crack where a wall meets the ground. The wide one doesn't.
        float wide = ${call(0)};
        fineSun = mix( fineSun, wide > 0.0 ? ${call(1)} * smoothstep( 0.15, 0.6, wide ) : 0.0, close );
      }
      // Inside the player's taxi, its own body would shade everything. The windows are worked out there instead.
      #ifndef KOMBI
      if ( fineSun > 0.0 ) fineSun = min( fineSun, ${call(2)} );
      #endif
    }
    directLight.color *= fineSun;
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    ${PERSON_SUN}
  }
#else
${from.slice(start, end)}
#endif
${from.slice(end)}`
}
