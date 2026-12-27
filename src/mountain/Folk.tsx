/** People who stand somewhere: at the lookouts, in the queue and inside the cable car. */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Color, DynamicDrawUsage, Matrix4 } from 'three'
import type { InstancedMesh, Material } from 'three'
import type { PersonKind } from '../city/loft'
import { isElder, personGeometry } from '../city/loft'
import type { City } from '../city/data'
import { place } from '../city/moving'
import { standersIn } from '../city/standers'
import type { Stander as Standing } from '../city/standers'
import { Figure, manned, waits } from '../city/poses'
import type { V3 } from '../city/mesher'
import type { Pt } from '../shared/geometry'

export type Stander = { at: V3; face: Pt; kind: PersonKind }
const COATS = ['#c8553d', '#2f6f8f', '#d9a441', '#6d7f4c', '#e6e1d6', '#7a4d74', '#33475b', '#b9c4c9']

export function Folk({ list, material, seen = () => true, seed = 0, on, edge }: { list: Stander[]; material: Material; seen?: () => boolean; seed?: number; /** Where they stand on the ground, for nobody to walk through them. */ on?: City; /** They stand near a drop, so nobody falls over there. */ edge?: boolean }) {
  const standing = useRef(seen)
  standing.current = seen
  const refs = useRef<(InstancedMesh | null)[]>([])
  const groups = useMemo(() => [...new Set(list.map((p) => p.kind))].map((kind) => { const mine = list.filter((p) => p.kind === kind); return { kind, mine: mine.map((p, i) => ({ ...p, figure: new Figure(seed + list.indexOf(p) * 5 + 2, waits(seed + list.indexOf(p) + i)) })), ...manned(personGeometry(kind, false), mine.length) } }), [list, seed])
  useEffect(() => { groups.forEach((g, k) => g.mine.forEach((p, i) => refs.current[k]?.setColorAt(i, new Color(COATS[(seed + list.findIndex((q) => q.at === p.at) * 3) % COATS.length])))); return () => groups.forEach((g) => g.geometry.dispose()) }, [groups, list, seed])
  const places = useMemo(() => groups.map((g) => g.mine.map(({ at, face, figure }): Standing | null => (on ? standersIn(on).stand(`folk ${seed}`, { x: at[0], y: at[1], z: at[2], dx: face[0], dz: face[1] }, { figure, steady: edge || isElder(g.kind), there: () => standing.current() }) : null))), [groups, on, seed, edge])
  const m = useMemo(() => new Matrix4(), [])
  useFrame(({ clock }) => {
    const on = seen()
    groups.forEach((g, k) => {
      const mesh = refs.current[k]
      if (!mesh) return
      mesh.visible = on
      if (!on) return
      g.mine.forEach((p, i) => {
        const s = places[k][i]
        // They look about, unless something has just happened to them.
        if (!s?.stirred) p.figure.doing.look = 0.7 * Math.sin(clock.elapsedTime * 0.21 + i * 2.1 + seed) ** 3
        p.figure.draw(g.gait, i)
        mesh.setMatrixAt(i, s ? place(m, s.now.x, s.now.y, s.now.z, s.now.dx, s.now.dz, 0.96) : place(m, ...p.at, ...p.face, 0.96))
      })
      mesh.instanceMatrix.needsUpdate = true
    })
  }, -0.5)
  return <>{groups.map((g, k) => <instancedMesh key={g.kind} ref={(r) => { refs.current[k] = r }} args={[g.geometry, material, g.mine.length]} castShadow receiveShadow frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} />)}</>
}
