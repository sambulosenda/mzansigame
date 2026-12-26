/** Draws the things in `dressing.ts`: real models thinned out by `pipeline/clutter.py`, only those near the player. */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useState } from 'react'
import { BufferAttribute, BufferGeometry, DoubleSide, Group, InstancedMesh, Matrix4, MeshStandardMaterial, NoColorSpace, Quaternion, SRGBColorSpace, TextureLoader, Vector3 } from 'three'
import type { City } from '../city/data'
import { boundsOf } from '../player/bounds'
import { tier } from '../pace'
import { player } from '../store'
import { placeClutter } from './dressing'
import type { Clutter as Found } from './dressing'
import { plain } from './shaders'

/** Metres one step of a stored position stands for, as in the pipeline. */
const STEP = 1 / 7000
/** Metres within which things are drawn, and how far to walk before looking again. */
const REACH = 85, AGAIN = 8, MOST = 90

/** Pictures for comparing are taken after a few frames, so everything has to be there at once. */
const STILL = new URLSearchParams(location.search).has('frames')

/** `data` is every model's numbers, one after the other, in base 64. */
type File = { items: Record<string, { count: number; corners: number; from: number }>; data: string }
type Kit = { shapes: Map<string, BufferGeometry>; material: MeshStandardMaterial }
let kit: Promise<Kit> | null = null

async function load(): Promise<Kit> {
  const get = async (name: string) => { const res = await fetch(`./fine/${name}`); if (!res.ok) throw new Error(`Could not load ${name} (${res.status})`); return res }
  const pictures = new TextureLoader()
  const [{ items, data: text }, map, shape] = await Promise.all([get('clutter.json').then((r) => r.json() as Promise<File>), pictures.loadAsync('./fine/clutter.webp'), pictures.loadAsync('./fine/clutter-shape.webp')])
  const data = Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer
  map.colorSpace = SRGBColorSpace; shape.colorSpace = NoColorSpace
  for (const t of [map, shape]) { t.flipY = false; t.anisotropy = 4 }
  const shapes = new Map(Object.entries(items).map(([name, { count, corners, from }]) => {
    const g = new BufferGeometry(), at = new Int16Array(data, from, count * 3), position = new Float32Array(count * 3)
    for (let i = 0; i < position.length; i++) position[i] = at[i] * STEP
    g.setAttribute('position', new BufferAttribute(position, 3))
    g.setAttribute('uv', new BufferAttribute(new Uint16Array(data, from + count * 6, count * 2), 2, true))
    g.setIndex(new BufferAttribute(new Uint16Array(data, from + count * 10, corners), 1))
    g.setAttribute('normal', new BufferAttribute(new Int8Array(data, from + count * 10 + corners * 2, count * 3), 3, true))
    return [name, g] as const
  }))
  const material = new MeshStandardMaterial({ map, normalMap: shape, roughnessMap: shape, side: DoubleSide, roughness: 1, alphaTest: 0.4, envMapIntensity: 0.8 })
  // One picture holds the bumps in red and green and the shine in blue.
  material.onBeforeCompile = (shader) => {
    plain(shader)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * texture2D(roughnessMap, vRoughnessMapUv).b;')
      .replace('#include <normal_fragment_maps>', 'vec3 mapN = vec3(texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0, 0.0); mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN);')
  }
  return { shapes, material }
}

export function Clutter({ city }: { city: City }) {
  const [got, set] = useState<Kit | null>(null)
  useEffect(() => {
    let here = true
    // The street is whole without them, so a failed download changes nothing.
    ;(kit ??= load()).then((k) => here && set(k), () => { kit = null })
    return () => { here = false }
  }, [])
  const [found, keep] = useState<Found | null>(null), work = useMemo(() => placeClutter(city), [city])
  useFrame(() => {
    if (found) return
    for (const until = performance.now() + (STILL ? 1e4 : 3); performance.now() < until;) { const { done, value } = work.next(); if (done) { keep(value); return } }
  }, -0.65)
  const all = useMemo(() => {
    if (!got || !found) return null
    const { spots, solids } = found, group = new Group(), turn = new Quaternion(), up = new Vector3(0, 1, 0)
    // Nobody walks through what they can see.
    boundsOf(city).add('clutter', solids)
    const kinds = [...got.shapes].flatMap(([name, shape]) => {
      const list = spots.filter((s) => s.name === name)
      if (!list.length) return []
      const mesh = new InstancedMesh(shape, got.material, Math.min(MOST, list.length))
      mesh.castShadow = name !== 'manhole' && name !== 'weed'
      mesh.receiveShadow = true
      mesh.count = 0
      group.add(mesh)
      return [{ mesh, list: list.map((s) => ({ x: s.x, z: s.z, far: name === 'weed' ? 25 : REACH, at: new Matrix4().compose(new Vector3(s.x, s.y, s.z), turn.setFromAxisAngle(up, s.turn), new Vector3().setScalar(s.size)) })) }]
    })
    return { group, kinds, last: [Infinity, 0] }
  }, [got, found, city])
  useEffect(() => () => all?.kinds.forEach((k) => k.mesh.dispose()), [all])
  useFrame(() => {
    if (!all || Math.hypot(player.x - all.last[0], player.z - all.last[1]) < AGAIN) return
    all.last = [player.x, player.z]
    for (const { mesh, list } of all.kinds) {
      let n = 0
      for (const s of list) if (n < mesh.instanceMatrix.count && Math.hypot(s.x - player.x, s.z - player.z) < (tier.level > 1 ? s.far : s.far / 2)) mesh.setMatrixAt(n++, s.at)
      mesh.count = n
      mesh.visible = n > 0
      mesh.instanceMatrix.needsUpdate = true
      if (n) mesh.computeBoundingSphere()
    }
  }, -0.6)
  return all && <primitive object={all.group} />
}
