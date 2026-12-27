/** Whoever is waiting in the street to stop the player, and what passers-by and passengers say as the day goes on. */
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Group, Material } from 'three'
import type { City } from '../city/data'
import { PAVEMENT, ROAD } from '../city/streets'
import { passers } from '../city/vehicles'
import type { Passer } from '../city/vehicles'
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { readFor } from '../shared/reading'
import { browsing, daytime, player, useGame, view } from '../store'
import { Someone, before } from './Business'
import { inTaxi, overheard } from './chatter'
import { inFront, momentAt, onCobbles, standing } from './moments'
import type { Moment } from './moments'
import type { Places } from './places'
import { REACH } from './places'
import { aboard, inRoom, say, tripOf, useLife } from './store'

/** Nobody appears or leaves within this many metres of the player. */
const UNSEEN = 24
/** Metres at which they call out. */
const CALLS = 15

/** Where the camera stands while they talk. */
export function strangerAt(city: City, places: Places) {
  const { stranger } = useLife.getState(), { at, out } = standing(places.corners, stranger!.moment), here = city.walls.resolve(...at, 0.35)
  return { at: here, up: city.ground.heightAt(...here) + (onCobbles(stranger!.moment.at) ? ROAD : PAVEMENT), eye: before(city, here, Math.atan2(out[1], out[0])) }
}

export function Moments({ city, places, crowd }: { city: City; places: Places; crowd: Material }) {
  const stranger = useLife((s) => s.stranger), wait = useRef(0)
  useFrame((_, dt) => {
    if ((wait.current -= dt) > 0) return
    wait.current = 0.4
    const { life, stranger: now, panel, dawn } = useLife.getState()
    if (!life || panel === 'moment') return
    const next = momentAt(life)
    if (next?.moment === now?.moment && next?.part === now?.part) return
    const here: Pt = [player.x, player.z], away = !!dawn || inRoom(panel) || panel === 'dorm' || aboard()
    const clear = (m?: Moment) => !m || away || distance(here, places.corners[m.at].at) > UNSEEN
    // The first of the day is there from the start, and so is anyone when a week is opened again.
    if (!clear(now?.moment) || (now && !clear(next?.moment))) return
    if (next) places.spot('moment').at = inFront(places.corners, next.moment)
    if (next) places.spot('moment').face = places.corners[next.moment.at].face
    useLife.setState({ stranger: next && { ...next, said: -1 } })
  })
  return <>{stranger && <Standing key={stranger.moment.id} city={city} places={places} crowd={crowd} moment={stranger.moment} />}<Overheard city={city} /></>
}

function Standing({ city, places, crowd, moment }: { city: City; places: Places; crowd: Material; moment: Moment }) {
  const all = standing(places.corners, moment), there = useCallback(() => useLife.getState().stranger?.moment === moment, [moment]), raised = !onCobbles(moment.at)
  return (
    <>
      <Someone city={city} material={crowd} kind={moment.kind} colour={moment.colour} at={all.at} way={all.out} pose={moment.pose} id="stranger" raised={raised} there={there} />
      {all.company.map((c, i) => <Someone key={i} city={city} material={crowd} kind={c.kind} colour={COATS[i % COATS.length]} at={c.at} way={c.way} pose={['wait1', 'talk1', 'wait3'][i % 3]} id={`with them ${i}`} raised={raised} there={there} />)}
      <Call city={city} at={all.at} text={moment.call} />
    </>
  )
}
const COATS = ['#4a6fb5', '#f3efe6', '#b5472e']

export const BUBBLE = 'w-max max-w-52 rounded-xl bg-white px-2.5 py-1 text-center text-sm leading-tight font-semibold text-ink shadow'

/** What they call out when the player comes near. */
function Call({ city, at, text }: { city: City; at: Pt; text: string }) {
  const [on, setOn] = useState(false), busy = useLife((s) => !!s.panel || aboard(s) || !!s.life?.report || !!s.dawn || (s.stranger?.said ?? -1) >= 0), photo = useGame((s) => s.photo)
  useFrame(() => { const near = distance(at, [player.x, player.z]) < CALLS; if (near !== on) setOn(near) })
  return on && !busy && !photo && <Html position={[at[0], city.ground.heightAt(...at) + 2.15, at[1]]} center zIndexRange={[6, 0]} style={{ pointerEvents: 'none' }}><p className={BUBBLE}>{text}</p></Html>
}

/** Seconds between one thing overheard and the next. */
const QUIET = 14
/** Now and then someone walking past says something. In a taxi it is one of the passengers. */
export function Overheard({ city, lines }: { city: City; /** What there is to hear away from the streets. */ lines?: string[] }) {
  const [said, setSaid] = useState<{ who: Passer; text: string } | null>(null), group = useRef<Group>(null)
  const next = useRef(12), left = useRef(0), heard = useRef<string[]>([])
  useEffect(() => { if (said) heard.current = [...heard.current.slice(-24), said.text] }, [said])
  useFrame(({ camera }, raw) => {
    const dt = Math.min(raw, 0.2), s = useLife.getState(), quiet = !useGame.getState().started || browsing() || useGame.getState().photo || !!s.panel || !!s.life?.report || !!s.dawn || !!s.journey || !!tripOf(s)
    if (said) {
      const { who } = said
      left.current -= dt
      if (quiet || left.current < 0 || !passers.has(who) || Math.hypot(who.x - player.x, who.z - player.z) > 14) return setSaid(null)
      group.current?.position.set(who.x, city.ground.heightAt(who.x, who.z) + 2.15, who.z)
      return
    }
    if (quiet || !daytime.day || (next.current -= dt) > 0) return
    next.current = 1
    const week = Math.floor((daytime.day - 1) / 7) + 1, day = ((daytime.day - 1) % 7) + 1
    if (aboard(s)) {
      const text = !s.note && inTaxi(week, day, daytime.minutes, heard.current)
      if (text) { heard.current = [...heard.current.slice(-24), text]; next.current = QUIET * 1.8; say(text) }
      return
    }
    if (view.shot || view.ride || view.film) return
    // Someone close by, in view, who isn't right on top of the player.
    const e = camera.matrixWorld.elements
    const who = [...passers].find((p) => { const x = p.x - player.x, z = p.z - player.z, d = Math.hypot(x, z); return d > REACH && d < 9 && (p.x - camera.position.x) * -e[8] + (p.z - camera.position.z) * -e[10] > 0.6 * Math.hypot(p.x - camera.position.x, p.z - camera.position.z) })
    const fresh = lines?.filter((l) => !heard.current.slice(-lines.length + 3).includes(l)), text = who && (fresh ? fresh[Math.floor(Math.random() * fresh.length)] : overheard(week, day, daytime.minutes, heard.current))
    if (!who || !text) return
    next.current = QUIET + Math.random() * 10
    left.current = readFor(text) / 1000
    setSaid({ who, text })
  })
  return said && <group ref={group} position={[said.who.x, city.ground.heightAt(said.who.x, said.who.z) + 2.15, said.who.z]}><Html center zIndexRange={[4, 0]} style={{ pointerEvents: 'none' }}><p className={`${BUBBLE} note`} style={{ animationDuration: `${readFor(said.text)}ms` }}>{said.text}</p></Html></group>
}
