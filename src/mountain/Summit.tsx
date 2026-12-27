/** The top of Table Mountain, the cableway and the lower station. */
import { useCallback, useEffect, useMemo } from 'react'
import type { Assets } from '../city/assets'
import { TO_MOUNTAIN } from '../city/livery'
import { Stage } from '../city/Scene'
import type { Own } from '../city/Scene'
import { createPath } from '../city/props'
import { PAVEMENT } from '../city/streets'
import { bayAt } from '../life/bay'
import { Eateries } from '../life/Eateries'
import { FarTaxi } from '../life/FarTaxi'
import { Kombi } from '../life/Kombi'
import { nextStop, tooWindy } from '../life/peak'
import { arrived, useLife, world } from '../life/store'
import { Overheard } from '../life/StreetMoments'
import { Labels, Pointer } from '../life/World'
import { Wayfinder } from '../map/Wayfinder'
import { boundsOf } from '../player/bounds'
import type { Pt } from '../shared/geometry'
import { input, player } from '../store'
import { Cableway } from './Cableway'
import { Dassies } from './Dassies'
import { Day, PeakSound, Rest, upHere } from './Day'
import { Folk } from './Folk'
import type { Stander } from './Folk'
import type { Mountain } from './load'
import { Locals } from './Locals'
import { buildLower } from './lower'
import { plant, plantMaterials } from './plants'
import { PEAK_TALK } from './people'
import { signGeometry, signMaterial } from './signs'
import { peakSpots, tafelbergLane } from './spots'
import { stoneMaterial } from './stone'
import { buildTop, go } from './top'
import { Vista } from './Vista'
import { topWalks } from './walks'

/** Where the taxi stands below the station, and how far it drives in and out. */
const LAYBY = { left: 2.3, on: 1, from: 75, to: 60 }
const KINDS: Stander['kind'][] = ['woman', 'man', 'bob', 'elder', 'long', 'jacket', 'runner', 'skirt']

