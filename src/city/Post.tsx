import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import {
  DepthTexture, FloatType, HalfFloatType, LinearFilter, Matrix4, NearestFilter, NoToneMapping, PerspectiveCamera, ShaderMaterial, UnsignedByteType, Vector2, WebGLRenderTarget,
} from 'three'
import { SKY } from './daylight'
import { lens } from '../store'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

export const VERTEX = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'

/** Soft contact shadow in corners, under sills and beneath cars, worked out from the depth picture. */
export const CREASES = /* glsl */ `
  uniform sampler2D depth; uniform mat4 back; uniform vec2 pixel; uniform float reach; varying vec2 at;
  vec3 place(vec2 p) { vec4 v = back * vec4(vec3(p, texture2D(depth, p).r) * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
  void main() {
    vec3 c = place(at);
    if (-c.z > 160.0) { gl_FragColor = vec4(1.0); return; }
    vec3 r = place(at + vec2(pixel.x, 0.0)), l = place(at - vec2(pixel.x, 0.0)), u = place(at + vec2(0.0, pixel.y)), d = place(at - vec2(0.0, pixel.y));
    vec3 dx = abs(r.z - c.z) < abs(l.z - c.z) ? r - c : c - l, dy = abs(u.z - c.z) < abs(d.z - c.z) ? u - c : c - d;
    vec3 n = normalize(cross(dx, dy));
    float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
    float dark = 0.0;
    for (int i = 0; i < 14; i++) {
      float k = (float(i) + 0.5) / 14.0, a = spin + float(i) * 2.399963;
      float size = reach / -c.z * k;
      vec3 v = place(at + vec2(cos(a) * pixel.x / pixel.y, sin(a)) * size) - c;
      float far = dot(v, v);
      dark += max(0.0, dot(v, n) - 0.012 * -c.z * 0.15 - 0.02) / (far + 0.03) * (1.0 - smoothstep(0.6, 5.0, far));
    }
    float open = clamp(1.0 - dark / 14.0 * 1.25, 0.0, 1.0);
    gl_FragColor = vec4(mix(open, 1.0, smoothstep(90.0, 160.0, -c.z)), -c.z / 200.0, 0.0, 1.0);
  }`

const BRIGHT = /* glsl */ `
  uniform sampler2D picture; uniform vec2 pixel; uniform vec2 way; uniform float first; varying vec2 at;
  void main() {
    vec3 sum = vec3(0.0); float all = 0.0;
    for (int i = -6; i <= 6; i++) {
      float w = exp(-float(i * i) / 14.0);
      vec3 c = min(texture2D(picture, at + way * pixel * float(i)).rgb, 12.0);
      if (first > 0.5) c = max(c - 1.6, 0.0);
      sum += c * w; all += w;
    }
    gl_FragColor = vec4(sum / all, 1.0);
  }`

const FINISH = /* glsl */ `
  uniform sampler2D picture, creases, bloom; uniform vec2 pixel; uniform float exposure, lamps; varying vec2 at;
  vec3 aces(vec3 c) {
    const mat3 a = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
    const mat3 b = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
    c = a * c;
    c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
    return clamp(b * c, 0.0, 1.0);
  }
  void main() {
    vec3 c = texture2D(picture, at).rgb;
    // Four-by-four blur removes the sampling pattern without crossing edges.
    vec2 here = texture2D(creases, at).rg; float ao = 0.0, all = 0.0;
    for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) {
      vec2 s = texture2D(creases, at + (vec2(x, y) + 0.5) * pixel * 2.0).rg;
      float w = 1.0 / (0.002 + abs(s.g - here.g));
      ao += s.r * w; all += w;
    }
    ao /= all;
    float light = dot(c, vec3(0.3, 0.6, 0.1));
    // Sunlit surfaces keep more of their light than shaded ones.
    c *= mix(ao, mix(1.0, ao, 0.45), smoothstep(0.35, 1.4, light));
    c += texture2D(bloom, at).rgb * 0.09;
    // Shade is filled a little by day, and sunlit things lean to gold while shade leans to blue. The high-quality look does the same.
    c *= 1.0 + 0.45 * (1.0 - lamps) * (1.0 - smoothstep(0.02, 0.42, light));
    c = aces(c * exposure);
    float g = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(g), c, 1.12) * mix(vec3(0.965, 0.995, 1.05), vec3(1.022, 1.0, 0.968), smoothstep(0.03, 0.35, g));
    vec2 v = at - 0.5;
    c *= 1.0 - dot(v, v) * 0.28;
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
    gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  }`

/** The most dots in a photo. More could be too much for a cheap phone's memory. */
export const PHOTO = { phone: 1.5e6, computer: 3.2e6 }

