/** What the high-quality look adds to the beach, the sea and the pools. Behind the same switch as the street's. */
import type { WebGLProgramParametersWithUniforms } from 'three'
import { WIND } from '../city/daylight'
import { BOUNCE, ON, SCREEN } from './shaders'
import { FINE } from './state'

type Shader = WebGLProgramParametersWithUniforms
const LIGHT = { bounceR: FINE.bounceR, bounceG: FINE.bounceG, bounceB: FINE.bounceB, bounceAt: FINE.bounceAt, bounceOn: FINE.bounceOn }
const PICTURE = { before: FINE.before, beforeDepth: FINE.beforeDepth, beforeView: FINE.beforeView, beforeOn: FINE.beforeOn }

const SAND = /* glsl */ `
  uniform float time;
  /** Height of the sand in metres: ripples from the wind, dents left by feet, and loose grains. */
  float sandHigh(vec2 p, float near) {
    float bend = noise(p * 0.7) * 5.0, ripple = 0.5 + 0.5 * sin(dot(p, vec2(4.6, 7.4)) * 3.2 + bend + noise(p * 3.0) * 1.6);
    float h = ripple * ripple * 0.007 * smoothstep(0.35, 0.7, noise(p * 0.21 + 9.0));
    for (int k = 0; k < 2; k++) {
      vec2 q = p * 1.35 + float(k) * 17.3, cell = floor(q);
      float a = hash(cell + 2.0) * 6.283, c = cos(a), s = sin(a);
      vec2 off = q - cell - 0.5 - (vec2(hash(cell), hash(cell + 5.0)) - 0.5) * 0.36;
      float d = length(vec2(c * off.x + s * off.y, c * off.y - s * off.x) / vec2(0.1, 0.2));
      // Pressed down in the middle, with a soft rim pushed up round it.
      h += step(0.35, hash(cell + 11.0)) * (-0.022 * (1.0 - smoothstep(0.35, 1.1, d)) + 0.008 * exp(-pow((d - 1.35) * 2.6, 2.0)));
    }
    return h + (noise(p * 34.0) * 0.0022 + noise(p * 90.0) * 0.0011) * near;
  }
  vec3 tiltSand = vec3(0.0);`

/** Close up the beach gets its grains, ripples and footprints, and under shallow water the moving nets of light. */
export function shore(shader: Shader) {
  Object.assign(shader.uniforms, LIGHT, { time: WIND.time })
  shader.fragmentShader = shader.fragmentShader
    .replace('vec3 grit; float wet, isSand;', `vec3 grit; float wet, isSand;\n#if ${ON}\n${BOUNCE}\n${SAND}\n#endif`)
    .replace('diffuseColor.rgb = mix(stone, beach, isSand);', `diffuseColor.rgb = mix(stone, beach, isSand);
      #if ${ON}
        float away_ = length(vViewPosition), close_ = 1.0 - smoothstep(9.0, 30.0, away_), grains = 1.0 - smoothstep(2.0, 9.0, away_);
        // Waves smooth the sand they reach.
        float loose = isSand * (1.0 - damp) * close_;
        if (loose > 0.0) {
          const float E = 0.012;
          float h = sandHigh(p, grains);
          tiltSand = vec3(h - sandHigh(p + vec2(E, 0.0), grains), 0.0, h - sandHigh(p + vec2(0.0, E), grains)) / E * loose;
          diffuseColor.rgb *= 1.0 + loose * clamp(h * 11.0, -0.24, 0.08);
        }
        if (isSand > 0.0) {
          vec2 bit = floor(p * 46.0); float pick_ = hash(bit + 3.0), show = isSand * grains;
          // Crushed shell, dark grains, and here and there a whole one.
          diffuseColor.rgb *= 1.0 + show * ((hash(floor(p * 210.0)) - 0.5) * 0.2 + (pick_ > 0.985 ? 0.28 : pick_ < 0.012 ? -0.45 : 0.0));
        }
        if (high < 0.1) {
          vec2 q = p * 1.5 + vec2(noise(p * 0.9 + time * 0.23), noise(p.yx * 0.9 - time * 0.19)) * 2.2;
          float net = pow(1.0 - abs(sin(q.x + sin(q.y * 1.3 + time * 0.5)) * sin(q.y + sin(q.x * 1.1 - time * 0.4))), 5.0);
          diffuseColor.rgb *= 1.0 + (net * 0.75 - 0.12) * smoothstep(0.1, -0.25, high) * smoothstep(-3.5, -0.8, high) * close_;
        }
      #endif`)
    .replace('float roughnessFactor = mix(0.95, mix(0.3, 0.42, isSand), wet);', `float roughnessFactor = mix(0.95, mix(0.3, 0.42, isSand), wet);
      #if ${ON}
        // A film of water stays on the sand just above the sea.
        roughnessFactor = mix(roughnessFactor, 0.14, isSand * (1.0 - smoothstep(0.12, 0.34, high + (broad - 0.5) * 0.12)));
      #endif`)
    .replace('normal = normalize(normal + (viewMatrix * vec4(rough, 0.0)).xyz);', `
      #if ${ON}
        rough *= 1.0 - 0.6 * isSand * close_;
        rough += tiltSand * 0.85;
      #endif
      normal = normalize(normal + (viewMatrix * vec4(rough, 0.0)).xyz);`)
    .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      #if ${ON}
        vec4 here = bounce(vPlace, inverseTransformDirection(normal, viewMatrix));
        irradiance = mix(irradiance, here.rgb * PI, here.w);
      #endif`)
}

