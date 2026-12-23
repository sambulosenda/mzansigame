/** Helpers for people and vehicles, which are drawn many times from one shape. */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { RefObject } from 'react'
import { Matrix4, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from 'three'
import type { InstancedMesh } from 'three'

const UP = new Vector3(0, 1, 0)

/** Soft dark patch under things that move, since the sun's own shadows are only redrawn now and then. */
const patch = new ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12,
  vertexShader: 'varying vec2 at; void main() { at = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying vec2 at; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, (1.0 - smoothstep(0.12, 0.5, length(at))) * 0.62); }',
})
export function Patches({ of, count, size }: { of: RefObject<InstancedMesh | null>; count: number; size: [number, number] }) {
  const ref = useRef<InstancedMesh>(null)
  const geometry = useMemo(() => new PlaneGeometry(...size).rotateX(-Math.PI / 2).translate(0, 0.015, 0), [size[0], size[1]])
  // Shares the owner's positions, so the two never drift apart.
  useEffect(() => { if (ref.current && of.current) ref.current.instanceMatrix = of.current.instanceMatrix }, [of])
  useFrame(() => { if (ref.current && of.current) ref.current.count = of.current.count })
  return <instancedMesh ref={ref} args={[geometry, patch, count]} frustumCulled={false} />
}

export const place = (m: Matrix4, x: number, y: number, z: number, dx: number, dz: number, scale = 1) =>
  m.compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(UP, Math.atan2(-dz, dx)), new Vector3(scale, scale, scale))
