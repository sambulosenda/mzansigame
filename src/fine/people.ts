/** People up close, for computers: no two heads or builds the same, skin that lets light in, wet eyes, shining hair, and beards. */
import type { BufferGeometry } from 'three'
import { LAYER } from '../city/surfaces'

/** Colours, as the light they give back. */
const c = (hex: number) => `vec3(${[hex >> 16, (hex >> 8) & 255, hex & 255].map((v) => (v / 255) ** 2.2).map((v) => v.toFixed(4)).join(', ')})`

/** Stretches a body a little its own way. Hair and hats go through the same sum as the head under them, so they still fit. The first of each kind keeps the shape it was made with, and so does the player. */
export const DIFFER = /* glsl */ `
  float ownWay(int who, float k) { return fract(sin(float(who) * 12.9898 + k * 78.233) * 43758.5453) * 2.0 - 1.0; }
  void differ(inout vec3 p, int who, vec2 limb) {
    if (who == 0) return;
    float kind = abs(limb.x), head = smoothstep(1.53, 1.6, p.y);
    if (kind < 0.5 && head > 0.0) {
      float ahead = smoothstep(0.03, 0.13, p.x), mid = p.z * p.z;
      // Wide or narrow, long or short, and a jaw that needn't match.
      p.z *= 1.0 + head * (0.055 * ownWay(who, 1.0) + 0.075 * ownWay(who, 2.0) * (1.0 - smoothstep(1.59, 1.67, p.y)));
      p.y += head * (p.y - 1.69) * 0.05 * ownWay(who, 3.0);
      p.x += head * (p.x - 0.05) * 0.04 * ownWay(who, 4.0);
      // Nose, brow, chin and cheeks, each a soft push.
      float nose = exp(-mid * 4200.0 - pow((p.y - 1.664) * 62.0, 2.0)) * ahead;
      p.x += nose * 0.0075 * ownWay(who, 5.0);
      p.z += p.z * nose * 0.32 * ownWay(who, 6.0);
      p.x += exp(-mid * 900.0 - pow((p.y - 1.725) * 70.0, 2.0)) * ahead * 0.003 * ownWay(who, 7.0);
      p.x += exp(-mid * 1500.0 - pow((p.y - 1.598) * 60.0, 2.0)) * ahead * 0.006 * ownWay(who, 8.0);
      p.z += sign(p.z) * exp(-pow((abs(p.z) - 0.05) * 45.0, 2.0) - pow((p.y - 1.655) * 38.0, 2.0)) * ahead * 0.0055 * ownWay(who, 9.0);
    }
    // Slight or broad, with more or less in front.
    float broad = ownWay(who, 10.0), stout = max(-0.35, ownWay(who, 11.0)), chest = smoothstep(1.02, 1.36, p.y) * (1.0 - smoothstep(1.47, 1.56, p.y));
    float belly = smoothstep(0.86, 1.04, p.y) * (1.0 - smoothstep(1.12, 1.36, p.y));
    float body = p.z / 0.2 * chest * 0.013 * broad + p.z * 0.085 * stout * belly, arm = sign(limb.x) * (0.013 * broad + 0.012 * max(0.0, stout));
    p.z += kind > 1.5 && kind < 2.5 ? mix(body, arm, clamp(limb.y, 0.0, 1.0)) : body;
    p.x += (kind > 1.5 && kind < 2.5 ? 1.0 - clamp(limb.y, 0.0, 1.0) : 1.0) * belly * (p.x > 0.0 ? 0.034 * max(0.0, stout) : 0.016 * stout * step(p.x, -0.02)) * smoothstep(0.0, 0.05, abs(p.x));
  }`

