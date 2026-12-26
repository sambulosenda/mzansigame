/** Table Mountain: sandstone buttresses split by gullies, green ledges, and bush on the slopes below, with the sun raking across them. */
import type { FineParts } from '../city/finish'
import { SKY } from '../city/daylight'
import { ON } from './shaders'

/** Phones read the slopes of the bush off neighbouring dots instead of asking again, and go without the shadows of the buttresses. */
const head = (when: string) => /* glsl */ `
  #if ${when}
  uniform vec3 sunWay;
  float ridge(vec2 p) { return 1.0 - abs(noise(p) * 2.0 - 1.0); }
  /** Metres the rock stands out at a place on a cliff: along it, and up it. \`fine\` fades what is too small to see from here. */
  float rockAt(vec2 p, float fine) {
    p.x += (noise(p * vec2(0.004, 0.009)) - 0.5) * 70.0 + (noise(p * vec2(0.02, 0.03) + 9.0) - 0.5) * 14.0;
    float big = noise(vec2(p.x / 150.0, p.y / 1500.0 + 3.0)), mid = ridge(vec2(p.x / 74.0 + 5.0, p.y / 520.0)), small = ridge(vec2(p.x / 21.0, p.y / 130.0 + 7.0));
    // Level beds, each set back a little from the one below.
    float level = (p.y + (noise(vec2(p.x * 0.0035, p.y * 0.004)) - 0.5) * 150.0 + (noise(p * vec2(0.015, 0.012)) - 0.5) * 30.0) / 62.0, bed = fract(level), step_ = smoothstep(0.0, 0.16, bed) * (1.0 - smoothstep(0.8, 1.0, bed));
    return big * 62.0 + mid * mid * 24.0 + small * 7.0 * (0.4 + 0.6 * fine) + step_ * 9.0 * hash(vec2(floor(level), 2.0)) * smoothstep(0.3, 0.65, noise(p * vec2(0.011, 0.02) + 17.0)) + noise(p * vec2(0.16, 0.24)) * 3.6 * fine;
  }
  /** How bushes stand out on a slope. */
  float bushAt(vec2 p, float fine) { return noise(p / 26.0) * 7.0 + noise(p / 9.0 + 3.0) * 3.4 * (0.3 + 0.7 * fine) + noise(p / 3.6 + 8.0) * 1.5 * fine; }
  /** How steeply \`h\` changes over \`p\`, from the dots beside this one. */
  vec2 slopeOf(float h, vec2 p) {
    vec2 a = dFdx(p), b = dFdy(p); float x = dFdx(h), y = dFdy(h), d = a.x * b.y - a.y * b.x;
    return clamp(vec2(x * b.y - y * a.y, y * a.x - x * b.x) / (abs(d) < 1e-5 ? 1e-5 : d), -1.6, 1.6);
  }
  vec3 crag = vec3(0.0); float craggy = 0.0, sheltered = 1.0;
  #endif`

