import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { CircleGeometry, Color, Matrix4, MeshBasicMaterial, Vector3 } from 'three'
import type { InstancedMesh } from 'three'
import type { City } from './data'
import { LENS, LENSES, lensAt, robotPosts } from './furniture'
import { robotClock, robotFor } from './robots'
import type { Signal } from './robots'

const LIT: Record<Signal, number> = { go: 0, slow: 1, stop: 2 }, DARK = 3

/** The one lit lens on every robot, drawn together. `lamps` is 0 by day and 1 after dark, when the lenses shine. */
export function RobotLights({ city, lamps }: { city: City; lamps?: { value: number } }) {
  const ref = useRef<InstancedMesh>(null)
  const { posts, geometry, material, showing } = useMemo(() => {
    const posts = robotPosts(city)
    return { posts, geometry: new CircleGeometry(LENS, 10), material: new MeshBasicMaterial(), showing: posts.map(() => -1) }
  }, [city])
  const { m, x, up, out, colours } = useMemo(() => ({ m: new Matrix4(), x: new Vector3(), up: new Vector3(0, 1, 0), out: new Vector3(), colours: LENSES.map((c) => new Color(c)) }), [])
  useFrame(() => {
    const mesh = ref.current
    if (!mesh) return
    material.color.setScalar(1.3 + 1.6 * (lamps?.value ?? 0))
    let changed = false
    posts.forEach((post, i) => {
      const k = robotClock.on ? LIT[robotFor(post.street.name, robotClock.seconds)] : DARK
      if (showing[i] === k) return
      showing[i] = k
      changed = true
      if (k === DARK) { mesh.setMatrixAt(i, m.makeScale(0, 0, 0)); return }
      out.set(post.back[0], 0, post.back[1])
      mesh.setMatrixAt(i, m.makeBasis(x.crossVectors(up, out), up, out).setPosition(...lensAt(post, k, 0.235)))
      mesh.setColorAt(i, colours[k])
    })
    if (!changed) return
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[geometry, material, posts.length]} frustumCulled={false} />
}
