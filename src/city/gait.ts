/**
 * How people walk and run. Each foot follows a path that stays still on the ground while it carries weight, and the hip,
 * knee and ankle bend to reach it, so feet don't skate. Runs on the graphics card, for every corner of every body.
 */

/** Metres covered by one full stride, left and right, at a speed in metres a second. */
export const strideLength = (speed: number) => (speed < 5 ? 0.75 + 0.534 * speed : 3.42 + 0.35 * (speed - 5))
/** How far through its stride a body moves, in radians, after covering `metres`. */
export const strideTurn = (metres: number, speed: number) => (metres / strideLength(speed)) * Math.PI * 2

/** Which part of the body a corner belongs to, stored in `limb.x`. The sign is the side. */
export const PART = { body: 0, leg: 1, arm: 2, skirt: 3 }

/** `stride(p, n, part, phase, swing, speed, wave)` poses a point and its direction. Phase 0 is the left heel landing, `swing` 0 is standing still. `wave` is how far the right arm is up, from 0 to 1, and how far over the hand is, from -1 to 1. Its third part is how low the body crouches, from 0 to 1. */
export const GAIT = `
  vec2 spun(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }
  void stride(inout vec3 p, inout vec3 n, float part, float phase, float swing, float speed, vec3 wave) {
    const float HIP = 0.92, KNEE = 0.49, ANKLE = 0.1, THIGH = 0.43, SHIN = 0.39, TURN = 6.2831853;
    float run = smoothstep(2.0, 3.4, speed);
    float whole = speed < 5.0 ? 0.75 + 0.534 * speed : 3.42 + 0.35 * (speed - 5.0);
    float held = min(0.58, 0.84 / whole), reach = 0.5 * whole * held;
    float beat = cos(2.0 * phase - TURN * held);
    // Highest over the standing leg when walking, lowest when running.
    float hip = HIP + swing * mix(-0.038 + 0.03 * beat, -0.085 - 0.035 * beat, run) - 0.42 * wave.z;
    float side = part < 0.0 ? 0.5 : 0.0, u = fract(phase / TURN + side), swinging = cos(phase + side * TURN);
    float kind = abs(part);
    if (kind > 0.5 && kind < 1.5) {
      vec2 foot; float tip;
      if (u < held) {
        float k = u / held, heel = smoothstep(0.55, 1.0, k), land = 1.0 - smoothstep(0.0, 0.2, k);
        foot = vec2(reach * (1.0 - 2.0 * k), ANKLE + 0.085 * heel + 0.03 * land);
        tip = 0.25 * land - 0.6 * heel;
      } else {
        float v = (u - held) / (1.0 - held);
        foot = vec2(reach * (2.0 * v * v * (3.0 - 2.0 * v) - 1.0), ANKLE + mix(0.085, 0.03, v) + mix(0.06, 0.34, run) * sin(3.1415927 * pow(v, 0.72)));
        tip = mix(-0.6, 0.25, smoothstep(0.1, 0.85, v)) - 0.5 * run * sin(3.1415927 * v);
      }
      vec2 to = mix(vec2(0.0, ANKLE), foot, swing) - vec2(0.0, hip);
      tip *= swing;
      float d = clamp(length(to), 0.2, 0.8195), line = atan(to.x, -to.y);
      float thigh = line + acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2.0 * THIGH * d), -1.0, 1.0));
      float shin = thigh - 3.1415927 + acos(clamp((THIGH * THIGH + SHIN * SHIN - d * d) / (2.0 * THIGH * SHIN), -1.0, 1.0));
      vec2 upper = vec2(0.0, hip) + spun(p.xy - vec2(0.0, HIP), thigh), knee = vec2(0.0, hip) + spun(vec2(0.0, -THIGH), thigh);
      vec2 lower = knee + spun(p.xy - vec2(0.0, KNEE), shin), ankle = knee + spun(vec2(0.0, -SHIN), shin);
      vec2 sole = ankle + spun(p.xy - vec2(0.0, ANKLE), tip);
      float below = (1.0 - smoothstep(KNEE - 0.07, KNEE + 0.07, p.y)), flat_ = (1.0 - smoothstep(0.08, 0.14, p.y));
      n.xy = spun(n.xy, mix(mix(thigh, shin, below), tip, flat_));
      p.xy = mix(mix(upper, lower, below), sole, flat_);
      return;
    }
    if (kind > 2.5) {
      // A skirt spreads with the legs under it.
      float low = (1.0 - smoothstep(0.5, 0.95, p.y));
      p.x += low * swing * (0.04 * cos(phase) * sign(p.z) + clamp(p.x * 12.0, -1.0, 1.0) * (0.13 + 0.03 * abs(cos(phase)) + 0.04 * run));
      p.y += hip - HIP;
      return;
    }
    float turned = smoothstep(0.95, 1.4, p.y) * mix(1.0, 0.25, smoothstep(1.48, 1.58, p.y));
    if (kind > 1.5) {
      float p0y = p.y;
      const float SHOULDER = 1.42, ELBOW = 1.11;
      float lift = 0.05 + swing * (mix(0.0, -0.25, run) - swinging * mix(0.4, 0.8, run)), bend = 0.12 + swing * (mix(0.12, 1.5, run) - swinging * mix(0.12, 0.2, run));
      // Hands come forward to break a fall.
      lift += 1.1 * wave.z; bend += 0.5 * wave.z;
      // The right hand goes up beside the head, elbow bent so the shirt doesn't tear, and goes from side to side.
      float up = part > 0.0 ? wave.x : 0.0;
      lift = mix(lift, 1.15, up); bend = mix(bend, 1.65, up);
      vec2 upper = vec2(0.0, SHOULDER) + spun(p.xy - vec2(0.0, SHOULDER), lift), elbow = vec2(0.0, SHOULDER) + spun(vec2(0.0, ELBOW - SHOULDER), lift);
      vec2 lower = elbow + spun(p.xy - vec2(0.0, ELBOW), lift + bend);
      float below = (1.0 - smoothstep(ELBOW - 0.06, ELBOW + 0.06, p.y));
      n.xy = spun(n.xy, lift + bend * below);
      p.xy = mix(upper, lower, below);
      p.z += up * (0.16 * (1.0 - smoothstep(ELBOW - 0.1, SHOULDER, p0y)) + 0.6 * wave.y * max(0.0, ELBOW + 0.04 - p0y));
      turned = 1.0;
    }
    // Shoulders turn against the hips, and runners lean into it.
    float twist = swing * turned * mix(0.1, 0.24, run) * cos(phase), lean = -swing * mix(0.035, 0.17, run) - 0.75 * wave.z;
    p.xz = vec2(p.x * cos(twist) - p.z * sin(twist), p.z * cos(twist) + p.x * sin(twist));
    n.xz = vec2(n.x * cos(twist) - n.z * sin(twist), n.z * cos(twist) + n.x * sin(twist));
    p.xy = vec2(0.0, hip) + spun(p.xy - vec2(0.0, HIP), lean);
    n.xy = spun(n.xy, lean);
    p.z += swing * 0.014 * sin(phase) * (1.0 - run) * smoothstep(0.9, 1.3, p.y);
  }
  /** Skin and cloth near a joint follow the body and the limb together. The limb holds the part, and how firmly the corner belongs to it. */
  void pose(inout vec3 p, inout vec3 n, vec2 limb, float phase, float swing, float speed, vec3 wave) {
    vec3 p0 = p, n0 = n;
    stride(p, n, limb.x, phase, swing, speed, wave);
    if (limb.y > 0.99 || abs(limb.x) < 0.5) return;
    stride(p0, n0, 0.0, phase, swing, speed, wave);
    p = mix(p0, p, limb.y);
    n = normalize(mix(n0, n, limb.y));
  }
`
