/** The finishing passes: shade in corners, sunlight hanging in the air, glow, the eye getting used to the light, and the final colours. */

/** Sixteen even steps over each block of four by four dots, so a blur of that size leaves no pattern behind. */
export const TURNS = 'fract((mod(floor(gl_FragCoord.x), 4.0) + mod(floor(gl_FragCoord.y), 4.0) * 4.0) * 0.4375 + 0.03125)'

/** Sunlight caught by dust and sea air, followed from the eye to whatever it is looking at through the sun's shadow. */
export const AIR = /* glsl */ `
  uniform sampler2D depth; uniform sampler2DShadow shade; uniform mat4 back, toWorld, toShade; uniform vec3 sun, light, haze; uniform float thick; varying vec2 at;
  void main() {
    vec4 v = back * vec4(vec3(at, texture2D(depth, at).r) * 2.0 - 1.0, 1.0); v.xyz /= v.w;
    vec3 eye = toWorld[3].xyz, end = (toWorld * vec4(v.xyz, 1.0)).xyz, way = end - eye;
    float far = length(way); way /= far;
    float reach = min(far, 95.0), grain = ${TURNS};
    float lit = 0.0;
    for (int i = 0; i < 20; i++) {
      float t = (float(i) + grain) / 20.0; t *= t;
      vec4 s = toShade * vec4(eye + way * t * reach, 1.0);
      vec3 p = s.xyz / s.w;
      float open = all(greaterThan(p.xy, vec2(0.0))) && all(lessThan(p.xy, vec2(1.0))) ? texture(shade, vec3(p.xy, p.z - 0.0006)) : 1.0;
      lit += open * 2.0 * sqrt(t + 0.0006);
    }
    lit /= 20.0;
    float c = dot(way, sun), g = 0.72;
    // Air glows most when looking towards the sun.
    float glow = 0.35 + 0.65 * (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5) * 0.34;
    float dense = 1.0 - exp(-reach * thick), sky = smoothstep(9000.0, 14000.0, far), whole = (1.0 - exp(-min(far, 1200.0) * thick * 0.05)) * (1.0 - sky);
    // Streets a few blocks away sink a little into the haze. The sky already has its own.
    gl_FragColor = vec4(light * lit * dense * glow * (1.0 - 0.6 * sky) + haze * whole * 0.8, whole);
  }`

/** Halves a picture, for a glow made of many sizes. */
export const DOWN = /* glsl */ `
  uniform sampler2D picture; uniform vec2 pixel; uniform float first; varying vec2 at;
  void main() {
    vec3 c = texture2D(picture, at).rgb * 4.0;
    for (int i = 0; i < 4; i++) c += min(texture2D(picture, at + pixel * vec2(i % 2 == 0 ? -1.0 : 1.0, i < 2 ? -1.0 : 1.0)).rgb, 24.0);
    c /= 8.0;
    if (first > 0.5) c *= smoothstep(0.9, 2.6, dot(c, vec3(0.3, 0.6, 0.1)));
    gl_FragColor = vec4(min(c, 24.0), 1.0);
  }`
export const UP = /* glsl */ `
  uniform sampler2D picture; uniform vec2 pixel; varying vec2 at;
  void main() {
    vec3 c = vec3(0.0);
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture2D(picture, at + pixel * vec2(x, y)).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0);
    gl_FragColor = vec4(c / 16.0, 1.0);
  }`

/** One dot that remembers how bright the view has been, and drifts towards how bright it is now. */
export const PUPIL = /* glsl */ `
  uniform sampler2D picture, was; uniform float ease; varying vec2 at;
  void main() {
    float sum = 0.0;
    for (int x = 0; x < 12; x++) for (int y = 0; y < 8; y++) {
      vec3 c = texture2D(picture, (vec2(x, y) + 0.5) / vec2(12.0, 8.0)).rgb;
      sum += log(clamp(dot(c, vec3(0.3, 0.6, 0.1)), 0.004, 6.0));
    }
    gl_FragColor = vec4(mix(texture2D(was, vec2(0.5)).r, sum / 96.0, ease), 0.0, 0.0, 1.0);
  }`

export const FINISH = /* glsl */ `
  uniform sampler2D picture, creases, bloom, air, pupil; uniform vec2 pixel; uniform float exposure, lamps, glow, airOn; varying vec2 at;
  /** Rolls bright parts off gently and keeps their colour, like film. */
  vec3 film(vec3 c) {
    const mat3 a = mat3(0.842479, 0.0423283, 0.0423757, 0.0784336, 0.878469, 0.0784336, 0.0792237, 0.0791661, 0.879143);
    const mat3 b = mat3(1.196879, -0.0528968, -0.0529716, -0.0980209, 1.151903, -0.0980434, -0.0990297, -0.0989612, 1.151074);
    c = clamp((log2(max(a * c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
    vec3 x2 = c * c, x4 = x2 * x2;
    c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
    // A little more bite and colour than the plain curve, but shade stays open enough to see into.
    c = pow(max(c, 0.0), vec3(1.42)) * 1.14;
    float g = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = g + (c - g) * 1.2;
    // Sunlit things lean to gold and shade to blue, as they do late in the day.
    c *= mix(vec3(0.965, 0.995, 1.05), vec3(1.022, 1.0, 0.968), smoothstep(0.12, 0.72, g));
    return pow(max(b * c, 0.0), vec3(2.2));
  }
  void main() {
    vec3 c = texture2D(picture, at).rgb;
    vec2 here = texture2D(creases, at).rg; float ao = 0.0, all = 0.0;
    for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) {
      vec2 s = texture2D(creases, at + (vec2(x, y) + 0.5) * pixel * 2.0).rg;
      float w = 1.0 / (0.002 + abs(s.g - here.g));
      ao += s.r * w; all += w;
    }
    ao /= all;
    float light = dot(c, vec3(0.3, 0.6, 0.1));
    c *= mix(ao, mix(1.0, ao, 0.4), smoothstep(0.35, 1.4, light));
    if (airOn > 0.5) {
      vec4 a = vec4(0.0);
      for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) a += texture2D(air, at + (vec2(x, y) + 0.5) * pixel * 2.0);
      a /= 16.0;
      c = c * (1.0 - a.a) + a.rgb;
    }
    c = mix(c, texture2D(bloom, at).rgb, glow);
    // The eye opens up in shade and narrows in full sun, but never all the way.
    float seen = exp(texture2D(pupil, vec2(0.5)).r), open = clamp(pow(0.42 / seen, 0.45), 0.7, 1.7);
    // Shade is filled a little, the way an eye sees into it and a plain camera doesn't. At night it stays dark.
    c *= 1.0 + 0.85 * (1.0 - lamps) * (1.0 - smoothstep(0.02, 0.42, dot(c, vec3(0.3, 0.6, 0.1))));
    // Afternoon sun keeps its warmth, and white walls keep their detail.
    c = film(c * vec3(1.01, 1.0, 0.99) * exposure * 0.89 * mix(open, 1.6, lamps));
    vec2 v = at - 0.5;
    c *= 1.0 - dot(v, v) * 0.22;
    gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    #include <colorspace_fragment>
    float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
    gl_FragColor.rgb += grain / 255.0;
  }`
