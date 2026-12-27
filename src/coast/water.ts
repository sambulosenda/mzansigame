/** The Atlantic below the road: deep blue, turquoise over sand, white round the rocks, with the sky and the sun lying on it. */
import { BufferAttribute, BufferGeometry, Color, ShaderMaterial, Sphere, Vector3 } from 'three'
import { SKY, WIND } from '../city/daylight'
import { AIR } from '../mountain/view'
import { NOISE } from '../mountain/stone'
import { ripples } from '../seapoint/sea'
import { COAST_PICTURE } from '../shared/coast'
import { vec4Of } from './land'
import type { Pictures } from './load'

/** Rings that widen towards the horizon, so the earth can curve away under them. */
export function seaGeometry() {
  const around = 96, rings = 44, pos: number[] = [0, 0, 0], idx: number[] = []
  for (let r = 0; r < rings; r++) for (let k = 0; k < around; k++) { const far = 300 * 1.1535 ** r, a = (k / around) * Math.PI * 2; pos.push(Math.cos(a) * far, 0, Math.sin(a) * far) }
  const id = (r: number, k: number) => 1 + r * around + (k % around)
  for (let k = 0; k < around; k++) idx.push(0, id(0, k + 1), id(0, k))
  for (let r = 0; r + 1 < rings; r++) for (let k = 0; k < around; k++) idx.push(id(r, k), id(r, k + 1), id(r + 1, k), id(r, k + 1), id(r + 1, k + 1), id(r + 1, k))
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx)
  g.boundingSphere = new Sphere(new Vector3(), 1e6)
  return g
}

