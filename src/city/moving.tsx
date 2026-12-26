/** Helpers for people and vehicles, which are drawn many times from one shape. */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { RefObject } from 'react'
import { BufferAttribute, Matrix4, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from 'three'
import type { InstancedMesh } from 'three'
import { PATCH } from './finish'
import type { Ground } from './ground'

const UP = new Vector3(0, 1, 0)

/** Soft dark patch under things that move, since the sun's own shadows are only redrawn now and then. */
export const patch = new ShaderMaterial({
  uniforms: { dark: PATCH },
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12,
  vertexShader: 'varying vec2 at; void main() { at = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform float dark; varying vec2 at; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, (1.0 - smoothstep(0.12, 0.5, length(at))) * dark); }',
})
export function Patches({ of, count, size, lift }: { of: RefObject<InstancedMesh | null>; count: number; size: [number, number]; /** Metres they are off the ground, where the patch stays. */ lift?: () => number }) {
  const ref = useRef<InstancedMesh>(null)
  const geometry = useMemo(() => new PlaneGeometry(...size).rotateX(-Math.PI / 2).translate(0, 0.015, 0), [size[0], size[1]])
  // Shares the owner's positions, so the two never drift apart, and is seen by the same cameras.
  useEffect(() => { if (ref.current && of.current) { ref.current.instanceMatrix = of.current.instanceMatrix; ref.current.layers.mask = of.current.layers.mask } }, [of])
  useFrame(() => { if (ref.current && of.current) { ref.current.count = of.current.count; ref.current.visible = of.current.visible; if (lift) ref.current.position.y = -lift() } })
  return <instancedMesh ref={ref} args={[geometry, patch, count]} frustumCulled={false} />
}

export const place = (m: Matrix4, x: number, y: number, z: number, dx: number, dz: number, scale = 1) =>
  m.compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(UP, Math.atan2(-dz, dx)), new Vector3(scale, scale, scale))

/**
 * The shade under a car or taxi: a dark patch the shape of the vehicle, nearly black underneath and soft at the rim.
 * Sunlight alone leaves nothing there when the street is in the shade, and then a vehicle looks as if it floats.
 */
export function shadeGeometry(long: number, wide: number) {
  const g = new PlaneGeometry(long + RIM * 2, wide + RIM * 2).rotateX(-Math.PI / 2).translate(0, 0.03, 0)
  // Half the size of the vehicle, for the shader.
  const p = g.attributes.position, half = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) half.set([long / 2, wide / 2], i * 2)
  return g.setAttribute('half2', new BufferAttribute(half, 2))
}
const RIM = 0.4
export const shade = new ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12,
  vertexShader: 'attribute vec2 half2; varying vec2 at, size; void main() { at = position.xz; size = half2; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 at, size; void main() {
    vec2 q = abs(at) - size + 0.35;
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.35;
    gl_FragColor = vec4(0.0, 0.0, 0.0, 0.86 * (1.0 - smoothstep(-0.3, ${RIM.toFixed(2)}, d)));
  }`,
})

/** Where a vehicle's wheels touch, from the middle: axles along it, tyres across it. */
export type Stance = { front: number; back: number; out: number }
/** Stands a vehicle on the road at [x, z], leaning with the street so that all its wheels touch. */
export function stand(m: Matrix4, ground: Pick<Ground, 'heightAt'>, x: number, z: number, dx: number, dz: number, { front, back, out }: Stance, lift: number) {
  const up = (a: number, s: number) => ground.heightAt(x + dx * a - dz * s, z + dz * a + dx * s) + lift
  const fl = up(front, -out), fr = up(front, out), bl = up(back, -out), br = up(back, out)
  const climb = (fl + fr - bl - br) / 2 / (front - back), tip = (fr + br - fl - bl) / 2 / (out * 2)
  const along = new Vector3(dx, climb, dz).normalize(), across = new Vector3(-dz, tip, dx)
  const above = across.clone().cross(along).normalize()
  across.crossVectors(along, above)
  return m.makeBasis(along, above, across).setPosition(x, (fl + fr + bl + br) / 4 - (climb * (front + back)) / 2, z)
}
