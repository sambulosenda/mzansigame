/** Measures the walls round the spot where the last picture for reflections was taken, so reflections line up with them. */
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Texture, Vector3 } from 'three'
import type { City } from '../city/data'
import type { Pt } from '../shared/geometry'
import { FINE } from './state'
import { longStreet, wallsRound } from './measure'

export function Box({ city, street }: { city: City; street: { value: Texture | null } }) {
  const last = useRef<Texture | null>(null)
  useFrame(() => {
    const from = street.value?.userData.from as Vector3 | undefined
    if (!from || street.value === last.current) return
    last.current = street.value
    const way: Pt = longStreet(city), y = city.ground.heightAt(from.x, from.z) + 5
    FINE.boxAt.value.copy(from)
    FINE.boxWay.value.set(way[0], 0, way[1])
    FINE.boxSize.value.fromArray(wallsRound([from.x, from.z], way, (x, z) => city.walls.solidAt(x, y, z)))
  }, 0.6)
  return null
}