/** Draws the scene, then adds contact shadow, glow from bright spots and film-like contrast. */
export function Post({ phone }: { phone: boolean }) {
  const { gl, scene, camera, size, viewport } = useThree()
  const kit = useMemo(() => {
    const target = (type: typeof HalfFloatType | typeof UnsignedByteType, samples = 0) => new WebGLRenderTarget(4, 4, { type, samples, minFilter: LinearFilter, magFilter: LinearFilter })
    const scenePicture = target(HalfFloatType, 4)
    scenePicture.depthTexture = new DepthTexture(4, 4, FloatType)
    scenePicture.depthTexture.minFilter = scenePicture.depthTexture.magFilter = NearestFilter
    const quad = (fragmentShader: string, uniforms: ShaderMaterial['uniforms']) => new FullScreenQuad(new ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false }))
    const creases = target(HalfFloatType), a = target(HalfFloatType), b = target(HalfFloatType)
    return {
      scenePicture, creases, a, b,
      crease: quad(CREASES, { depth: { value: scenePicture.depthTexture }, back: { value: new Matrix4() }, pixel: { value: new Vector2() }, reach: { value: 0.5 } }),
      glow: quad(BRIGHT, { picture: { value: null }, pixel: { value: new Vector2() }, way: { value: new Vector2(1, 0) }, first: { value: 1 } }),
      finish: quad(FINISH, { picture: { value: scenePicture.texture }, creases: { value: creases.texture }, bloom: { value: b.texture }, pixel: { value: new Vector2() }, exposure: SKY.exposure, lamps: SKY.lamps }),
    }
  }, [])
  useEffect(() => () => {
    for (const t of [kit.scenePicture, kit.creases, kit.a, kit.b]) t.dispose()
    for (const q of [kit.crease, kit.glow, kit.finish]) { q.material.dispose(); q.dispose() }
  }, [kit])
  const fit = (dpr: number) => {
    const w = Math.max(1, Math.floor(size.width * dpr)), h = Math.max(1, Math.floor(size.height * dpr))
    kit.scenePicture.setSize(w, h)
    const half = phone ? 3 : 2
    kit.creases.setSize(Math.ceil(w / half), Math.ceil(h / half))
    for (const t of [kit.a, kit.b]) t.setSize(Math.ceil(w / 6), Math.ceil(h / 6))
    const set = (q: FullScreenQuad, x: number, y: number) => (q.material as ShaderMaterial).uniforms.pixel.value.set(1 / x, 1 / y)
    set(kit.crease, w / half, h / half)
    set(kit.glow, w / 6, h / 6)
    set(kit.finish, w, h)
  }
  useEffect(() => {
    gl.toneMapping = NoToneMapping
    fit(viewport.dpr)
  }, [gl, kit, size, viewport.dpr, phone])
  const render = () => {
    const draw = (q: FullScreenQuad, to: WebGLRenderTarget | null) => { gl.setRenderTarget(to); q.render(gl) }
    const of = (q: FullScreenQuad) => (q.material as ShaderMaterial).uniforms
    gl.info.autoReset = false
    gl.info.reset()
    gl.setRenderTarget(kit.scenePicture)
    gl.render(scene, camera)
    of(kit.crease).back.value.copy((camera as PerspectiveCamera).projectionMatrixInverse)
    // About 0.9 m around each point, whatever the field of view.
    of(kit.crease).reach.value = 0.9 * (camera as PerspectiveCamera).projectionMatrix.elements[5] * 0.5
    draw(kit.crease, kit.creases)
    const g = of(kit.glow)
    g.picture.value = kit.scenePicture.texture; g.first.value = 1; g.way.value.set(1, 0)
    draw(kit.glow, kit.a)
    g.picture.value = kit.a.texture; g.first.value = 0; g.way.value.set(0, 1)
    draw(kit.glow, kit.b)
    draw(kit.finish, null)
  }
  useFrame(() => {
    const { take } = lens
    if (take) {
      // One frame drawn sharper than the screen, copied before the browser clears it.
      lens.take = null
      const dpr = gl.getPixelRatio()
      const sharp = Math.max(dpr, Math.min(3, Math.sqrt((phone ? PHOTO.phone : PHOTO.computer) / (size.width * size.height))))
      gl.setPixelRatio(sharp)
      fit(sharp)
      render()
      const picture = document.createElement('canvas')
      picture.width = gl.domElement.width
      picture.height = gl.domElement.height
      picture.getContext('2d')!.drawImage(gl.domElement, 0, 0)
      gl.setPixelRatio(dpr)
      fit(viewport.dpr)
      take(picture)
    }
    render()
  }, 1)
  return null
}
