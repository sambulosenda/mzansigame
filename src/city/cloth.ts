/** How skin, hair and cloth look up close. Weaves and prints are worked out on the graphics card, so they stay sharp at any distance and cost no download. */
import { LAYER } from './surfaces'

const L = LAYER
/** Colours, as the light they give back. */
const c = (hex: number) => `vec3(${[hex >> 16, (hex >> 8) & 255, hex & 255].map((v) => (v / 255) ** 2.2).map((v) => v.toFixed(4)).join(', ')})`
const list = (type: string, values: (string | number)[]) => `${type}[${values.length}](${values.join(', ')})`
const pick = (values: (string | number)[], type = 'int') => `${list(type, values)}[pickOf(who, ${values.length})]`

/** For every corner: which cloth a walker wears, and its second colour. `WHO` tells copies of the same body apart. */
export const CLOTH_VERTEX = {
  head: `
    varying vec3 vBody, vRest;
    flat varying vec2 vLimb;
    flat varying vec3 vAccent;
    int pickOf(int who, int n) { return (who * 5 + who / 3 + 2) % n; }`,
  main: `
    vBody = position; vRest = normal; vLimb = limb; vAccent = vec3(0.0);
    int who = WHO, made = int(layer + 0.5);
    if (made == ${L.skin} && color.b < 0.999) {
      // Nobody's skin is quite the same as the next person's.
      float tone = fract(float(who) * 0.618);
      vColor.rgb *= mix(vec3(0.8, 0.78, 0.76), vec3(1.16, 1.18, 1.2), tone);
    }
    if (made >= ${L.anyTee}) {
      vAccent = ${pick([0x1c2230, 0xf1ece0, 0x8f2f25, 0xe2b04a, 0x24483d, 0xd8cdb8].map(c), 'vec3')};
      if (made == ${L.anyTee}) vLayer = float(${pick([L.cotton, L.breton, L.graphic, L.cotton, L.hoops, L.graphic, L.cotton])});
      else if (made == ${L.anyShirt}) vLayer = float(${pick([L.check, L.wax, L.cotton, L.pinstripe, L.check, L.floral, L.denim])});
      else if (made == ${L.anyKnit}) vLayer = float(${pick([L.knit, L.fleece, L.breton, L.knit, L.corduroy])});
      else if (made == ${L.anyVest}) { vLayer = float(${pick([L.breton, L.cotton, L.breton, L.check])}); }
      else if (made == ${L.anyJacket}) {
        // Coats come in quieter colours than shirts.
        int k = pickOf(who, 5);
        vLayer = float(${list('int', [L.denim, L.canvas, L.corduroy, L.canvas, L.denim])}[k]);
        vColor.rgb = ${list('vec3', [0x4c6484, 0x5a5a3c, 0x7a4c2c, 0x23262e, 0x2c3c58].map(c))}[k];
      } else if (made == ${L.anySkirt}) {
        int k = pickOf(who, 4);
        vLayer = float(${list('int', [L.shweshwe, L.wax, L.shweshwe, L.denim])}[k]);
        vColor.rgb = ${list('vec3', [0x1f3a80, 0xb5472e, 0x6e2a22, 0x33486a].map(c))}[k];
        vAccent = ${c(0xf1ece0)};
      } else if (made == ${L.anyDoek}) {
        int k = pickOf(who, 4);
        vLayer = float(${list('int', [L.wax, L.floral, L.cotton, L.shweshwe])}[k]);
        vColor.rgb = ${list('vec3', [0xc2521f, 0x7a2140, 0xd8a02c, 0x1f3a80].map(c))}[k];
      } else {
        int k = (who * 3 + 1) % 6;
        vLayer = float(${list('int', [L.denim, L.canvas, L.canvas, L.denim, L.corduroy, L.denim])}[k]);
        vColor.rgb = ${list('vec3', [0x2b3d5e, 0x1d1e22, 0xa58a61, 0x5b7596, 0x4c3c30, 0x1c222e].map(c))}[k];
      }
    } else if (made == ${L.hoops}) vAccent = ${c(0xe0ab2e)};
    else if (made == ${L.shweshwe} || made == ${L.graphic} || made == ${L.breton}) vAccent = ${c(0xf1ece0)};
    else if (made == ${L.wax}) vAccent = ${c(0x1f3f73)};`,
}

