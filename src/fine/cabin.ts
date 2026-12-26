/** What is inside a car, seen through its glass: seats, dashboard, wheel and driver. Worked out for each dot of the windows, so it costs no shapes and nothing to download. */
import { LAYER } from '../city/surfaces'

/** Where on the car a dot of glass is, and where the camera is as seen from the car. */
export const CABIN_VERTEX = {
  head: /* glsl */ `varying vec3 vGlass; flat varying vec3 vEye; flat varying float vCar;`,
  main: /* glsl */ `
    vGlass = vEye = vec3(0.0); vCar = 0.0;
    if (int(layer + 0.5) == ${LAYER.carGlass}) {
      mat4 stands = modelMatrix;
      #ifdef USE_INSTANCING
        stands = stands * instanceMatrix;
        // Cars of the same colour have the same seats and the same driver.
        #ifdef USE_INSTANCING_COLOR
          vCar = fract(dot(instanceColor.rgb, vec3(17.3, 31.7, 53.9)));
        #endif
      #endif
      vGlass = position;
      vEye = transpose(mat3(stands)) * (cameraPosition - stands[3].xyz);
    }`,
}

/** Metres, with x forward from the middle of the car, y up from the road and z to the right, where the driver sits. */
export const CABIN = /* glsl */ `
  varying vec3 vGlass; flat varying vec3 vEye; flat varying float vCar;
  float padded(vec3 p, vec3 size, float r) { vec3 q = abs(p) - size + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
  float limbTo(vec3 p, vec3 a, vec3 b, float r) { vec3 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)) - r; }
  /** How far the nearest thing is, and what it is: 0 seats, 1 dashboard and wheel, 2 clothes, 3 skin, 4 hair. */
  vec2 fitted(vec3 p, bool driven) {
    vec3 q = vec3(p.x + (p.y - 0.6) * 0.22, p.y, abs(p.z) - 0.35);
    float seats = min(padded(q - vec3(-0.3, 0.76, 0.0), vec3(0.075, 0.29, 0.23), 0.06), padded(q - vec3(-0.27, 1.13, 0.0), vec3(0.045, 0.075, 0.125), 0.04));
    seats = min(seats, padded(vec3(p.x + 0.12, p.y - 0.5, q.z), vec3(0.26, 0.08, 0.24), 0.06));
    seats = min(seats, min(padded(vec3(q.x + 1.12, p.y - 0.76, p.z), vec3(0.08, 0.25, 0.62), 0.07), padded(q - vec3(-1.1, 1.06, 0.0), vec3(0.04, 0.06, 0.12), 0.035)));
    seats = min(seats, padded(vec3(p.x + 0.95, p.y - 0.5, p.z), vec3(0.26, 0.09, 0.62), 0.06));
    vec2 best = vec2(seats, 0.0);
    float dash = padded(p - vec3(0.72 + p.y * 0.1, 0.78, 0.0), vec3(0.22, 0.14, 0.7), 0.08);
    dash = min(dash, padded(p - vec3(0.45, 0.94, 0.35), vec3(0.09, 0.05, 0.17), 0.04));
    vec3 w = p - vec3(0.3, 0.93, 0.35); w = vec3(w.x * 0.92 + w.y * 0.39, w.y * 0.92 - w.x * 0.39, w.z);
    dash = min(dash, min(length(vec2(length(w.yz) - 0.175, w.x)) - 0.016, padded(w, vec3(0.02, 0.05, 0.16), 0.02)));
    dash = min(dash, padded(p - vec3(0.28, 1.31, 0.0), vec3(0.015, 0.035, 0.11), 0.012));
    if (dash < best.x) best = vec2(dash, 1.0);
    if (driven) {
      vec3 b = p - vec3(-0.2, 0.0, 0.35);
      float body = length((b - vec3(-0.02 - (b.y - 0.85) * 0.15, 0.84, 0.0)) / vec3(0.13, 0.28, 0.2)) - 1.0; body *= 0.13;
      vec3 arm = vec3(b.xy, abs(b.z));
      body = min(body, limbTo(arm, vec3(-0.05, 1.0, 0.17), vec3(0.18, 0.8, 0.23), 0.05));
      if (body < best.x) best = vec2(body, 2.0);
      float bare = min(limbTo(arm, vec3(0.18, 0.8, 0.23), vec3(0.46, 0.96, 0.15), 0.037), limbTo(b, vec3(-0.05, 1.02, 0.0), vec3(-0.03, 1.14, 0.0), 0.055));
      vec3 h = (b - vec3(-0.01, 1.22, 0.0)) / vec3(0.098, 0.125, 0.078);
      bare = min(bare, (length(h) - 1.0) * 0.078);
      if (bare < best.x) best = vec2(bare, 3.0);
      vec3 top = (b - vec3(-0.025, 1.25, 0.0)) / vec3(0.105, 0.118, 0.087);
      float hair = max((length(top) - 1.0) * 0.087, dot(b - vec3(0.035, 1.27, 0.0), vec3(0.8, -0.6, 0.0)));
      if (hair < best.x) best = vec2(hair, 4.0);
    }
    return best;
  }
  vec3 cabin(float up, bool driven) {
    vec3 ray = normalize(vGlass - vEye), from = vGlass - vec3(0.0, up, 0.0), world = normalize(vPlace - cameraPosition);
    // Where the line of sight leaves the car again.
    vec3 low = vec3(-1.75, 0.3, -0.76), high = vec3(1.0, 1.44 + up * 0.35, 0.76), t = (mix(low, high, step(0.0, ray)) - from) / (abs(ray) + 1e-5) * mix(vec3(-1.0), vec3(1.0), step(0.0, ray));
    float end = max(0.05, min(t.x, min(t.y, t.z)));
    vec3 daylight = textureLod(street, vec3(0.0, 1.0, 0.0), 6.0).rgb, seat = vCar < 0.6 ? vec3(0.035, 0.036, 0.04) : vCar < 0.85 ? vec3(0.13, 0.125, 0.12) : vec3(0.3, 0.24, 0.17);
    float at = 0.02; vec2 near = vec2(1.0, -1.0);
    for (int i = 0; i < 26; i++) {
      near = fitted(from + ray * at, driven);
      if (near.x < 0.006 || at > end) break;
      at += max(near.x, 0.012);
    }
    vec3 q = from + ray * min(at, end);
    if (at < end && near.x < 0.03) {
      const vec2 e = vec2(1.0, -1.0) * 0.006;
      vec3 n = normalize(e.xyy * fitted(q + e.xyy, driven).x + e.yyx * fitted(q + e.yyx, driven).x + e.yxy * fitted(q + e.yxy, driven).x + e.xxx * fitted(q + e.xxx, driven).x);
      vec3 made = near.y < 0.5 ? seat : near.y < 1.5 ? vec3(0.03) : near.y < 2.5 ? 0.06 + 0.5 * fract(vCar * vec3(7.1, 13.7, 23.3)) : near.y < 3.5 ? mix(vec3(0.1, 0.048, 0.026), vec3(0.42, 0.24, 0.15), fract(vCar * 91.0)) : vec3(0.012, 0.01, 0.009);
      // Daylight comes in through the glass all round, most of it above the doors.
      return made * daylight * (0.16 + 0.3 * abs(n.z) + 0.3 * max(n.x, 0.0) + 0.2 * max(n.y, 0.0)) * smoothstep(0.2, 1.05, q.y) * 1.5;
    }
    bool glass = t.z <= min(t.x, t.y) ? q.y > 0.97 && q.y < 1.4 && abs(q.x + 0.42) > 0.05 && abs(q.x + 1.19) > 0.03 && q.x < 0.6 + (1.0 - q.y) : t.x < t.y ? q.y > 0.95 : ray.y > 0.0 && (q.x > 0.12 || q.x < -1.42);
    if (glass) return textureLod(street, world, 2.2).rgb * 0.62;
    // Doors, carpet and the lining of the roof.
    return daylight * (ray.y > 0.0 && t.y < min(t.x, t.z) ? vec3(0.11) : mix(seat, vec3(0.03), 0.6) * smoothstep(0.1, 1.0, q.y));
  }`
