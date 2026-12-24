/** Two more shadows for the sun: a sharp one round the player, and one drawn every frame for people and cars. */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DynamicDrawUsage, InstancedMesh, Mesh, MeshBasicMaterial, MeshDepthMaterial, PerspectiveCamera, PlaneGeometry, Scene, Vector2, Vector3, WebGLRenderTarget } from 'three'
import type { DirectionalLight, Material, MeshStandardMaterial } from 'three'
import { GAIT } from '../city/gait'
import { PATCH } from '../city/finish'
import type { Walk } from '../city/materials'
import { player } from '../store'

/** Half the width each shadow covers, in metres, and its sharpness in dots. */
const CLOSE = 30, MOVING = 26
/** The layer things that move are put on for their own shadow. */
const MOVES = 3

const made = new WeakMap<Material, MeshDepthMaterial>()
/** Draws a walking body's shadow in the same pose as the body. */
function posed(material: Material) {
  const had = made.get(material)
  if (had) return had
  const walk = material.userData.walk as Walk, each = walk === 'each', depth = new MeshDepthMaterial()
  depth.onBeforeCompile = (shader) => {
    if (!each) Object.assign(shader.uniforms, { walkPhase: walk.phase, walkSwing: walk.swing, walkSpeed: walk.speed, walkWave: walk.wave ?? { value: new Vector2() }, walkSink: walk.sink ?? { value: 0 } })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 limb;\n${each ? 'attribute vec4 gait;' : 'uniform float walkPhase, walkSwing, walkSpeed, walkSink; uniform vec2 walkWave;'}\n${GAIT}`)
      .replace('#include <begin_vertex>', `vec3 transformed = position, facing = normal; pose(transformed, facing, limb, ${each ? 'gait.x, gait.y, gait.z, vec3(0.0)' : 'walkPhase, walkSwing, walkSpeed, vec3(walkWave, walkSink)'});`)
  }
  depth.customProgramCacheKey = () => (each ? 'walkers-shadow' : 'walker-shadow')
  made.set(material, depth)
  return depth
}

export function Suns() {
  const { gl, scene } = useThree()
  const near = useRef<DirectionalLight>(null), moving = useRef<DirectionalLight>(null)
  const kit = useMemo(() => {
    const eye = new PerspectiveCamera()
    eye.layers.set(MOVES)
    // Three can only draw a shadow while it is drawing something else, so this draws a speck nobody sees.
    const stage = new Scene(), dot = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial()), speck = new WebGLRenderTarget(1, 1)
    dot.layers.set(MOVES)
    dot.frustumCulled = false
    stage.add(dot)
    dot.onBeforeRender = () => kit.draw()
    const kit = { draw: () => {}, stage, speck, eye, movers: [] as Mesh[], look: 0, at: new Vector3(Infinity), sun: new Vector3(), way: new Vector3(), x: new Vector3(), y: new Vector3(), aim: new Vector3() }
    return kit
  }, [])
  useEffect(() => {
    const was = PATCH.value, sun = scene.getObjectByName('sun') as DirectionalLight | undefined
    // With real shadows, people need only a hint of shade at their feet.
    PATCH.value = 0.3
    if (sun) sun.shadow.autoUpdate = false
    for (const l of [near.current, moving.current]) if (l) l.shadow.autoUpdate = false
    return () => { PATCH.value = was; if (sun) sun.shadow.autoUpdate = true; gl.shadowMap.needsUpdate = true }
  }, [gl, scene])
  /** Points a light the sun's way, moved in whole dots so its shadow's edges don't crawl. */
  const point = (l: DirectionalLight, half: number, ahead: number) => {
    const { way, x, y, aim } = kit, dot = (half * 2) / l.shadow.mapSize.x
    x.set(0, 1, 0).cross(way).normalize(); y.crossVectors(way, x)
    aim.set(player.x + Math.sin(player.facing) * ahead, player.y, player.z - Math.cos(player.facing) * ahead)
    const a = Math.round(aim.dot(x) / dot) * dot, b = Math.round(aim.dot(y) / dot) * dot, c = aim.dot(way)
    l.target.position.set(0, 0, 0).addScaledVector(x, a).addScaledVector(y, b).addScaledVector(way, c)
    l.position.copy(l.target.position).addScaledVector(way, 150)
    l.target.updateMatrixWorld(); l.updateMatrixWorld()
  }
  useFrame(() => {
    const sun = scene.getObjectByName('sun') as DirectionalLight | undefined, n = near.current, m = moving.current
    if (!sun || !n || !m) return
    kit.way.copy(sun.position).sub(sun.target.position).normalize()
    const walked = Math.hypot(player.x - kit.at.x, player.z - kit.at.z) > 4, turned = kit.sun.distanceTo(kit.way) > 0.004, asked = gl.shadowMap.needsUpdate
    if (asked) sun.shadow.needsUpdate = true
    if (walked || turned || asked) {
      point(n, CLOSE, 9)
      kit.at.set(player.x, 0, player.z); kit.sun.copy(kit.way)
      n.shadow.needsUpdate = gl.shadowMap.needsUpdate = true
    }
    // Anything whose places are rewritten every frame, or that has legs, moves.
    if (kit.look-- <= 0) {
      kit.look = 90
      kit.movers = []
      scene.traverse((o) => {
        if (!(o instanceof InstancedMesh)) return
        const material = o.material as MeshStandardMaterial, legs = !!o.geometry.attributes.limb
        if (!material.isMeshStandardMaterial || !(legs || o.instanceMatrix.usage === DynamicDrawUsage)) return
        o.layers.enable(MOVES)
        if (legs) o.customDepthMaterial = posed(material)
        kit.movers.push(o)
      })
    }
    point(m, MOVING, 8)
    // Drawn on its own, so the still street isn't drawn again.
    const { needsUpdate } = gl.shadowMap
    for (const o of kit.movers) o.castShadow = true
    m.shadow.needsUpdate = gl.shadowMap.needsUpdate = true
    kit.draw = () => gl.shadowMap.render([m], scene, kit.eye)
    const was = gl.getRenderTarget()
    gl.setRenderTarget(kit.speck)
    gl.render(kit.stage, kit.eye)
    gl.setRenderTarget(was)
    for (const o of kit.movers) o.castShadow = false
    gl.shadowMap.needsUpdate = needsUpdate
  }, -0.1)
  const box = (half: number, size: number) => ({
    'shadow-mapSize': [size, size] as [number, number], 'shadow-camera-left': -half, 'shadow-camera-right': half, 'shadow-camera-top': half, 'shadow-camera-bottom': -half, 'shadow-camera-near': 20, 'shadow-camera-far': 260,
  })
  return (
    <>
      <directionalLight ref={near} castShadow intensity={0} shadow-bias={-0.0002} shadow-normalBias={0.02} shadow-radius={2.6} {...box(CLOSE, 4096)} />
      <directionalLight ref={moving} castShadow intensity={0} shadow-bias={-0.0006} shadow-normalBias={0.015} shadow-radius={2.2} {...box(MOVING, 2048)} />
    </>
  )
}
