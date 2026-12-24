/** A friend sitting in the same taxi. */
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { DynamicDrawUsage, Matrix4 } from 'three'
import type { InstancedMesh, Material } from 'three'
import { Figure, manned } from '../city/poses'
import { seatedGeometry } from '../city/seated'
import { dressed } from '../life/things'
import type { Pt } from '../shared/geometry'
import { Words, useWave } from './Friends'
import { nameOf } from './protocol'
import type { Person } from './protocol'

export function Mate({ person, place, high, layer, material, named }: { person: Person; place: Pt; /** Metres from the taxi's own floor level to this body's. */ high: number; layer: number; material: Material; /** Whether to show their name and words. */ named: boolean }) {
  const ref = useRef<InstancedMesh>(null), wave = useWave(person.slot), { outfit, self } = person, look = JSON.stringify([outfit, self])
  const { geometry, gait } = useMemo(() => manned(seatedGeometry('player', dressed(outfit, self)), 1), [look]), figure = useMemo(() => new Figure(person.slot * 5 + 3, 'ride'), [person.slot])
  useEffect(() => () => geometry.dispose(), [geometry])
  useLayoutEffect(() => { ref.current?.layers.set(layer) }, [layer, geometry])
  useFrame(({ clock }, raw) => {
    if (!ref.current) return
    figure.hands(wave(raw) ? 'wave' : undefined, true)
    figure.doing.look = 0.7 * Math.sin(clock.elapsedTime * 0.31 + person.slot * 2.1) ** 3
    figure.draw(gait, 0)
    ref.current.setMatrixAt(0, M.makeTranslation(place[0], high, place[1]))
    ref.current.instanceMatrix.needsUpdate = true
  }, -1.3)
  return (
    <>
      <instancedMesh ref={ref} args={[undefined, material, 1]} geometry={geometry} receiveShadow frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} />
      {named && <group position={[place[0], high + 1.5, place[1]]}>
        <Html center zIndexRange={[900, 0]} style={{ pointerEvents: 'none' }}><p className="rounded bg-ink/80 px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap text-white">{nameOf(person.nick)}</p></Html>
        <group position-y={0.16}><Words slot={person.slot} /></group>
      </group>}
    </>
  )
}
const M = new Matrix4()
