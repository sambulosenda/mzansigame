/** Seats, wheel and driver behind a car's glass, for phones: flat cut-outs standing inside, instead of the solid ones computers show. */
export const CABIN = /* glsl */ `
  varying vec3 vGlass; flat varying vec3 vEye; flat varying float vCar;
  float boxy(vec2 p, vec2 size, float r) { vec2 q = abs(p) - size + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  vec3 cabin(float up, bool driven) {
    vec3 ray = normalize(vGlass - vEye), from = vGlass - vec3(0.0, up, 0.0);
    vec3 daylight = textureLod(street, vec3(0.0, 1.0, 0.0), 6.0).rgb, seat = vCar < 0.6 ? vec3(0.035, 0.036, 0.04) : vCar < 0.85 ? vec3(0.13, 0.125, 0.12) : vec3(0.3, 0.24, 0.17);
    vec3 skin_ = mix(vec3(0.1, 0.048, 0.026), vec3(0.42, 0.24, 0.15), fract(vCar * 91.0)), shirt = 0.06 + 0.5 * fract(vCar * vec3(7.1, 13.7, 23.3));
    vec3 low = vec3(-1.75, 0.3, -0.76), high = vec3(1.0, 1.44 + up * 0.35, 0.76), t = (mix(low, high, step(0.0, ray)) - from) / (abs(ray) + 1e-5) * mix(vec3(-1.0), vec3(1.0), step(0.0, ray));
    float end = max(0.05, min(t.x, min(t.y, t.z))), best = end; vec3 made = vec3(-1.0);
    if (abs(ray.x) > 0.12) {
      // Seen from the front or back: dashboard, driver, two front seats, and the bench behind them.
      vec4 far = (vec4(0.46, -0.2, -0.32, -1.12) - from.x) / ray.x;
      vec2 p = from.yz + ray.yz * far.y;
      if (driven && far.y > 0.0 && far.y < best) {
        vec2 q = p - vec2(0.0, 0.35); float head = length((q - vec2(1.22, 0.0)) / vec2(0.13, 0.082));
        if (head < 1.0) { best = far.y; made = ray.x > 0.0 || q.x > 1.28 ? vec3(0.012) : skin_; }
        else if (boxy(q - vec2(0.82, 0.0), vec2(0.27, 0.22), 0.12) < 0.0) { best = far.y; made = shirt; }
      }
      p = from.yz + ray.yz * far.z;
      if (far.z > 0.0 && far.z < best) { vec2 q = vec2(p.x, abs(p.y) - 0.35); if (min(boxy(q - vec2(0.72, 0.0), vec2(0.32, 0.23), 0.09), boxy(q - vec2(1.13, 0.0), vec2(0.075, 0.125), 0.04)) < 0.0) { best = far.z; made = seat; } }
      p = from.yz + ray.yz * far.w;
      if (far.w > 0.0 && far.w < best) { vec2 q = vec2(p.x, abs(p.y) - 0.35); if (min(p.x - 1.0, boxy(q - vec2(1.05, 0.0), vec2(0.075, 0.12), 0.04)) < 0.0) { best = far.w; made = seat; } }
      p = from.yz + ray.yz * far.x;
      if (far.x > 0.0 && far.x < best && (p.x < 0.9 || abs(length(p - vec2(0.93, 0.35)) - 0.175) < 0.016)) { best = far.x; made = vec3(0.03); }
    }
    if (abs(ray.z) > 0.3) {
      // Seen from the side: the same things in profile, one row of seats behind the other.
      for (float side = -0.35; side < 0.5; side += 0.7) {
        float far = (side - from.z) / ray.z;
        if (far < 0.0 || far > best) continue;
        vec2 p = from.xy + ray.xy * far, q = vec2(p.x + (p.y - 0.6) * 0.22, p.y), b = p + vec2(0.2, 0.0);
        if (driven && side > 0.0) {
          if (length((b - vec2(-0.01, 1.22)) / vec2(0.1, 0.13)) < 1.0) { best = far; made = b.x < 0.02 || b.y > 1.29 ? vec3(0.012) : skin_; continue; }
          if (boxy(b - vec2(-0.03, 0.8), vec2(0.13, 0.3), 0.12) < 0.0) { best = far; made = shirt; continue; }
        }
        float seats = min(boxy(q - vec2(-0.3, 0.76), vec2(0.075, 0.29), 0.06), boxy(q - vec2(-0.27, 1.13), vec2(0.045, 0.075), 0.04));
        seats = min(seats, min(boxy(q - vec2(-1.12, 0.76), vec2(0.08, 0.25), 0.07), boxy(q - vec2(-1.1, 1.06), vec2(0.04, 0.06), 0.035)));
        if (seats < 0.0) { best = far; made = seat; }
        else if (p.x > 0.42 && p.y < 0.92) { best = far; made = vec3(0.03); }
      }
    }
    vec3 q = from + ray * best;
    if (made.x >= 0.0) return made * daylight * 0.75 * smoothstep(0.2, 1.05, q.y);
    // Out through the glass on the other side, or onto doors, carpet and the lining of the roof.
    if (t.z <= min(t.x, t.y) ? q.y > 0.97 && q.y < 1.4 : t.x < t.y ? q.y > 0.95 : ray.y > 0.0 && (q.x > 0.12 || q.x < -1.42)) return textureLod(street, normalize(vPlace - cameraPosition), 2.2).rgb * 0.62;
    return daylight * (ray.y > 0.0 && t.y < min(t.x, t.z) ? vec3(0.11) : mix(seat, vec3(0.03), 0.6) * smoothstep(0.1, 1.0, q.y));
  }`