/** Buildings, rocks and people show up in water, and foam close by breaks into bubbles. */
export function water(shader: Shader) {
  Object.assign(shader.uniforms, PICTURE)
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWater;').replace('#include <project_vertex>', '#include <project_vertex>\nvWater = (modelMatrix * vec4(transformed, 1.0)).xyz;')
  shader.fragmentShader = shader.fragmentShader.replace('void main() {', `varying vec3 vWater;\n#if ${ON}\n${SCREEN}\n#endif\nvoid main() {`)
    .replace('foam = clamp(foam, 0.0, 1.0);', `foam = clamp(foam, 0.0, 1.0);
      #if ${ON}
        float near_ = 1.0 - smoothstep(10.0, 45.0, far);
        if (near_ > 0.0) {
          // Small wind ripples between the big ones.
          vec2 e = texture2D(small, p * 0.41 + time * vec2(0.05, -0.034)).rg - 0.5, g = texture2D(small, p.yx * 0.93 + time * vec2(-0.07, 0.06)).rg - 0.5;
          slope += (e * 0.26 + g.yx * 0.16) * near_ * (1.0 - foam);
          vec2 q = p + slope * 0.5;
          float holes = abs(noise(q * 3.3 + time * 0.12) - 0.5) + abs(noise(q * 8.7 - time * 0.1) - 0.5) * 0.7, bubbles = noise(q * 31.0) * 0.6 + noise(q * 67.0) * 0.4;
          float torn = foam * smoothstep(0.42, 0.12, holes - foam * 0.3) * (0.72 + 0.42 * bubbles);
          foam = clamp(mix(foam, torn, near_), 0.0, 1.0);
        }
      #endif`)
    .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      #if ${ON}
        if (roughnessFactor < 0.4 && length(vViewPosition) < 160.0) {
          vec3 way = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
          // A ripple can lean so far that its reflection points down into the sea.
          way = normalize(vec3(way.x, max(way.y, 0.03), way.z));
          vec4 seen = onScreen(vWater + vec3(0.0, 0.06, 0.0), way);
          radiance = mix(radiance, seen.rgb, seen.w * (1.0 - smoothstep(0.2, 0.4, roughnessFactor)));
        }
      #endif`)
}