const paint = (when: string, phone: boolean) => /* glsl */ `
  #if ${when}
  {
    float dot_ = max(length(dFdx(vPlace)), length(dFdy(vPlace))), fine = 1.0 - smoothstep(2.0, 9.0, dot_), e = max(2.5, dot_ * 0.8);
    // Steepness decides what is bare rock, with bush reaching up the gullies.
    float steep = 1.0 - smoothstep(0.52, 0.8, up.y + (noise(vPlace.xz * 0.012) - 0.5) * 0.3 - 0.12 * smoothstep(380.0, 620.0, vPlace.y));
    craggy = steep * smoothstep(170.0, 300.0, vPlace.y);
    vec3 hill = up;
    if (craggy > 0.01) {
      // Seen square on from two sides, blended where the cliff turns a corner.
      bool side = abs(up.x) > abs(up.z);
      vec2 p = vec2(side ? vPlace.z : vPlace.x, vPlace.y);
      float h = rockAt(p, fine);
      vec2 lean = vec2(rockAt(p + vec2(e, 0.0), fine) - h, rockAt(p + vec2(0.0, e), fine) - h) / e;
      vec3 across = side ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), out_ = normalize(vec3(up.x, 0.12, up.z));
      vec3 rockN = normalize(out_ - across * lean.x * 1.15 - vec3(0.0, 1.0, 0.0) * lean.y * 0.9);
      float lit = 1.0;
      ${phone ? '' : `// Buttresses throw shadows into the gullies beside them.
      vec2 toSun = vec2(dot(sunWay, across), sunWay.y); float outward = max(0.02, dot(sunWay, out_));
      for (int i = 1; i <= 4; i++) { float far = float(i * i) * 7.0; lit = min(lit, 1.0 - smoothstep(0.0, 9.0, rockAt(p + toSun * far, 0.0) - h - far * outward)); }`}
      float hollow = smoothstep(18.0, 68.0, h);
      float beds = noise(vec2(p.x * 0.006, (p.y + noise(p * 0.012) * 60.0) * 0.05)) * 0.6 + noise(p * 0.03) * 0.4, streak = noise(vec2(p.x * 0.09, p.y * 0.007 + 2.0));
      vec3 bare = mix(vec3(0.15, 0.145, 0.14), vec3(0.31, 0.285, 0.25), smoothstep(0.2, 0.8, beds));
      bare = mix(bare, vec3(0.33, 0.245, 0.16), smoothstep(0.62, 0.85, noise(p * vec2(0.012, 0.03) + 21.0)) * 0.55);
      bare *= mix(0.55, 1.08, smoothstep(0.2, 0.55, streak));
      bare *= mix(vec3(1.0), texture(surfaceColour, vec3(p / vec2(60.0, 48.0), ROCK_LAYER)).rgb * 2.0, 0.55 * fine + 0.2);
      // Whatever is level enough to hold soil is green.
      float ledge = smoothstep(0.12, 0.4, -lean.y) * smoothstep(0.25, 0.6, noise(p * vec2(0.03, 0.05) + 13.0));
      bare = mix(bare, vec3(0.07, 0.088, 0.045), max(ledge, (1.0 - hollow) * 0.55 * smoothstep(0.35, 0.6, noise(p * 0.045))) * 0.85);
      stone = bare * mix(0.42, 1.0, hollow) * mix(0.38, 1.0, lit);
      hill = rockN;
      sheltered = mix(1.0, mix(0.55, 1.0, hollow), craggy);
    }
    vec2 g = vPlace.xz; float b = bushAt(g, fine);
    vec2 tip = ${phone ? 'slopeOf(b, g)' : 'vec2(bushAt(g + vec2(e, 0.0), fine) - b, bushAt(g + vec2(0.0, e), fine) - b) / e'};
    vec3 bushN = normalize(up - vec3(tip.x, 0.0, tip.y) * 0.75);
    // Kloofs run down the slope, wetter and darker than the ridges between them.
    float kloof = smoothstep(0.55, 0.9, ridge(vec2((abs(up.x) > abs(up.z) ? vPlace.z : vPlace.x) / 210.0 + (noise(g * 0.005) - 0.5) * 0.8, vPlace.y / 1400.0)));
    float wild = smoothstep(120.0, 200.0, vPlace.y);
    vec3 bush = mix(vec3(0.052, 0.068, 0.034), vec3(0.135, 0.135, 0.075), smoothstep(3.0, 8.5, b));
    bush = mix(bush, vec3(0.25, 0.215, 0.15), smoothstep(0.6, 0.8, layered(g * 0.021 + 4.0)) * 0.55 * (1.0 - kloof));
    bush *= mix(1.0, 0.5, kloof) * (0.7 + 1.5 * dot(texture2D(map, vMapUv).rgb, vec3(0.33)));
    land = mix(land, bush, wild * 0.9);
    diffuseColor.rgb = mix(land, stone, craggy);
    crag = normalize(mix(mix(up, bushN, wild), hill, craggy));
  }
  #else
  diffuseColor.rgb = mix(land, stone, cliff);
  #endif`

export const mountainFor = (kind: 'computer' | 'phone'): FineParts['mountain'] => (shader, rock) => {
  const when = kind === 'phone' ? '1' : ON
  shader.uniforms.sunWay = SKY.sun
  const put = (was: string, now: string) => {
    if (!shader.fragmentShader.includes(was)) throw new Error(`The mountain's shader no longer has ${was.slice(0, 40)}`)
    shader.fragmentShader = shader.fragmentShader.replace(was, () => now)
  }
  put('void main() {', `${head(when)}\nvoid main() {`)
  put('diffuseColor.rgb = mix(land, stone, cliff);', paint(when, kind === 'phone').replace('ROCK_LAYER', String(rock)))
  const bump = 'normal = normalize(normal + (viewMatrix * vec4(bump * 1.5, 0.0)).xyz);'
  put(bump, `#if ${when}\nnormal = normalize((viewMatrix * vec4(crag, 0.0)).xyz);\n#else\n${bump}\n#endif`)
}
