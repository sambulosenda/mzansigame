/** The people at the top who have time for a chat: standing where they like to stand, calling out, and looking you in the eye. */
import { Html } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Material } from 'three'
import type { City } from '../city/data'
import { PAVEMENT } from '../city/streets'
import { Someone, before } from '../life/Business'
import { REACH } from '../life/places'
import { aboard, useLife } from '../life/store'
import { BUBBLE } from '../life/StreetMoments'
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { player, useGame, view } from '../store'
import type { Way } from './load'
import { isUp, talkedTo } from './people'
import type { Local } from './people'
import type { PeakSpots } from './spots'
import { standAll } from './standing'

/** Metres at which they call out, and outside which they come and go. */
const CALLS = 9, UNSEEN = 26
const COATS = ['#d9a441', '#6d7f4c']

type Standing = ReturnType<typeof standAll>[number]

export function Locals({ city, ways, crowd, spots }: { city: City; ways: Way[]; crowd: Material; spots: PeakSpots }) {
  const all = useMemo(() => standAll(city, ways, () => useLife.getState().life?.time ?? 0), [city, ways]), wait = useRef(0), [here, setHere] = useState<Local[]>([]), [calling, setCalling] = useState<Standing | null>(null)
  useFrame((_, dt) => {
    if ((wait.current -= dt) > 0) return
    wait.current = 0.2
    const s = useLife.getState(), me: Pt = [player.x, player.z]
    if (!s.life) return
    const { time, did } = s.life, away = aboard(s) || player.z < 3400
    // Nobody appears or leaves in front of the player.
    const next = all.filter(({ who, at }) => (away || distance(at, me) > UNSEEN ? isUp(who, time) : here.includes(who))).map((a) => a.who)
    if (next.length !== here.length || next.some((w, i) => w !== here[i])) setHere(next)
    if (s.panel === 'moment') return
    const free = away || s.resting || s.panel ? [] : all.filter(({ who }) => next.includes(who) && !did.includes(talkedTo(who.id)))
    const close = free.reduce<Standing | null>((best, a) => (distance(a.at, me) < (best ? distance(best.at, me) : CALLS) ? a : best), null)
    if (close !== calling) setCalling(close)
    const met = close && distance(close.front, me) < REACH ? close.who : null
    if (met) Object.assign(spots.spot('moment'), { at: close!.front, face: [-close!.way[0], -close!.way[1]] })
    if (met !== (s.met?.who ?? null)) useLife.setState({ met: met && { who: met, said: -1 } })
  })
  useEffect(() => () => useLife.setState({ met: null }), [])

  // Eye to eye while they talk.
  const talking = useLife((s) => s.panel === 'moment' && s.met?.who.id), phone = useThree((s) => s.size.height > s.size.width)
  useEffect(() => {
    const one = all.find((a) => a.who.id === talking)
    if (!one) return
    const { at, way } = one, eye = before(city, at, Math.atan2(way[1], way[0])), up = city.ground.heightAt(...at) + PAVEMENT, dx = at[0] - eye[0], dz = at[1] - eye[1], side = phone ? 0 : 0.42 / Math.hypot(dx, dz)
    useGame.getState().set({ hidden: true })
    view.shot = { eye: [eye[0], up + 1.55, eye[1]], look: [at[0] - dz * side, up + (phone ? 1.12 : 1.42), at[1] + dx * side] }
    return () => { view.shot = null; useGame.getState().set({ hidden: false }) }
  }, [talking, all, city, phone])

  const busy = useLife((s) => !!s.panel || !!s.life?.report), photo = useGame((s) => s.photo)
  return (
    <>
      {all.filter((a) => here.includes(a.who)).map(({ who, at, way, beside, turned, there }) => (
        <group key={who.id}>
          <Someone city={city} material={crowd} kind={who.kind} colour={who.colour} at={at} way={way} pose={who.pose} id={`up here ${who.id}`} raised there={there} />
          {who.company?.map((kind, i) => <Someone key={i} city={city} material={crowd} kind={kind} colour={COATS[i % COATS.length]} at={beside} way={turned} pose="wait3" id={`with ${who.id}`} raised there={there} />)}
        </group>
      ))}
      {calling && !busy && !photo && <Html position={[calling.at[0], city.ground.heightAt(...calling.at) + PAVEMENT + 2, calling.at[1]]} center zIndexRange={[6, 0]} style={{ pointerEvents: 'none' }}><p className={BUBBLE}>{calling.who.call}</p></Html>}
    </>
  )
}