export const PERSON_VERTEX = /* glsl */ `
  // The dyes of the shops, washed a few times.
  if (color.b > 0.99) { float grey = dot(vColor.rgb, vec3(0.3, 0.6, 0.1)); vColor.rgb = mix(vec3(grey), vColor.rgb, 0.55 + 0.3 * fract(float(who) * 0.37)) * mix(0.62, 0.9, fract(float(who) * 0.71 + 0.2)); }
  // Suits come in the colours of suits.
  if (made == ${LAYER.canvas} && color.b > 0.99) {
    int k = pickOf(who, 5);
    vColor.rgb = vec3[5](${[0x23293a, 0x2e2f33, 0x4a4238, 0x1b1c20, 0x3c4656].map(c).join(', ')})[k];
    if (k == 0 || k == 3) { vLayer = ${LAYER.pinstripe}.0; vAccent = vColor.rgb * 1.7 + 0.01; }
  }
  vMan = made == ${LAYER.skin} ? limb.y : 0.0; vWho = who;`

/** Where the tip of a man's nose is, kept with the corners of his head, tells the shader where a beard grows. Grey hair adds one. */
export function manly(g: BufferGeometry, grey: boolean) {
  const { position, layer, limb } = g.attributes, skin = (i: number) => layer.getX(i) === LAYER.skin && position.getY(i) > 1.45 && limb.getX(i) === 0
  let tip = 0, out = 0
  for (let i = 0; i < position.count; i++) if (skin(i) && position.getY(i) > 1.62 && position.getX(i) > out) { out = position.getX(i); tip = position.getY(i) }
  for (let i = 0; i < position.count; i++) if (skin(i)) limb.setY(i, tip + (grey ? 1 : 0))
}

export const PERSON_HEAD = /* glsl */ `
  flat varying int vWho; varying float vMan;
  // Read where the sun's light is added up: how much light gets under the skin, and how much hair shines.
  float flesh = 0.0, strand = 0.0;
  #define PEOPLE`

/** Runs after the sheet has been read, so `diffuseColor` already has the picture in it. */
export const PERSON_SURFACE = /* glsl */ `
  if (id == ${LAYER.skin}) {
    vec3 tone = vColor.rgb;
    float light = dot(diffuseColor.rgb, vec3(0.33)) / max(1e-3, dot(tone, vec3(0.33))), near = 1.0 - smoothstep(0.0006, 0.0025, fwidth(vBody.y) + fwidth(vBody.z));
    flesh = 1.0;
    // Blood shows through at the nose, cheeks and ears.
    if (vBody.y > 1.56) {
      float warm = exp(-pow((abs(vBody.z) - 0.038) * 34.0, 2.0) - pow((vBody.y - 1.662) * 40.0, 2.0)) + smoothstep(0.066, 0.08, abs(vBody.z)) * 0.8;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(1.1, 0.95, 0.92), min(1.0, warm) * smoothstep(0.02, 0.2, tone.r));
    }
    float oil = vBody.y > 1.56 ? exp(-vBody.z * vBody.z * 900.0) * smoothstep(1.64, 1.67, vBody.y) : 0.0;
    surfaceRough = mix(0.56, 0.42, oil) + (noise(vBody.zy * 700.0 + vBody.x * 500.0) - 0.5) * 0.16 * near;
    if (vMan > 1.0 && vBody.y > 1.56) {
      bool grey = vMan > 2.2;
      int kind = vWho == 0 ? 0 : (vWho * 5 + vWho / 3 + int(vMan * 1000.0)) % 11;
      float tip = grey ? vMan - 1.0 : vMan, y = vBody.y - tip, side = abs(vBody.z), x = vBody.x;
      float ragged = (noise(vBody.zy * 420.0) - 0.5) * 0.008;
      // The cheek line climbs from the corner of the mouth to the ear. Lips and the skin just under them stay clear.
      float line = mix(-0.012, 0.036, smoothstep(0.02, 0.066, side)) + ragged;
      float lips = 1.0 - smoothstep(0.75, 1.15, length(vec2(side / 0.027, (y + 0.028) / 0.0105)));
      float full = (1.0 - smoothstep(line - 0.007, line + 0.004, y)) * smoothstep(0.03, 0.055, x) * (1.0 - lips);
      float chin = (1.0 - smoothstep(0.024, 0.034, side + ragged)) * full * step(0.06, x);
      float much = kind < 4 ? 0.0 : kind < 7 ? full * 0.4 : kind < 9 ? full : chin;
      float hairs = mix(0.55, hash(floor(vec2(atan(vBody.z, x - 0.05) * 0.09, vBody.y * 0.55) * 1500.0)), near);
      much *= kind < 7 ? 0.55 + 0.9 * hairs : 0.78 + 0.4 * hairs;
      diffuseColor.rgb = mix(diffuseColor.rgb, (grey ? vec3(0.2, 0.19, 0.18) : vec3(0.013, 0.01, 0.008)) * (0.5 + hairs), clamp(much, 0.0, 0.94));
      surfaceRough = mix(surfaceRough, 0.85, min(1.0, much)); flesh *= 1.0 - 0.8 * min(1.0, much);
    }
  } else if (id == ${LAYER.eye}) {
    // The upper lid and its lashes shade the top of the eye. White is never quite white.
    diffuseColor.rgb *= mix(0.86, 0.3, smoothstep(0.05, 0.55, vRest.y)) * mix(1.0, 0.72, smoothstep(0.35, 0.9, abs(vRest.z)));
    surfaceRough = 0.06;
  } else if (id == ${LAYER.hair}) { strand = 1.0; surfaceRough = 0.62; }
  else if (id == ${LAYER.braid}) strand = 0.5;`

