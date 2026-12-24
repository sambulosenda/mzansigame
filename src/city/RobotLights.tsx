import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { CircleGeometry, Color, Matrix4, MeshBasicMaterial, Shape, ShapeGeometry, Vector3 } from 'three'
import type { InstancedMesh } from 'three'
import type { City } from './data'
import { LENS, LENSES, MAN, lensAt, manAt, robotPosts } from './furniture'
import { manFor, robotClock, robotFor } from './robots'
import type { Man, Signal } from './robots'

const LIT: Record<Signal, number> = { go: 0, slow: 1, stop: 2 }, DARK = 3

/** The little man, about `size` metres from his middle to the top of his head: striding when green, standing still when red. */
function manShape(size: number, striding: boolean) {
  const line = (...p: [number, number][]) => { const s = new Shape(); p.forEach(([x, y], i) => (i ? s.lineTo(x * size, y * size) : s.moveTo(x * size, y * size))); return s }
  const head = new Shape().absarc(0, 0.8 * size, 0.2 * size, 0, Math.PI * 2, false)
  const body = striding
    ? [line([-0.17, 0.52], [0.17, 0.52], [0.16, -0.1], [-0.16, -0.1]), line([-0.16, -0.05], [0.04, -0.12], [-0.38, -1], [-0.58, -0.94]), line([-0.02, -0.12], [0.16, -0.05], [0.58, -0.92], [0.38, -1]), line([-0.15, 0.52], [-0.12, 0.3], [-0.42, -0.1], [-0.55, 0]), line([0.15, 0.52], [0.12, 0.3], [0.42, 0], [0.54, 0.1])]
    : [line([-0.32, 0.52], [0.32, 0.52], [0.34, -0.12], [0.2, -0.12], [0.17, -1], [0.02, -1], [0.02, -0.2], [-0.02, -0.2], [-0.02, -1], [-0.17, -1], [-0.2, -0.12], [-0.34, -0.12])]
  return new ShapeGeometry([head, ...body], 5)
}
const FIGURE: Record<Man, 0 | 1> = { walk: 0, flash: 1, wait: 1 }

/** The red and green men, on the heads that look across each road with robots. */
function Men({ city, lamps }: { city: City; lamps?: { value: number } }) {
  const refs = [useRef<InstancedMesh>(null), useRef<InstancedMesh>(null)]
  const { posts, men, showing, m, x, up, out } = useMemo(() => {
    const posts = robotPosts(city)
    return {
      posts, showing: posts.map(() => -2), m: new Matrix4(), x: new Vector3(), up: new Vector3(0, 1, 0), out: new Vector3(),
      men: [0, 2].map((lens, k) => ({ geometry: manShape(MAN.size, k === 0), material: new MeshBasicMaterial(), colour: new Color(LENSES[lens]) })),
    }
  }, [city])
  useEffect(() => () => men.forEach((k) => { k.geometry.dispose(); k.material.dispose() }), [men])
  useFrame(() => {
    const meshes = refs.map((r) => r.current)
    if (!meshes[0] || !meshes[1]) return
    men.forEach((k) => k.material.color.copy(k.colour).multiplyScalar(1.5 + 1.4 * (lamps?.value ?? 0)))
    let changed = false
    posts.forEach((post, i) => {
      const man = manFor(post.street.name, robotClock.seconds)
      // Dark in load-shedding, like the robots above them.
      const k = !robotClock.on || (man === 'flash' && robotClock.seconds % 1 > 0.55) ? -1 : FIGURE[man]
      if (showing[i] === k) return
      showing[i] = k
      changed = true
      out.set(post.over[0], 0, post.over[1])
      meshes.forEach((mesh, n) => mesh!.setMatrixAt(i, n === k ? m.makeBasis(x.crossVectors(up, out), up, out).setPosition(...manAt(post, k, 0.206)) : m.makeScale(0, 0, 0)))
    })
    if (changed) meshes.forEach((mesh) => { mesh!.instanceMatrix.needsUpdate = true })
  })
  return men.map((k, i) => <instancedMesh key={i} ref={refs[i]} args={[k.geometry, k.material, posts.length]} frustumCulled={false} />)
}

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
  return <><instancedMesh ref={ref} args={[geometry, material, posts.length]} frustumCulled={false} /><Men city={city} lamps={lamps} /></>
}
