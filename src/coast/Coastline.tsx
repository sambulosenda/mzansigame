/** Everything on Chapman's Peak that doesn't move: land, sea, hills, road and what stands beside it. */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Vector3 } from 'three'
import type { DirectionalLight, Group, Mesh, PerspectiveCamera } from 'three'
import type { Assets } from '../city/assets'
import { FAR_LAYER } from '../city/Scene'
import type { Mats } from '../city/Scene'
import { homesGeometry, homesMaterial } from '../mountain/view'
import { plantMaterials } from '../mountain/plants'
import { COAST_PICTURE } from '../shared/coast'
import { boardMaterial, buildBoards, buildFences, buildRoad, buildWorks, halfTunnel, netMaterial } from './built'
import { buildBushes } from './bushes'
import { farMaterial, hillGeometry, landMaterial, pieceGeometry, vec4Of } from './land'
import type { Coast } from './load'
import { seaGeometry, seaMaterial } from './water'

/** The camera's own range in town, and here. */
const TOWN = { near: 0.25, far: 20000 }, HERE = { near: 0.3, far: 160000 }
/** Metres from which bushes are drawn, and small things on the road. */
const BUSHES = 260, SMALL = 1500

export function Coastline({ place, assets, mats }: { place: Coast; assets: Assets; mats: Mats }) {
  const { road, ground, view, pics } = place, camera = useThree((s) => s.camera) as PerspectiveCamera, scene = useThree((s) => s.scene), { phone } = assets
  useEffect(() => {
    Object.assign(camera, HERE); camera.updateProjectionMatrix()
    return () => { Object.assign(camera, TOWN); camera.updateProjectionMatrix() }
  }, [camera])
  const kit = useMemo(() => ({
    pieces: ground.pieces.map(pieceGeometry), tunnel: halfTunnel(road, ground), near: hillGeometry(view.near, road), far: hillGeometry(view.far, road), sea: seaGeometry(),
    homes: homesGeometry(view, phone ? 4000 : 9000, phone ? 700 : 1400, [view.homes.x[0] / 2, view.homes.z[0] / 2]),
    tiles: buildRoad(road, ground, phone), works: buildWorks(road), fences: buildFences(road, ground), signs: buildBoards(road), bushes: buildBushes(road, ground, phone),
    land: landMaterial(pics, assets.surfaces), hills: farMaterial(pics), water: seaMaterial(pics), walls: homesMaterial({ city: pics.near, near: pics.near }, vec4Of(COAST_PICTURE)), net: netMaterial(), board: boardMaterial(), leaves: plantMaterials(),
  }), [place, assets])
  useEffect(() => () => { for (const m of [kit.land, kit.hills, kit.water, kit.walls, kit.net, kit.board, ...Object.values(kit.leaves)]) m.dispose(); kit.net.alphaMap?.dispose(); kit.board.map?.dispose() }, [kit])
  const sea = useRef<Mesh>(null), tiles = useRef<Group>(null), bushes = useRef<Group>(null), mids = useMemo(() => kit.tiles.map((t) => { const b = road.at(t.mid); return new Vector3(b.x, b.y, b.z) }), [kit, road])
  useFrame(() => {
    const { x, z } = camera.position, sun = scene.getObjectByName('sun') as DirectionalLight | undefined
    // The sea has no edge, so it comes along with the camera.
    sea.current?.position.set(x, 0, z)
    if (sun) { kit.water.uniforms.light.value.copy(sun.color).multiplyScalar(sun.intensity); kit.water.uniforms.from.value.copy(sun.position).sub(sun.target.position).normalize() }
    tiles.current?.children.forEach((g, i) => { g.children[1].visible = Math.hypot(mids[i].x - x, mids[i].z - z) < SMALL })
    bushes.current?.children.forEach((g, i) => { const { at } = kit.bushes[i]; g.visible = Math.hypot(at.x - x, at.z - z) < (phone ? BUSHES * 0.6 : BUSHES) })
  }, 0.5)
  return (
    <>
      {kit.pieces.map((g) => <mesh key={g.id} geometry={g} material={kit.land} castShadow={!phone} receiveShadow />)}
      <mesh geometry={kit.tunnel} material={kit.land} castShadow receiveShadow />
      <mesh geometry={kit.near} material={kit.land} /><mesh geometry={kit.far} material={kit.hills} />
      <mesh ref={sea} geometry={kit.sea} material={kit.water} frustumCulled={false} />
      {[kit.homes.plain, kit.homes.close].map((g, i) => <mesh key={i} geometry={g} material={kit.walls} layers={FAR_LAYER} frustumCulled={false} />)}
      <group ref={tiles}>{kit.tiles.map((t) => <group key={t.mid}><mesh geometry={t.tar} material={mats.road} receiveShadow /><mesh geometry={t.paint} material={mats.paint} receiveShadow /><mesh geometry={t.solid} material={mats.city} castShadow receiveShadow /></group>)}</group>
      <mesh geometry={kit.works} material={mats.city} castShadow receiveShadow />
      <mesh geometry={kit.fences.posts} material={mats.city} castShadow receiveShadow /><mesh geometry={kit.fences.net} material={kit.net} />
      <mesh geometry={kit.signs.boards} material={kit.board} /><mesh geometry={kit.signs.poles} material={mats.city} castShadow />
      <group ref={bushes}>{kit.bushes.map(({ g, kind }) => <mesh key={g.id} geometry={g} material={kit.leaves[kind]} receiveShadow />)}</group>
    </>
  )
}