export function seaMaterial(pics: Pictures) {
  const small = ripples()
  const m = new ShaderMaterial({
    fog: false,
    uniforms: { shore: { value: pics.shore }, small: { value: small }, time: WIND.time, wind: WIND.strength, hazeTone: SKY.haze, duskTone: SKY.dusk, sunWay2: SKY.sun, tint: SKY.tint, soft: SKY.soft, /** Colour and strength of the light, sun or moon, and where it comes from. */ light: { value: new Color() }, from: { value: new Vector3(0, 1, 0) } },
    vertexShader: `varying vec3 vPlace;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vPlace = w.xyz; vec2 off = w.xz - cameraPosition.xz; w.y -= dot(off, off) / 1.478e7; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D shore, small; uniform float time, wind, soft; uniform vec3 tint, light, from; varying vec3 vPlace;
      ${NOISE}
      ${AIR}
      float roller(float away, vec2 p, float span) { float bend = (noise(p * 0.009) - 0.5) * 1.9, k = away / span + time * 0.085 + bend, c = 0.5 + 0.5 * cos(6.2832 * k + 0.7 * sin(6.2832 * k)); return pow(c, 5.0) * smoothstep(0.3, 0.62, noise(vec2(floor(k + 0.5) * 3.7 + p.x * 0.011, p.y * 0.011))); }
      void main() {
        vec2 p = vPlace.xz, u = (p - ${vec4Of(COAST_PICTURE)}.xy) / ${vec4Of(COAST_PICTURE)}.zw, edge = min(u, 1.0 - u);
        vec3 eye = cameraPosition - vPlace; float far = length(eye), flat_ = smoothstep(150.0, 4000.0, far); vec3 v = eye / far;
        float away = 1600.0;
        if (min(edge.x, edge.y) > 0.0) { float s = texture2D(shore, u).r; away = mix(1600.0, s * s * 1600.0, smoothstep(0.0, 0.02, min(edge.x, edge.y))); }
        vec2 a = texture2D(small, p * 0.043 + time * vec2(0.012, 0.009)).rg - 0.5, b = texture2D(small, p.yx * 0.13 + time * vec2(-0.021, 0.026)).rg - 0.5, c = texture2D(small, p * 0.0081 - time * vec2(0.0026, 0.0017)).rg - 0.5, e = texture2D(small, p.yx * 0.0017 + time * 0.0006).rg - 0.5;
        vec2 slope = (a * 0.42 * (1.0 - 0.8 * flat_) + b.yx * 0.3 * (1.0 - flat_) + c * 0.5 + e * 0.22) * (0.5 + 0.8 * wind) * mix(1.0, 0.3, smoothstep(800.0, 12000.0, far));
        // Long swell out of the south-west.
        float swell = sin(dot(p, vec2(0.055, -0.041)) + time * 0.55 + noise(p * 0.004) * 6.0);
        slope += vec2(0.8, -0.6) * swell * 0.035 * (1.0 - smoothstep(700.0, 5000.0, far));
        vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));

        float broad = noise(p * 0.0016 + 3.0), patches = layered(p * 0.012 + 9.0), lace = noise(p * 0.21 + slope * 3.0 + time * 0.05) * 0.5 + noise(p * 0.63 - time * 0.07) * 0.3 + noise(p * 1.9 + time * 0.1) * 0.2;
        vec3 deep = mix(vec3(0.006, 0.038, 0.075), vec3(0.009, 0.058, 0.094), broad), pale = vec3(0.03, 0.2, 0.215);
        vec3 water = mix(pale, deep, smoothstep(4.0, 150.0, away + (patches - 0.5) * 90.0));
        water = mix(water, vec3(0.012, 0.035, 0.03), smoothstep(0.55, 0.7, patches) * smoothstep(12.0, 40.0, away) * (1.0 - smoothstep(90.0, 190.0, away)) * 0.7);
        // Breakers come in over the last hundred metres. Against the rocks the water never stops being white.
        float surf = smoothstep(3.0, 14.0, away) * (1.0 - smoothstep(55.0, 125.0, away + (broad - 0.5) * 60.0)), crest = roller(away, p, 36.0), trail = roller(away - 6.0, p, 36.0) + 0.6 * roller(away - 14.0, p, 36.0), pulse = 0.5 + 0.5 * sin(time * 0.55 + noise(p * 0.03) * 11.0);
        float foam = smoothstep(0.42, 0.8, crest * surf * 1.2 + lace * 0.22) + smoothstep(0.62, 0.98, trail * surf * 0.62 + lace * 0.7) * 0.8;
        foam += smoothstep(0.5, 0.86, (1.0 - smoothstep(0.0, 11.0 + 10.0 * pulse, away)) * 0.72 + lace * 0.55);
        foam += smoothstep(0.8, 0.93, noise(p * vec2(0.05, 0.11) + time * 0.12) * 0.75 + lace * 0.3) * smoothstep(0.35, 0.9, wind) * 0.6 * (1.0 - flat_);
        foam = clamp(foam, 0.0, 1.0);

        float up = max(from.y, 0.0), fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0) * mix(1.0, 0.62, flat_);
        vec3 r = reflect(-v, n); r.y = abs(r.y);
        float toward = max(dot(normalize(r.xz + 1e-4), normalize(sunWay2.xz + 1e-4)), 0.0);
        vec3 sky = mix(hazeTone, vec3(0.2, 0.36, 0.66) * tint, smoothstep(0.0, 0.42, r.y)) + duskTone * (0.18 + 0.82 * pow(toward, 3.0)) * exp(-r.y * 5.0);
        vec3 day = light * (0.25 + 0.75 * up) * 0.32 + vec3(0.62, 0.78, 1.0) * tint * soft * 0.75;
        vec3 col = mix(water * day * 1.15, vec3(0.8, 0.85, 0.88) * day * 0.62, foam * (0.6 + 0.4 * lace));
        col = mix(col, sky, fres * (1.0 - foam * 0.8));
        // The path of the sun. Waves too far off to see one by one still spread it.
        vec3 h = normalize(v + from); float sharp = mix(420.0, 90.0, flat_), spec = pow(max(dot(n, h), 0.0), sharp) * (sharp + 8.0) / 25.0;
        col += light * spec * (0.02 + 0.98 * pow(1.0 - max(dot(v, h), 0.0), 5.0)) * (1.0 - foam) * 0.5;
        gl_FragColor = vec4(through(col, far, 1.0), 1.0);
      }`,
  })
  m.addEventListener('dispose', () => small.dispose())
  return m
}