export function Summit({ place, assets }: { place: Mountain; assets: Assets }) {
  const { city } = place
  const spots = useMemo(() => peakSpots(place), [place])
  const built = useMemo(() => {
    const top = buildTop(place, assets.phone), low = buildLower(place, spots, assets.phone)
    boundsOf(city).add('top', top.footings)
    boundsOf(city).add('lower', low.footings)
    return { ...top, low, plants: plant(place, assets.phone, top.rocks), stone: stoneMaterial(), leaves: plantMaterials(), sign: signMaterial() }
  }, [place, city, assets, spots])
  const bay = useMemo(() => bayAt(tafelbergLane(city), spots.spot('town').at, LAYBY), [city, spots])
  const walks = useMemo(() => { const line = place.top.footway.filter((p) => boundsOf(city).clear(...p)); return [...topWalks(place), { path: createPath([...line, ...line.slice(0, -1).reverse()]), each: 1, wide: 0.7 }] }, [place, city])
  const own = useMemo<Own>(() => ({ ground: [], fixtures: [{ solid: built.low.solid, leaves: built.low.leaves }, ...built.tiles.flatMap((t) => (t.city ? [{ solid: t.city, leaves: null }] : []))] }), [built])
  useEffect(() => () => { built.stone.dispose(); built.sign.map?.dispose(); built.sign.dispose(); for (const m of Object.values(built.leaves)) m.dispose() }, [built])

  // People at the telescopes and benches with a view, and a few waiting for tickets.
  const folk = useMemo(() => {
    const stand = (p: Pt, face: Pt, i: number): Stander => ({ at: [p[0], city.ground.heightAt(...p) + PAVEMENT, p[1]], face, kind: KINDS[i % KINDS.length] })
    const looking = built.scopes.slice(0, assets.phone ? 5 : 9).flatMap(({ at, face }, i) => [stand(go(at, face, -0.1), face, i * 3), ...(i % 2 ? [stand(go(go(at, face, -0.2), [face[1], -face[0]], 0.85), face, i * 3 + 1)] : [])])
    const queue = ([[-1449.2, 2807.2], [-1450.4, 2806.6], [-1444.6, 2809.3], [-1459.2, 2802.2]] as Pt[]).map((p, i) => stand(p, [0.36, -0.93], i * 2 + 1))
    return { looking, queue }
  }, [built, city, assets])
  const windy = useLife((s) => !!s.life && tooWindy(s.life)), playing = useLife((s) => !!s.life)
  const signs = useMemo(() => {
    const y = (p: Pt, up: number) => city.ground.heightAt(...p) + PAVEMENT + up, { cafe } = place.top
    return signGeometry([
      { words: 'CABLE CAR', at: [-1450.8, 3849.56], y: y([-1450.8, 3849], 2.66), face: [0, 1], wide: 2.6 },
      { words: 'CAFÉ', at: cafe.at((cafe.door.s0 + cafe.door.s1) / 2, 0, -0.76).filter((_, i) => i !== 1) as Pt, y: cafe.floor + 2.84, face: [-cafe.into[0], -cafe.into[1]], wide: 2.2 }, { words: 'CAFÉ', at: [-1430.75, 3903.3], y: y([-1433, 3904], 2.75), face: [-0.97, 0.23], wide: 2.2 }, { words: 'SHOP', at: [-1438.75, 3916.05], y: y([-1440, 3916], 2.8), face: [-0.96, 0.29], wide: 2 },
      { words: 'TICKETS', at: [-1450.2, 2806.2], y: y([-1450.2, 2806.6], 2.62), face: [-0.33, 0.94], wide: 3 }, { words: 'CABLE CAR', at: [-1456.1, 2803.6], y: y([-1456, 2804], 2.62), face: [-0.45, 0.89], wide: 3 },
      { words: windy ? 'CLOSED TODAY: STRONG WIND' : 'OPEN  07:30 to 21:00', at: [-1456.1, 2803.62], y: y([-1456, 2804], 2.12), face: [-0.45, 0.89], wide: 3 },
    ])
  }, [city, windy, place])
  useEffect(() => () => signs.dispose(), [signs])

  useEffect(() => {
    world.put = ([x, z], face, exact) => {
      const [px, pz] = exact ? [x, z] : boundsOf(city).free(x, z)
      Object.assign(player, { x: px, z: pz, y: city.ground.heightAt(px, pz) })
      if (face) { player.facing = Math.atan2(face[0], -face[1]); input.yaw = player.facing }
    }
    // Out of the door at the top facing the paths, and at the bottom looking along the road to the station.
    world.go = (id) => { const s = spots.spots.find((o) => o.id === id) ?? spots.spot('town'); if (s.id === 'down') world.put([-1451.6, 3856.4], [-0.25, 0.97]); else if (s.id === 'up') world.put(go(s.at, [-0.88, -0.48], 2.2), [-0.8, -0.6]); else world.put(s.at, [0.82, 0.57]) }
    world.arrive = () => world.go('town')
    arrived('mountain')
    return () => useLife.setState({ ready: false })
  }, [city, spots])
  const goal = useCallback(() => { const { life } = useLife.getState(), id = life && nextStop(life, upHere()); return id ? spots.spot(id) : null }, [spots])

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
          <mesh geometry={built.low.solid} material={mats.city} castShadow receiveShadow />
          <mesh geometry={built.low.leaves} material={mats.leaves} castShadow receiveShadow />
          <mesh geometry={built.low.paint} material={mats.paint} receiveShadow />
          <mesh geometry={signs} material={built.sign} />
          <Folk list={folk.looking} material={mats.crowd} seen={upHere} seed={11} on={city} edge />
          <Folk list={folk.queue} material={mats.crowd} seen={() => !upHere() && !windy} seed={29} on={city} />
          <Eateries city={city} solid={mats.city} crowd={mats.crowd} phone={assets.phone} />
          {playing && <Locals city={city} ways={place.top.ways} crowd={mats.crowd} spots={spots} />}
          {playing && <Overheard city={city} lines={PEAK_TALK} />}
          <Cableway solid={mats.city} crowd={mats.crowd} phone={assets.phone} />
          <Dassies city={city} ways={place.top.ways} rocks={built.rocks} count={assets.phone ? 12 : 24} fluff={assets.phone ? 4 : 8} />
          <FarTaxi city={city} bay={bay} material={mats.city} signs={TO_MOUNTAIN} route="mountain" />
          <Kombi solid={mats.kombi} crowd={mats.riders} />
          <Rest city={city} bench={spots.bench} />
          <PeakSound />
          {playing && <Day spots={spots} goal={() => goal()?.id ?? null} />}
          <Wayfinder spots={spots.spots} goal={goal} />
          {playing && <Labels city={city} places={spots} />}
          {playing && <Pointer city={city} find={goal} />}
        </>
      )}
    </Stage>
  )
}
