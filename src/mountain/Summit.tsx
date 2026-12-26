/** The top of Table Mountain, the cableway and the lower station. */
import { useEffect, useMemo } from 'react'
import type { Assets } from '../city/assets'
import { Stage } from '../city/Scene'
import type { Own } from '../city/Scene'
import { arrived, useLife, world } from '../life/store'
import { boundsOf } from '../player/bounds'
import { input, player } from '../store'
import type { Mountain } from './load'
import { plant, plantMaterials } from './plants'
import { stoneMaterial } from './stone'
import { buildTop } from './top'
import { Vista } from './Vista'
import { topWalks } from './walks'

export function Summit({ place, assets }: { place: Mountain; assets: Assets }) {
  const { city } = place
  const built = useMemo(() => {
    const top = buildTop(place, assets.phone)
    boundsOf(city).add('top', top.footings)
    return { ...top, plants: plant(place, assets.phone, top.rocks), stone: stoneMaterial(), leaves: plantMaterials() }
  }, [place, city, assets])
  const walks = useMemo(() => topWalks(place), [place])
  const own = useMemo<Own>(() => ({ ground: [], fixtures: [] }), [])
  useEffect(() => () => { built.stone.dispose(); for (const m of Object.values(built.leaves)) m.dispose() }, [built])
  useEffect(() => {
    world.put = ([x, z], face, exact) => {
      const [px, pz] = exact ? [x, z] : boundsOf(city).free(x, z)
      Object.assign(player, { x: px, z: pz, y: city.ground.heightAt(px, pz) })
      if (face) { player.facing = Math.atan2(face[0], -face[1]); input.yaw = player.facing }
    }
    world.go = () => world.put([-1452, 3856], [0, 1])
    world.arrive = () => world.go('town')
    arrived('mountain')
    return () => useLife.setState({ ready: false })
  }, [city])
  return (
    <Stage city={city} assets={assets} walks={walks} own={own}>
      {(mats) => (
        <>
          <Vista place={place} assets={assets} />
          {built.tiles.map((t, i) => (
            <group key={i}>
              {t.road && <mesh geometry={t.road} material={mats.road} receiveShadow />}
              {t.city && <mesh geometry={t.city} material={mats.city} castShadow receiveShadow />}
              {t.stone && <mesh geometry={t.stone} material={built.stone} castShadow receiveShadow />}
            </group>
          ))}
          {built.plants.map((g) => <mesh key={g.id} geometry={g} material={built.leaves[g.userData.kind as keyof typeof built.leaves]} receiveShadow />)}
        </>
      )}
    </Stage>
  )
}
