/** Draws the scene for the high-quality look, and keeps the last picture so glass and wet tar can reflect it. */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { DepthTexture, FloatType, HalfFloatType, LinearFilter, Matrix4, NearestFilter, NoToneMapping, PerspectiveCamera, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget } from 'three'
import type { DirectionalLight } from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { SKY } from '../city/daylight'
import { CREASES, PHOTO, VERTEX } from '../city/Post'
import { lens } from '../store'
import { AIR, DOWN, FINISH, PUPIL, TURNS, UP } from './air'
import { FINE, blank } from './state'
import { tier } from '../pace'

const LEVELS = 6

export function Finish() {
  const { gl, scene, camera, size, viewport } = useThree()
  const kit = useMemo(() => {
    const target = (depth = false) => new WebGLRenderTarget(4, 4, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: depth })
    // Two pictures take turns: one is drawn while the other is looked at.
    const pictures = [0, 1].map(() => {
      const t = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4, minFilter: LinearFilter, magFilter: LinearFilter })
      t.depthTexture = new DepthTexture(4, 4, FloatType)
      t.depthTexture.minFilter = t.depthTexture.magFilter = NearestFilter
      return t
    })
    const quad = (fragmentShader: string, uniforms: ShaderMaterial['uniforms'], add = false) => new FullScreenQuad(new ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...(add && { transparent: true, opacity: 1, blending: 2, premultipliedAlpha: false }) }))
    const creases = target(), air = target(), chain = Array.from({ length: LEVELS }, () => target()), pupils = [0, 1].map(() => { const t = target(); t.setSize(1, 1); return t })
    return {
      pictures, creases, air, chain, pupils, turn: 0, frames: 0, at: new Vector3(),
      crease: quad(CREASES.replace(/fract\(52\.9829189[^;]*;/, `${TURNS} * 6.2831853;`), { depth: { value: null }, back: { value: new Matrix4() }, pixel: { value: new Vector2() }, reach: { value: 0.5 } }),
      haze: quad(AIR, { depth: { value: null }, shade: { value: null }, back: { value: new Matrix4() }, toWorld: { value: new Matrix4() }, toShade: { value: new Matrix4() }, sun: { value: new Vector3() }, light: { value: new Vector3() }, haze: SKY.haze, thick: { value: 0.0008 } }),
      down: quad(DOWN, { picture: { value: null }, pixel: { value: new Vector2() }, first: { value: 0 } }),
      up: quad(UP, { picture: { value: null }, pixel: { value: new Vector2() } }, true),
      pupil: quad(PUPIL, { picture: { value: null }, was: { value: null }, ease: { value: 1 } }),
      finish: quad(FINISH, { picture: { value: null }, creases: { value: creases.texture }, bloom: { value: chain[0].texture }, air: { value: air.texture }, pupil: { value: null }, pixel: { value: new Vector2() }, exposure: SKY.exposure, lamps: SKY.lamps, glow: { value: 0.035 }, airOn: { value: 1 } }),
    }
  }, [])
  useEffect(() => () => {
    FINE.beforeOn.value = 0
    FINE.before.value = FINE.beforeDepth.value = blank
    for (const t of [...kit.pictures, kit.creases, kit.air, ...kit.chain, ...kit.pupils]) { t.depthTexture?.dispose(); t.dispose() }
    for (const q of [kit.crease, kit.haze, kit.down, kit.up, kit.pupil, kit.finish]) { q.material.dispose(); q.dispose() }
  }, [kit])
  const of = (q: FullScreenQuad) => (q.material as ShaderMaterial).uniforms
  const fit = (dpr: number) => {
    const w = Math.max(1, Math.floor(size.width * dpr)), h = Math.max(1, Math.floor(size.height * dpr))
    for (const t of kit.pictures) {
      t.setSize(w, h)
      Object.assign(t.depthTexture!.image, { width: w, height: h })
      t.depthTexture!.needsUpdate = true
    }
    for (const t of [kit.creases, kit.air]) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
    kit.chain.forEach((t, i) => t.setSize(Math.max(1, Math.ceil(w / 2 ** (i + 1))), Math.max(1, Math.ceil(h / 2 ** (i + 1)))))
    of(kit.crease).pixel.value.set(2 / w, 2 / h)
    of(kit.finish).pixel.value.set(1 / w, 1 / h)
    FINE.beforeOn.value = 0
  }
  useEffect(() => { gl.toneMapping = NoToneMapping; fit(viewport.dpr) }, [gl, kit, size, viewport.dpr])

  const render = (dt: number) => {
    const draw = (q: FullScreenQuad, to: WebGLRenderTarget | null) => { gl.setRenderTarget(to); q.render(gl) }
    const eye = camera as PerspectiveCamera, picture = kit.pictures[kit.turn], sun = scene.getObjectByName('sun') as DirectionalLight | undefined
    gl.info.autoReset = false
    gl.info.reset()
    gl.setRenderTarget(picture)
    gl.render(scene, camera)
    // From here on, this is the picture the next one can look back at.
    FINE.before.value = picture.texture
    FINE.beforeDepth.value = picture.depthTexture!
    FINE.beforeView.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)
    FINE.beforeOn.value = 0
    kit.turn ^= 1
    // After a jump the eye starts afresh too.
    if (kit.at.distanceTo(eye.position) > 70) kit.frames = 0
    kit.at.copy(eye.position)

    const c = of(kit.crease), a = of(kit.haze), f = of(kit.finish), d = of(kit.down), u = of(kit.up), p = of(kit.pupil)
    c.depth.value = a.depth.value = picture.depthTexture
    c.back.value.copy(eye.projectionMatrixInverse)
    c.reach.value = 0.9 * eye.projectionMatrix.elements[5] * 0.5
    draw(kit.crease, kit.creases)
    const shade = sun?.shadow.map?.depthTexture
    f.airOn.value = shade && tier.level > 1 ? 1 : 0
    if (sun && shade && f.airOn.value) {
      a.shade.value = shade
      a.back.value.copy(eye.projectionMatrixInverse)
      a.toWorld.value.copy(eye.matrixWorld)
      a.toShade.value.copy(sun.shadow.matrix)
      a.sun.value.copy(sun.position).sub(sun.target.position).normalize()
      a.light.value.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(sun.intensity * 0.2)
      draw(kit.haze, kit.air)
    }
    // Shrink the picture step by step, then add the sizes back together.
    let from = picture
    kit.chain.forEach((to, i) => {
      d.picture.value = from.texture; d.pixel.value.set(1 / from.width, 1 / from.height); d.first.value = i === 0 ? 1 : 0
      draw(kit.down, to)
      from = to
    })
    const auto = gl.autoClear
    gl.autoClear = false
    for (let i = LEVELS - 1; i > 0; i--) {
      u.picture.value = kit.chain[i].texture; u.pixel.value.set(1 / kit.chain[i].width, 1 / kit.chain[i].height)
      draw(kit.up, kit.chain[i - 1])
    }
    gl.autoClear = auto
    p.picture.value = picture.texture; p.was.value = kit.pupils[kit.frames % 2].texture; p.ease.value = kit.frames++ < 8 ? 1 : 1 - Math.exp(-dt * 1.4)
    draw(kit.pupil, kit.pupils[kit.frames % 2])
    f.pupil.value = kit.pupils[kit.frames % 2].texture
    f.picture.value = picture.texture
    draw(kit.finish, null)
  }
  useFrame((_, dt) => {
    // Only the player's own view looks back. The pictures taken for reflections come from other places.
    const look = () => { FINE.beforeOn.value = kit.frames > 1 && tier.level > 1 ? 1 : 0 }
    const { take } = lens
    if (take) {
      lens.take = null
      const dpr = gl.getPixelRatio(), sharp = Math.max(dpr, Math.min(3, Math.sqrt(PHOTO.computer / (size.width * size.height))))
      gl.setPixelRatio(sharp); fit(sharp)
      render(dt); look(); render(dt)
      const picture = document.createElement('canvas')
      picture.width = gl.domElement.width; picture.height = gl.domElement.height
      picture.getContext('2d')!.drawImage(gl.domElement, 0, 0)
      gl.setPixelRatio(dpr); fit(viewport.dpr)
      take(picture)
      render(dt)
      return
    }
    look()
    render(dt)
  }, 1)
  return null
}
