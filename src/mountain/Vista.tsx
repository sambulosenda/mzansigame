/** The land, the sea and the city below, as seen from the mountain. */
import { useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import type { PerspectiveCamera } from 'three'
import type { Assets } from '../city/assets'
import { FAR_LAYER } from '../city/Scene'
import type { Mountain } from './load'
import { groundGeometry, groundMaterial } from './ground'
import { farMaterial, farPaint, homesGeometry, homesMaterial, lampsGeometry, lampsMaterial, landmarks, nearMaterial, rimOfTheWorld, terrain, treesGeometry, treesMaterial } from './view'

/** The camera's own range in town, and here. Nothing up here is within reach of the lens, so what is far off can be sorted better. */
const TOWN = { near: 0.25, far: 20000 }, HERE = { near: 0.35, far: 190000 }

export function Vista({ place, assets }: { place: Mountain; assets: Assets }) {
  const { view, pics, city, top } = place, camera = useThree((s) => s.camera) as PerspectiveCamera, sharp = useThree((s) => s.viewport.dpr)
  useEffect(() => {
    Object.assign(camera, HERE); camera.updateProjectionMatrix()
    return () => { Object.assign(camera, TOWN); camera.updateProjectionMatrix() }
  }, [camera])
  const kit = useMemo(() => ({
    near: terrain(view.near), far: terrain(view.far), rim: rimOfTheWorld(), ground: groundGeometry(city.ground, top.road), homes: homesGeometry(view, assets.phone ? 13000 : 34000, assets.phone ? 1500 : 2500), trees: treesGeometry(view, assets.phone ? 2600 : 9800), lamps: lampsGeometry(view), marks: landmarks(),
    land: nearMaterial(pics, assets.surfaces), close: groundMaterial(pics, assets.surfaces, top, assets.phone), hills: farMaterial(pics), walls: homesMaterial(pics), leaves: treesMaterial(), light: lampsMaterial(), paint: farPaint(),
  }), [place, assets])
  useEffect(() => () => { for (const m of [kit.land, kit.close, kit.hills, kit.walls, kit.leaves, kit.light, kit.paint]) m.dispose() }, [kit])
  kit.light.uniforms.sharp.value = sharp
  return (
    <>
      <mesh geometry={kit.ground} material={kit.close} receiveShadow />
      <mesh geometry={kit.near} material={kit.land} />
      <mesh geometry={kit.far} material={kit.hills} />
      <mesh geometry={kit.rim} material={kit.hills} />
      {[kit.homes.plain, kit.homes.close].map((g, i) => <mesh key={i} geometry={g} material={kit.walls} layers={FAR_LAYER} frustumCulled={false} />)}
      <mesh geometry={kit.trees} material={kit.leaves} layers={FAR_LAYER} frustumCulled={false} />
      <mesh geometry={kit.marks} material={kit.paint} />
      <points geometry={kit.lamps} material={kit.light} frustumCulled={false} />
    </>
  )
}