export const CLOTH_FRAGMENT = {
  head: `
    varying vec3 vBody, vRest;
    flat varying vec2 vLimb;
    flat varying vec3 vAccent;
    vec3 bump = vec3(0.0);
    float fuzz = 0.0;
    /** A line w wide every whole number, softened to the size of a pixel and fading out once it is too fine to see. */
    float lines(float x, float w) {
      float px = fwidth(x) + 1e-5, d = abs(fract(x) - 0.5);
      return mix(1.0 - smoothstep(w * 0.5 - px * 0.7, w * 0.5 + px * 0.7, d), w, smoothstep(0.35, 0.9, px));
    }
    float inside(float d, float px) { return 1.0 - smoothstep(-px, px, d); }
    /** Metres round the body part and up it, unrolled like a sleeve cut open. */
    vec2 unrolled() {
      float part = abs(vLimb.x), side = sign(vBody.z);
      // Tops are cut from flat panels: front and back, the sides, and over the shoulders.
      if (vBody.y < 1.52 && (part < 0.5 || (part > 1.5 && part < 2.5))) {
        vec3 n = abs(vRest);
        return n.y > 0.8 ? vec2(vBody.z, 1.42 + vBody.x) : n.z > 0.72 ? vec2(vBody.x, vBody.y) : vBody.zy;
      }
      vec2 mid = part > 1.5 && part < 2.5 ? vec2(-0.01, side * 0.205) : part > 0.5 && part < 1.5 ? vec2(0.0, side * 0.09) : vec2(vBody.y > 1.52 ? 0.02 : 0.0, 0.0);
      float r = part > 1.5 && part < 2.5 ? 0.052 : part > 0.5 && part < 1.5 ? 0.075 : vBody.y > 1.52 ? 0.11 : part > 2.5 ? 0.17 : 0.155;
      return vec2(atan(vBody.z - mid.y, vBody.x - mid.x) * r, vBody.y);
    }`,
  /** Runs after the surface has been chosen. The sheet holds light and dark in red and the tilt of folds in green and blue. */
  main: `
    if (id == ${L.person} || id == ${L.skin} || id == ${L.eye} || id == ${L.hair}) {
      vec4 seen = texture2D(people, vMetres);
      if (seen.a < 0.4) discard;
      diffuseColor.rgb *= seen.rgb * 2.0;
      surfaceRough = id == ${L.skin} ? 0.52 : id == ${L.eye} ? 0.12 : id == ${L.hair} ? 0.5 : 0.62;
    } else if (id == ${L.coils}) {
      // Shells of hair, thinner towards the tips and at the hairline.
      vec3 q = vBody * 330.0;
      float close = 1.0 - smoothstep(0.5, 1.6, length(fwidth(q)));
      vec3 g = floor(q);
      float grain = mix(0.5, hash(g.xy + g.z * 17.3), close);
      float clump = noise(vBody.xy * 95.0 + vBody.z * 71.0) * 0.6 + noise(vBody.zy * 120.0 + 5.0) * 0.4;
      float rim = (vMetres.x - 0.5) * 16.0, tall = vLimb.y;
      bool cropped = tall < 0.01;
      float need = cropped ? (1.0 - smoothstep(0.0, 0.26, rim)) * 0.7 : tall * 0.75 + (1.0 - smoothstep(0.0, 0.16, rim)) * 0.5;
      if (mix(clump, grain, cropped ? 0.75 : 0.45) + 0.12 < need) discard;
      diffuseColor.rgb *= (0.45 + 0.9 * tall) * (0.6 + 0.8 * clump) * (cropped ? 0.7 + 1.1 * grain : 1.0);
      surfaceRough = 0.95; fuzz = 0.12;
    } else if (id == ${L.braid}) {
      vec2 at = (vMetres - 0.5) * 16.0;
      // Three strands crossing over: slanted lobes that swap sides.
      float round = fract(at.x) * 2.0, way = floor(round), v = at.y * 62.0 + abs(fract(round) - 0.5) * 1.3 + way * 0.5;
      float fine = 1.0 - smoothstep(0.3, 1.0, fwidth(at.y * 62.0));
      float lobe = mix(0.62, sqrt(abs(sin(v * 3.14159))), fine);
      diffuseColor.rgb *= 0.3 + 1.1 * lobe;
      surfaceRough = 0.68; fuzz = 0.0;
    } else if (id >= ${L.cotton}) {
      vec2 at = unrolled();
      // Hats, hoods and bags have no picture on the sheet.
      bool made = distance(vMetres, vec2(0.53125)) < 1e-4 || max(vMetres.x, vMetres.y) < 1e-4, skirt = abs(vLimb.x) > 2.5;
      float shade = 1.0;
      if (!made && !skirt) {
        vec3 seen = texture2D(people, vMetres).rgb;
        shade = seen.r * 2.0;
        bump.xy = vec2(seen.g * 2.0 - 1.0, 1.0 - seen.b * 2.0) * 1.5;
      }
      vec3 base = diffuseColor.rgb, ink = vAccent;
      float px = max(fwidth(at.x), fwidth(at.y)) + 1e-5, weave = 0.0;
      if (px > 0.05) px = fwidth(at.y) + 1e-4;
      surfaceRough = 0.88; fuzz = 0.25;
      if (id == ${L.knit}) {
        // Ribs of small stitches leaning towards each other.
        vec2 k = vec2(at.x * 210.0, at.y * 260.0);
        k.y += abs(fract(k.x) - 0.5) * 1.4;
        float seen2 = 1.0 - smoothstep(0.25, 0.7, max(fwidth(at.x) * 210.0, fwidth(at.y) * 260.0));
        weave = (abs(sin(k.y * 3.14159)) * 0.6 + abs(sin(k.x * 3.14159)) * 0.4 - 0.62) * seen2 * 0.9;
        weave += (lines(at.x * 52.0, 0.45) - 0.45) * -0.28;
        fuzz = 0.6;
      } else if (id == ${L.fleece}) { weave = (noise(at * 420.0) - 0.5) * 0.25 * (1.0 - smoothstep(0.001, 0.004, px)); fuzz = 0.7; }
      else if (id == ${L.denim}) {
        float twill = lines((at.x + at.y) * 420.0, 0.5) - 0.5;
        weave = twill * 0.3 + (noise(vec2(at.x * 900.0, at.y * 60.0)) - 0.5) * 0.22 * (1.0 - smoothstep(0.0006, 0.003, px));
        // Worn pale where it creases.
        base = mix(base, base * 1.7 + 0.02, smoothstep(0.95, 1.35, shade) * 0.6);
        surfaceRough = 0.92;
      } else if (id == ${L.canvas}) weave = (lines(at.x * 700.0, 0.5) + lines(at.y * 700.0, 0.5) - 1.0) * 0.12;
      else if (id == ${L.corduroy}) { weave = (lines(at.x * 300.0, 0.6) - 0.6) * 0.38; fuzz = 0.6; }
      else if (id == ${L.breton}) base = mix(base, ink, lines(vBody.y * 26.0, 0.34) * step(vBody.y, 1.37));
      else if (id == ${L.hoops}) base = mix(base, ink, lines(vBody.y * 7.2 + 0.1, 0.36));
      else if (id == ${L.pinstripe}) base = mix(base, ink, lines(at.x * 62.0, 0.14) * 0.75);
      else if (id == ${L.check}) {
        float a = lines(at.x * 17.0, 0.5), b = lines(at.y * 17.0, 0.5);
        base = mix(base, ink, (a + b) * 0.36);
        base = mix(base, vec3(0.75), max(lines(at.x * 17.0 + 0.5, 0.07), lines(at.y * 17.0 + 0.5, 0.07)) * 0.5);
        fuzz = 0.5;
      } else if (id == ${L.wax}) {
        // Big rings and seeds, staggered, with the fine crackle that wax leaves.
        vec2 q = at * vec2(9.0, 9.0); q.x += 0.5 * mod(floor(q.y), 2.0);
        vec2 f = fract(q) - 0.5; float d = length(f), w = px * 9.0, a = atan(f.y, f.x);
        base = mix(base, ink, inside(abs(d - 0.4) - 0.045, w));
        base = mix(base, ${c(0xe9b53a)}, inside(d - 0.24 - 0.07 * cos(a * 8.0), w));
        base = mix(base, ink, inside(d - 0.1, w));
        vec2 o = abs(f) - 0.5;
        base = mix(base, ${c(0xf1ece0)}, inside(length(o) - 0.09, w));
        base *= 1.0 - 0.25 * smoothstep(0.62, 0.7, noise(at * 60.0)) * (1.0 - smoothstep(0.004, 0.015, px));
      } else if (id == ${L.shweshwe}) {
        // White pinpoints set in diamonds and rows.
        vec2 q = at * 34.0, f = fract(q) - 0.5, big = abs(fract(at * 8.5) - 0.5); float w = px * 34.0;
        float dots = inside(length(f) - 0.2, w), ring = inside(abs(big.x + big.y - 0.42) - 0.05, px * 8.5);
        float petal = inside(length(big) - 0.1 - 0.05 * cos(atan(big.y, big.x) * 8.0), px * 8.5);
        base = mix(base, ink, mix(max(max(dots * step(0.55, big.x + big.y), ring * 0.85), petal), 0.32, smoothstep(0.5, 1.6, w)));
      } else if (id == ${L.floral}) {
        vec2 q = at * 15.0, cell = floor(q), f = fract(q) - 0.5;
        float h = hash(cell + 3.0), d, w = px * 15.0; f += (vec2(h, hash(cell + 11.0)) - 0.5) * 0.35;
        d = length(f);
        float a = atan(f.y, f.x) + h * 6.0;
        vec3 bloom = h < 0.4 ? ${c(0xf0c9b4)} : h < 0.7 ? ${c(0xe9b53a)} : ${c(0xf1ece0)};
        base = mix(base, ${c(0x2f5a3c)}, inside(abs(d - 0.32) - 0.05 - 0.04 * cos(a * 3.0), w) * 0.7);
        base = mix(base, bloom, inside(d - 0.17 - 0.07 * cos(a * 5.0), w));
        base = mix(base, ${c(0x8f2f25)}, inside(d - 0.06, w));
      } else if (id == ${L.graphic}) {
        // The mountain, a sun and a line of sea on the chest.
        vec2 q = vec2(vBody.z, vBody.y - 1.285) / 0.1;
        if (vBody.x > 0.0 && abs(vLimb.x) < 0.5 && abs(q.x) < 1.2) {
          float w = fwidth(q.y) + 1e-4;
          float top = 0.34 - 0.55 * smoothstep(0.52, 0.8, abs(q.x + 0.05)) + 0.03 * noise(vec2(q.x * 14.0, 2.0)) - 0.12 * (1.0 - smoothstep(0.0, 0.02, abs(q.x - 0.62) - 0.05));
          float hill = inside(q.y - top, w) * inside(-0.3 - q.y, w), sun = inside(length(q - vec2(0.42, 0.52)) - 0.2, w) * (1.0 - inside(q.y - top, w));
          float sea = inside(abs(q.y + 0.42) - 0.025, w) + inside(abs(q.y + 0.54) - 0.025, w) * step(abs(q.x), 0.7);
          float on = inside(abs(q.x) - 1.0, w);
          base = mix(base, ink, max(hill, sea) * on * 0.92);
          base = mix(base, ${c(0xe08a2e)}, sun * on * 0.95);
        }
      }
      // Threads of plain cloth, only seen from very near.
      if (id == ${L.cotton} || (id >= ${L.breton} && id <= ${L.graphic})) weave = (lines(at.x * 900.0, 0.5) + lines(at.y * 900.0, 0.5) - 1.0) * 0.09;
      diffuseColor.rgb = base * shade * (1.0 + weave) * (0.94 + 0.1 * noise(at * 23.0));
    }`,
  /** Folds tilt the surface. */
  normal: `
    if (id >= ${L.cotton} && dot(bump.xy, bump.xy) > 1e-5) {
      vec2 tilt = clamp(bump.xy, -0.85, 0.85);
      normal = normalize(frameOf(normal, vMetres) * normalize(vec3(tilt, 1.0)));
    }`,
  /** Loose fibres catch the light along the edge of a body. */
  glow: `
    if (fuzz > 0.0) {
      float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
      diffuseColor.rgb += (diffuseColor.rgb * 0.9 + 0.012) * edge * fuzz;
    }`,
}
