/** People who stay where they are on Adderley Street and St George's Mall: flower sellers, their customers, and queues at the kiosks. */
import { useFrame } from '@react-three/fiber'
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { Color, Matrix4 } from 'three'
import type { InstancedMesh, Material } from 'three'
import type { Pt } from '../shared/geometry'
import { daytime, player } from '../store'
import type { City } from './data'
import { finish } from './finish'
import { WALKERS, isElder, personGeometry } from './loft'
import type { PersonKind } from './loft'
import { Patches, place } from './moving'
import { Figure, bodies, waits } from './poses'
import { shading, sight } from './sight'
import { standersIn } from './standers'
import { PAVEMENT } from './streets'

export type Bystander = { x: number; z: number; dx: number; dz: number; kind: PersonKind; /** Height of the floor they stand on, above the paving. */ up: number; /** What they do all day. */ does: string; /** Sells something there. */ sells?: boolean }
const SELLERS: PersonKind[] = ['skirt', 'woman', 'skirt', 'elder']
/** Where a flower seller stands, behind the buckets. */
const BEHIND = -1.05
const COATS = ['#7a4fa3', '#2f8f83', '#d9483b', '#4a6fb5', '#f0b429', '#e07a9b', '#f3efe6']

/** `t` is out of the front of each stand, `s` along it. */
export function bystanders({ props, collider }: Pick<City, 'props' | 'collider'>): Bystander[] {
  const out: Bystander[] = []
  const each = (list: number[], visit: (add: (s: number, t: number, kind: PersonKind, does: string, turn?: number, indoors?: boolean) => void, i: number) => void) => {
    for (let i = 0; i < list.length; i += 3) {
      const x = list[i] / 10, z = list[i + 1] / 10, a = (list[i + 2] * Math.PI) / 180, axis: Pt = [Math.cos(a), Math.sin(a)]
      visit((s, t, kind, does, turn = 0, indoors = false) => {
        const px = x + axis[0] * s - axis[1] * t, pz = z + axis[1] * s + axis[0] * t, face = a + Math.PI / 2 + turn
        if (indoors || ![[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].some(([u, v]) => collider.solidAt(px + u, 0, pz + v))) out.push({ x: px, z: pz, dx: Math.cos(face), dz: Math.sin(face), kind, does, up: indoors ? 0.25 : 0, sells: indoors || t === BEHIND })
      }, i / 3)
    }
  }
  each(props.flowers, (add, i) => {
    // Every other stand has its seller behind the buckets; some have a customer choosing.
    if (i % 2 === 0) add(i % 4 ? 0.6 : -0.5, BEHIND, SELLERS[(i / 2) % SELLERS.length], i % 4 ? 'talk2' : 'wait0')
    if (i % 5 === 1) add(-0.4, 1.45, WALKERS[(i * 3) % WALKERS.length], 'pay', Math.PI)
  })
  each(props.kiosks, (add, i) => {
    const k = i % 2 ? 1 : -1, turn = k > 0 ? Math.PI : 0
    // Whoever runs the kiosk stands inside it, facing the queue.
    add(0.15, 0.35 * k, SELLERS[i % SELLERS.length], 'serve', k > 0 ? 0 : Math.PI, true)
    add(-0.5, 2.55 * k, WALKERS[(i * 3 + 1) % WALKERS.length], i % 2 ? 'pay' : 'talk2', turn)
    if (i % 3) add(0.45, 2.75 * k, WALKERS[(i * 5 + 2) % WALKERS.length], waits(i), turn + 0.25)
    if (i % 3 === 1) add(0.6, 3.75 * k, WALKERS[(i * 2 + 4) % WALKERS.length], waits(i + 2), turn - 0.15)
  })
  return out
}

/** Metres within which someone is drawn in full, and beyond which not at all. */
const CLOSE = 20, GONE = 170
/** The sellers pack up in the evening and everyone goes home. */
const OPENS = 6 * 60 + 30, SHUTS = 18 * 60 + 30
export const atWork = () => daytime.minutes >= OPENS && daytime.minutes < SHUTS

export function Bystanders({ city, material }: { city: City; material: Material }) {
  const kinds = useMemo(() => {
    const all = [...bystanders(city), ...(finish.parts?.talkers(city) ?? [])]
    const stood = standersIn(city)
    return [...new Set(all.map((p) => p.kind))].map((kind) => ({ kind, mine: all.filter((p) => p.kind === kind).map((p, i) => {
      const figure = new Figure(all.indexOf(p) * 3 + i, p.does)
      // Those at work, in a kiosk or getting on in years only stagger.
      return { ...p, figure, at: stood.stand(`by ${kind}`, { x: p.x, z: p.z, dx: p.dx, dz: p.dz, y: city.ground.heightAt(p.x, p.z) + PAVEMENT + p.up }, { figure, steady: !!p.sells || p.up > 0 || isElder(kind), there: atWork }) }
    }), shapes: bodies((far) => personGeometry(kind, false, undefined, far), all.length) }))
  }, [city])
  useEffect(() => () => { kinds.forEach((k) => k.shapes.forEach((g) => { g.geometry.dispose(); g.lean.dispose() })) }, [kinds])
  const meshes = useRef<{ current: InstancedMesh | null }[][]>([])
  if (!meshes.current.length) meshes.current = kinds.map(() => [{ current: null }, { current: null }])
  const m = useMemo(() => new Matrix4(), []), coat = useMemo(() => new Color(), [])
  useFrame(({ camera }) => {
    const open = atWork(), seen = sight(camera)
    kinds.forEach(({ mine, shapes }, k) => {
      const used = [0, 0]
      mine.forEach((p, i) => {
        const { now } = p.at, away = Math.hypot(now.x - player.x, now.z - player.z)
        // Everyone here breathes and shifts about, so only those in front of the camera are worked out.
        if (!open || away > GONE || !seen(now.x, now.z)) return
        const far = away > CLOSE ? 1 : 0, mesh = meshes.current[k][far].current, slot = used[far]++
        p.figure.draw(shapes[far].gait, slot, i, away > 60 ? 4 : far ? 2 : 1)
        mesh?.setMatrixAt(slot, place(m, now.x, now.y, now.z, now.dx, now.dz, 0.93 + ((i * 7) % 5) * 0.015))
        mesh?.setColorAt(slot, coat.set(COATS[(i * 3 + k) % COATS.length]))
      })
      meshes.current[k].forEach(({ current: mesh }, far) => {
        if (!mesh) return
        mesh.count = used[far]
        shading.set(mesh, { shape: shapes[far].lean })
        mesh.visible = used[far] > 0
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      })
    })
  }, -0.6)
  return kinds.map(({ kind, mine, shapes }, k) => shapes.map((g, far) => (
    <Fragment key={`${kind}${far}`}>
      <instancedMesh ref={meshes.current[k][far]} args={[g.geometry, material, mine.length]} frustumCulled={false} />
      <Patches of={meshes.current[k][far]} count={mine.length} size={[1, 0.9]} />
    </Fragment>
  )))
}