/** Pores, creases and brows stand out from the skin a little: the sheet's light and dark is read as height. */
export const PERSON_NORMAL = /* glsl */ `
  if (id == ${LAYER.skin} && vBody.y > 1.56) {
    float high = dot(diffuseColor.rgb, vec3(0.33)) / max(1e-3, dot(vColor.rgb, vec3(0.33)));
    vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px);
    float det = dot(px, r1);
    vec2 d = clamp(vec2(dFdx(high), dFdy(high)), -0.2, 0.2) * 0.0009;
    normal = normalize(abs(det) * normal - sign(det) * (d.x * r1 + d.y * r2));
  }`

/** Goes where the sun is added. Light that enters skin comes out again a little way off, redder, so its shadows have soft warm edges. Hair shines in a band across its strands. */
export const PERSON_SUN = /* glsl */ `
  #ifdef PEOPLE
    if (flesh > 0.0) {
      float turn = dot(geometryNormal, directLight.direction);
      vec3 round_ = saturate((turn + vec3(0.3, 0.14, 0.1)) / (1.0 + vec3(0.3, 0.14, 0.1)));
      reflectedLight.directDiffuse += flesh * directLight.color * max(vec3(0.0), round_ * round_ - saturate(turn) * vec3(1.0, 1.0, 1.0)) * BRDF_Lambert(material.diffuseColor * vec3(1.0, 0.75, 0.65));
      // Ears and nostrils glow with the sun behind them.
      reflectedLight.directDiffuse += flesh * directLight.color * pow(saturate(dot(geometryViewDir, -directLight.direction)), 3.0) * smoothstep(0.064, 0.08, abs(vBody.z)) * step(1.6, vBody.y) * vec3(0.1, 0.018, 0.008);
    }
    if (strand > 0.0) {
      vec3 up_ = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, along_ = normalize(up_ - geometryNormal * dot(up_, geometryNormal) + 1e-4), half_ = normalize(directLight.direction + geometryViewDir);
      float a = dot(along_, half_), b = a + 0.12;
      float band = pow(max(0.0, 1.0 - a * a), 60.0) * 0.05 + pow(max(0.0, 1.0 - b * b), 14.0) * 0.022;
      reflectedLight.directSpecular += strand * directLight.color * band * saturate(dot(geometryNormal, directLight.direction) * 0.8 + 0.2) * (0.35 + 6.0 * dot(material.diffuseColor, vec3(0.33)));
    }
  #endif`
