/** A taxi filling up on Greenmarket Square through the day, with its gaatjie calling. It never leaves: the ones to ride are on Long Street. */
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Matrix4 } from 'three'
import type { Group, InstancedMesh, Material } from 'three'
import { atWork } from '../city/Bystanders'
import { DOORWAY } from '../city/cab'
import type { City } from '../city/data'
import { cabinGeometry, taxiDoorGeometry, taxiGeometry } from '../city/minibus'
import { ROAD } from '../city/streets'
import { Vehicles, newUnit } from '../city/vehicles'
import { boundsOf } from '../player/bounds'
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { player, useGame, view } from '../store'
import { VOICES } from '../sound/voices'
import { Someone } from './Business'
import { BUBBLE } from './StreetMoments'
import type { Places } from './places'
import { TAXI_AXLES } from './steer'
import { aboard, useLife } from './store'

/** What the gaatjie is calling and where, for the sound of it. `count` goes up each time. */
export const hail = { count: 0, line: 'kaap' as 'kaap' | 'kaaptoe', x: 0, z: 0 }
/** Metres at which he is heard, at which he answers, and beyond which the taxi may come and go. */
const CALLS = 34, ANSWERS = 4.2, UNSEEN = 60
/** Seconds: each call, and from one to the next. */
const LASTS = 2.4, EVERY = 9
const SIGNS = [3], SHADOW: [number, number] = [5.4, 1.84]
/** In town for the day. Changes only while nobody is near enough to see it. */
const stand = { here: true }
const there = () => stand.here

export function Filling({ city, filling, solid, crowd }: { city: City; filling: Places['filling']; solid: Material; crowd: Material }) {
  const all = useRef<Group>(null), body = useRef<InstancedMesh>(null), cabin = useRef<InstancedMesh>(null), door = useRef<InstancedMesh>(null)
  const kit = useMemo(() => {
    const [unit, m, part] = [newUnit(), new Matrix4(), new Matrix4()]
    const put = (on: number, side: number) => { const [x, z] = filling.by(on, side); return [x, city.ground.heightAt(x, z) + ROAD, z] as const }
    unit.front.set(...put(TAXI_AXLES.front, 0)); unit.back.set(...put(TAXI_AXLES.back, 0)); unit.aim.set(...put(TAXI_AXLES.front + 3, 0))
    unit.tip = put(0, -TAXI_AXLES.out)[1] - put(0, TAXI_AXLES.out)[1]
    return { shell: taxiGeometry(true), distant: taxiGeometry(true, false, true), cabin: cabinGeometry(), door: taxiDoorGeometry(), units: [unit], m, part }
  }, [city, filling])
  useEffect(() => () => { kit.shell.dispose(); kit.distant.dispose(); kit.cabin.dispose(); kit.door.dispose() }, [kit])
  useEffect(() => {
    const ring = [[-2.7, -0.92], [2.7, -0.92], [2.7, 0.92], [-2.7, 0.92]].map(([on, side]) => filling.by(on, side)), wall = { ring, top: city.ground.heightAt(...ring[0]) + 2.4, when: there }
    boundsOf(city).add('filling taxi', [wall], there)
    if (!walled.has(city)) { walled.add(city); city.walls.add(wall) }
  }, [city, filling])
  useFrame(() => {
    if (!all.current) return
    if (stand.here !== atWork() && distance(filling.at, [player.x, player.z]) > UNSEEN) stand.here = !stand.here
    all.current.visible = stand.here
    if (!body.current || !cabin.current || !door.current) return
    const { m, part } = kit
    body.current.getMatrixAt(0, m)
    cabin.current.setMatrixAt(0, m)
    door.current.setMatrixAt(0, m.multiply(part.makeTranslation(-DOORWAY.slide, 0, -DOORWAY.out)))
    cabin.current.instanceMatrix.needsUpdate = door.current.instanceMatrix.needsUpdate = true
  }, -1.4)
  return (
    <>
      <group ref={all}>
        <Vehicles units={kit.units} geometry={kit.shell} distant={kit.distant} axles={TAXI_AXLES} material={solid} body={body} shadow={SHADOW} liveries={SIGNS} />
        <instancedMesh ref={cabin} args={[kit.cabin, solid, 1]} frustumCulled={false} />
        <instancedMesh ref={door} args={[kit.door, solid, 1]} frustumCulled={false} />
        <Someone city={city} material={crowd} kind="man" colour="#f0b429" at={filling.caller} way={filling.way} pose="talk1" id="gaatjie" there={there} />
      </group>
      <Hail city={city} at={filling.caller} />
    </>
  )
}
const walled = new WeakSet<City>()

/** What he calls every few seconds, and what he tells someone who walks up to him. */
function Hail({ city, at }: { city: City; at: Pt }) {
  const [text, setText] = useState(''), clock = useRef(EVERY - 2.5), busy = useLife((s) => !!s.panel || aboard(s) || !!s.life?.report || !!s.dawn), photo = useGame((s) => s.photo), started = useGame((s) => s.started)
  useFrame((_, dt) => {
    const gap = distance(at, [player.x, player.z]), quiet = busy || photo || !started || !stand.here || !!view.film || !!view.shot || gap > CALLS
    if (quiet) { if (text) setText(''); return }
    clock.current += Math.min(dt, 0.2)
    if (gap < ANSWERS) return setText('Still filling up, my bru! In a hurry? Catch one on Long Street.')
    if (clock.current > EVERY) {
      clock.current = 0
      Object.assign(hail, { count: hail.count + 1, line: hail.count % 2 ? 'kaaptoe' : 'kaap', x: at[0], z: at[1] })
    }
    setText(clock.current < LASTS && hail.count ? VOICES[hail.line].says : '')
  })
  return text && <Html position={[at[0], city.ground.heightAt(...at) + 2.9, at[1]]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}><p className={BUBBLE}>{text}</p></Html>
}
