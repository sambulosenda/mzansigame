/** The top of Table Mountain, the cableway and the lower station. */
import { useEffect } from 'react'
import type { Assets } from '../city/assets'
import { Stage } from '../city/Scene'
import { arrived, useLife, world } from '../life/store'
import { boundsOf } from '../player/bounds'
import { input, player } from '../store'
import type { Mountain } from './load'
import { Vista } from './Vista'

export function Summit({ place, assets }: { place: Mountain; assets: Assets }) {
  const { city } = place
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
  return <Stage city={city} assets={assets} walks={[]}>{() => <><Vista place={place} assets={assets} /></>}</Stage>
}
