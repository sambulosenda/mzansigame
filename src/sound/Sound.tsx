/** Decides what can be heard from where the player stands, many times a second. */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { atWork, bystanders } from '../city/Bystanders'
import { SKY, WIND } from '../city/daylight'
import type { City } from '../city/data'
import { isMan } from '../city/loft'
import type { Places } from '../life/places'
import { BAND, mallAt } from '../life/mall'
import { gathering } from '../life/nights'
import { STALL } from '../life/rules'
import { fullness } from '../life/Restaurant'
import { shared, useFriends } from '../friends/shared'
import { aboard, inRoom, lookOf, say, tripOf, useLife } from '../life/store'
import type { Panel } from '../life/store'
import { farTaxi } from '../life/FarTaxi'
import { hail } from '../life/Filling'
import { fleet } from '../life/taxis'
import { fright } from '../player/road'
import { toWorld } from '../shared/projection'
import { STRIDE, daytime, input, player, useGame, view } from '../store'
import { barMusic, busy, gulls, gunBetween, hadedas, market, shopMusic } from './day'
import { isReady, listen, muffle, play, prepare, running } from './mixer'
import type { At, Voice } from './mixer'
import type { SoundName } from './synth'
import { CALLS, voiceFor } from './voices'
import type { VoiceName } from './voices'

const [GUN_X, GUN_Z] = toWorld([18.4118, -33.9153])
const GUN: At = { x: GUN_X, y: 120, z: GUN_Z }
const EARS = 1.7

const indoors = (panel: Panel) => panel === 'dorm' || inRoom(panel)

export function Sound({ city, places }: { city: City; places: Places }) {
  const voices = useRef(new Map<string, Voice>())
  const t = useRef({ next: 0, toot: 4, stuck: 0, bird: 5, foot: 0, fright: 0, call: 6, hail: 0 })
  /** When each voice was last heard, so nobody says the same thing twice in a row. */
  const heard = useRef(new Map<VoiceName, number>())
  const crowd = useMemo(() => {
    // One murmur for every handful of stalls.
    const { stalls } = city.props, all: At[] = []
    for (let i = 0; i < stalls.length; i += 3 * 9) { const x = stalls[i] / 10, z = stalls[i + 1] / 10; all.push({ x, y: city.ground.heightAt(x, z) + 1.5, z }) }
    return all.slice(0, 5)
  }, [city])
  const doors = useMemo(() => places.music.map((m) => ({ ...m, spot: { x: m.at[0], y: city.ground.heightAt(...m.at) + 2, z: m.at[1] } })), [city, places])
  const night = useMemo(() => {
    const here = (s: number, t: number): At => { const [x, z] = mallAt(s, t); return { x, y: city.ground.heightAt(x, z) + 1.3, z } }
    return { band: here(BAND.s, BAND.t), talk: [here(15, 1), here(38, -1), here(58, 0)] }
  }, [city])
  // Everyone who calls out to passers-by, and the customers who greet each other.
  const talkers = useMemo(() => {
    const at = (x: number, z: number): At => ({ x, y: city.ground.heightAt(x, z) + 1.6, z }), all = bystanders(city)
    const sellers = all.filter((b) => b.sells).map((b) => ({ at: at(b.x, b.z), lines: CALLS[isMan(b.kind) ? 'man' : 'woman'], joy: false }))
    const [jx, jz] = places.work.at(0.2, -0.55), [fx, fz] = places.seller
    return [...sellers, { at: at(jx, jz), lines: CALLS.woman, joy: true }, { at: at(fx, fz), lines: CALLS.woman, joy: false },
      ...all.filter((b) => !b.sells && b.does === 'talk2' && isMan(b.kind)).map((b) => ({ at: at(b.x, b.z), lines: ['lekker'] as VoiceName[], joy: false }))]
  }, [city, places])
  const generator = useMemo(() => { const [x, z] = city.venue?.outside ?? [0, 0]; return { x, y: city.ground.heightAt(x, z) + 0.6, z } }, [city])
  const above = (x: number, z: number, up: number): At => ({ x, y: city.ground.heightAt(x, z) + up, z })

  useEffect(() => {
    const all = voices.current, making = setInterval(() => { if (!prepare()) clearInterval(making) }, 80)
    return () => { clearInterval(making); all.forEach((v) => v.stop()); all.clear() }
  }, [])

  // One-off sounds that follow from what the player does.
  useEffect(() => {
    let tip = 0
    /** A gaatjie's call: in words where there is a voice for them, or else a whistle. */
    const shout = (text: string, shape: 'man' | 'woman', at: At) => {
      const line = voiceFor(text, shape)
      if (line) heard.current.set(line, performance.now())
      if (!line || !play(line, { gain: 0.7, at, near: 9 })) play('whistle', { gain: 0.45, at, near: 8, rate: 0.95 + Math.random() * 0.1 })
    }
    const stop = useLife.subscribe((s, was) => {
      if (was.brewing && !s.brewing && s.panel === 'coffee') play('plate', { gain: 0.4, indoors: true })
      const went = tripOf(s), before = tripOf(was)
      if (s.shout && s.shout !== was.shout) shout(s.shout.text, lookOf(s).self.shape, above(player.x, player.z, 1.6))
      // A driver who had to brake, in the same words as the message. The hooter gets in first.
      const cross = s.note && s.note !== was.note && voiceFor(s.note.text)
      if (cross) { const at = above(fright.x, fright.z, 1.4); setTimeout(() => play(cross, { gain: 0.8, at, near: 9 }), 700) }
      if (s.order?.stage === 'cooking' && !was.order && s.panel === 'table') play('coming', { gain: 0.6, indoors: true })
      if (s.reply && s.reply !== was.reply && s.panel === 'stall') {
        // Customers take turns, a man and then a woman, as `Shopper` draws them.
        // With friends, the next one has already stepped up by the time the last one's answer is shown.
        const who = s.life?.shift?.served ?? (useFriends.getState().shift?.served ?? STALL.customers) - 1
        const line = voiceFor(s.reply, (who + (s.life?.day ?? 0)) % 2 ? 'woman' : 'man')
        if (line) play(line, { gain: 0.55, indoors: true })
      }
      if (went && before && went.moving !== before.moving) {
        play('slide', { gain: 0.6, indoors: true })
        if (went.moving) setTimeout(() => { if (tripOf()) play('toot', { gain: 0.35, indoors: true }) }, 700)
      }
      if (went && before && went.hands.length < before.hands.length) play('coins', { gain: 0.4, indoors: true })
      if (!s.life || !was.life) return clearTimeout(tip)
      const got = s.life.cash - was.life.cash
      if (got) play(got > 0 ? 'coins' : 'pay', { gain: 0.5, indoors: true })
      if (s.panel !== was.panel && indoors(s.panel) !== indoors(was.panel)) play('door', { gain: 0.6, indoors: true })
      if (s.order?.stage === 'eating' && was.order?.stage === 'cooking') play('plate', { gain: 0.5, indoors: true })
      // The tip is counted just after the machine stops, as a change of its own.
      const tips = s.life.bar?.tips ?? []
      if (tips.length > (was.life.bar?.tips.length ?? 0) && tips[tips.length - 1] > 0) tip = window.setTimeout(() => play('coins', { gain: 0.35, indoors: true }), 350)
      if (aboard(s) !== aboard(was)) play('slide', { gain: 0.7, indoors: true })
      if (s.taxiHere && !was.taxiHere) play('slide', { gain: 0.6, at: above(player.x, player.z, 1) })
      if (s.life.week === was.life.week && s.life.day === was.life.day && gunBetween(s.life.day, was.life.time, s.life.time)) {
        play('gun', { at: GUN, near: 900, fade: 1, indoors: true })
        if (s.life.week === 1) say('Boom! That’s the noon gun on Signal Hill.')
      }
    })
    // With friends, tips come from the street rather than a life.
    const off = useFriends.subscribe((s, was) => {
      if (s.served !== was.served && s.served?.tip) tip = window.setTimeout(() => play('coins', { gain: 0.35, indoors: true }), 350)
      if (s.shift && was.shift && s.shift.sales.length > was.shift.sales.length) play('coins', { gain: 0.45, indoors: true })
      if (s.said === was.said) return
      // Another gaatjie calling.
      for (const w of shared.now?.walkers ?? []) if (!w.area && s.said[w.slot]?.text && s.said[w.slot] !== was.said[w.slot]) shout(s.said[w.slot].text!, s.people.find((p) => p.slot === w.slot)?.self.shape ?? 'man', above(w.x, w.z, 1.6))
    })
    return () => { clearTimeout(tip); stop(); off() }
  }, [city])

  useFrame((_, raw) => {
    const d = running(), c = t.current, all = voices.current
    if (!d) return
    const dt = Math.min(raw, 0.2)

    // A foot lands each half turn of the stride.
    const foot = Math.floor(STRIDE.phase.value / Math.PI)
    if (foot !== c.foot) {
      c.foot = foot
      if (STRIDE.swing.value > 0.2 && !view.shot && !view.ride) play((['step0', 'step1', 'step2', 'step3'] as const)[(foot * 7 + (foot >> 2)) & 3], { gain: 0.4 + 0.2 * STRIDE.swing.value, rate: 0.94 + Math.random() * 0.12 })
    }

    if ((c.next -= dt) > 0) return
    const gone = 0.1 - c.next
    c.next = 0.1
    const started = useGame.getState().started, { riding, waiting, panel } = useLife.getState(), { brewing } = useLife.getState(), h = daytime.minutes / 60
    const powered = SKY.mains.value > 0.5, dining = !!city.venue?.holds(player.x, player.z), full = fullness(daytime.minutes)
    const home = indoors(panel)
    const yaw = view.shot ? Math.atan2(view.shot.look[0] - view.shot.eye[0], view.shot.eye[2] - view.shot.look[2]) : input.yaw
    listen(d, { x: player.x, y: player.y + EARS, z: player.z }, yaw)
    muffle(d, !started ? 0 : home ? 0.45 : dining ? 0.55 : aboard() && !view.shot ? 0.6 : 1)
    if (!started) { all.forEach((v) => v.stop()); all.clear(); return }

    /** Keeps a repeating sound going at this loudness. Starts it when first heard. */
    const keep = (id: string, name: SoundName, gain: number, more: Parameters<typeof play>[1] = {}) => {
      let v = all.get(id)
      if (!v && gain > 0.01 && isReady(name)) { v = play(name, { ...more, loop: true, gain: 0 }) ?? undefined; if (v) all.set(id, v) }
      if (v && gain <= 0.01) { v.stop(); all.delete(id) } else v?.gain(gain, 0.3)
      return v
    }
    /** A line that nobody has said for this many seconds. */
    const pick = (from: VoiceName[], rest: number) => {
      const now = performance.now(), fresh = from.filter((n) => isReady(n) && now - (heard.current.get(n) ?? -1e9) > rest * 1000), line = fresh[Math.floor(Math.random() * fresh.length)]
      if (line) heard.current.set(line, now)
      return line
    }
    const far = (p: { x: number; z: number }) => Math.hypot(p.x - player.x, p.z - player.z)

    keep('hum', 'hum', 0.27 * busy(h) * (powered ? 1 : 0.55))
    const blow = WIND.strength.value
    keep('wind', 'wind', 0.12 + 0.85 * blow * blow)?.rate(0.9 + 0.35 * blow)
    keep('steam', 'steam', panel === 'coffee' && brewing ? 0.35 : 0, { indoors: true })
    // Generators start up where people can't do without.
    keep('generator', 'engine', !powered && full && city.venue && far(generator) < 60 ? 0.5 : 0, { at: generator, near: 4, fade: 1.8, rate: 1.35 })
    crowd.forEach((at, i) => keep(`crowd${i}`, 'chatter', far(at) < 150 ? 0.95 * market(h) : 0, { at, near: 6, fade: 1.6, rate: 0.94 + i * 0.03 }))
    doors.forEach((m, i) => keep(`door${i}`, m.tune, far(m.spot) < 90 ? m.when === 'shop' ? (powered ? 0.4 * shopMusic(h) : 0) : m.when === 'bar' ? (powered ? 0.75 * barMusic(h) : 0) : dining || !full ? 0 : 0.5 : 0, { at: m.spot, near: 3.5, fade: 2, muffle: m.when === 'shop' ? 2600 : 1300 }))

    // First Thursdays: the band, and a street full of talk.
    const { life } = useLife.getState(), busyNight = life ? gathering(life) : 0
    keep('band', 'marimba', busyNight > 0 && far(night.band) < 90 ? 0.8 * Math.min(1, busyNight * 2) : 0, { at: night.band, near: 4, fade: 1.6 })
    night.talk.forEach((at, i) => keep(`night${i}`, 'chatter', busyNight > 0 && far(at) < 110 ? 0.85 * busyNight : 0, { at, near: 6, fade: 1.6, rate: 0.96 + i * 0.04 }))

    // Inside the restaurant its music and talk are all around you.
    keep('song', 'goema', dining && !home && full ? 0.2 : 0, { indoors: true })
    keep('talk', 'diners', dining && !home ? 0.5 * full : 0, { indoors: true })

    keep('far', 'engine', useLife.getState().far ? 0.7 : 0, { at: above(farTaxi.x, farTaxi.z, 0.8), near: 5, fade: 1.5, rate: 0.8 })?.rate(0.8 + farTaxi.speed * 0.085)
    all.get('far')?.move(above(farTaxi.x, farTaxi.z, 0.8))
    let nearest = -1
    fleet.forEach((taxi, i) => {
      const mine = i === riding, gap = far(taxi)
      const v = keep(`taxi${i}`, 'engine', mine ? 0.7 : gap < 130 ? 0.6 : 0, { at: above(taxi.x, taxi.z, 0.8), near: 5, fade: 1.5 })
      v?.rate(0.8 + taxi.speed * 0.085)
      v?.move(above(taxi.x, taxi.z, 0.8))
      if (!mine && (nearest < 0 || gap < far(fleet[nearest]))) nearest = i
    })
    // A driver who had to stand on the brakes leans on the hooter straight after.
    if (c.fright !== fright.id) {
      c.fright = fright.id
      const at = above(fright.x, fright.z, 0.8)
      play('skid', { at, near: 8, gain: 0.6 })
      if (fright.bump !== 'miss') play('thud', { gain: fright.bump === 'knock' ? 0.75 : 0.45, indoors: true })
      setTimeout(() => play('hoot', { at, near: 9, gain: 0.6, rate: 1.08 }), fright.bump === 'miss' ? 250 : 900)
      c.toot = 8
      c.stuck = -4
    }
    // Taxis hoot at anyone who might want a ride, and lean on it when someone stands in the road.
    const taxi = fleet[nearest]
    c.toot -= gone
    c.stuck = taxi?.blocked && !view.shot ? c.stuck + gone : 0
    if (taxi && !aboard() && !view.shot) {
      const at = above(taxi.x, taxi.z, 1), rate = 0.92 + (nearest % 4) * 0.06, gap = far(taxi)
      if (c.stuck > 1.2) { play('hoot', { at, near: 9, gain: 0.55, rate }); c.stuck = -3; c.toot = 8 }
      else if (c.toot < 0 && gap < (waiting >= 0 ? 60 : 38) && taxi.speed > 1) {
        play('toot', { at, near: 9, gain: 0.5, rate })
        if (waiting >= 0 || Math.random() > 0.45) {
          // Its gaatjie leans out and calls, or only whistles if someone called not long ago.
          const line = pick(['kaap', 'kaaptoe'], 25)
          setTimeout(() => { if (!line || !play(line, { at: above(taxi.x, taxi.z, 1.5), near: 9, gain: 0.55, rate: 0.97 + (nearest % 3) * 0.03 })) play('whistle', { at: above(taxi.x, taxi.z, 1.5), near: 8, gain: 0.28, rate }) }, 620)
        }
        c.toot = waiting >= 0 ? 9 : 14 + Math.random() * 16
      }
    }

    // The gaatjie of the taxi filling up on the square, in time with the words over his head.
    if (hail.count !== c.hail) { c.hail = hail.count; if (!panel && !aboard() && !dining && !view.shot && play(hail.line, { at: above(hail.x, hail.z, 1.6), near: 8, gain: 0.6 })) heard.current.set(hail.line, performance.now()) }

    // The nearest seller tries their luck as you walk past.
    if ((c.call -= gone) < 0) {
      c.call = 1
      const near = !panel && !aboard() && !dining && !view.shot && atWork() ? talkers.filter((k) => far(k.at) < 16 && !(k.joy && useFriends.getState().people.some((p) => p.job === 'stall'))).sort((a, b) => far(a.at) - far(b.at)) : []
      for (const who of near) {
        const line = pick(who.lines, 45)
        if (!line || !play(line, { at: who.at, near: 5, gain: 0.6, rate: 0.98 + Math.random() * 0.04 })) continue
        c.call = 9 + Math.random() * 9
        break
      }
    }

    if ((c.bird -= gone) < 0) {
      c.bird = 9 + Math.random() * 22
      const a = Math.random() * Math.PI * 2, out = 25 + Math.random() * 45, at = above(player.x + Math.cos(a) * out, player.z + Math.sin(a) * out, 24)
      if (Math.random() < hadedas(h)) play('hadeda', { at, near: 28, gain: 0.5, rate: 0.95 + Math.random() * 0.1 })
      else if (Math.random() < gulls(h)) play('gull', { at, near: 28, gain: 0.35, rate: 0.9 + Math.random() * 0.2 })
    }
  })
  return null
}
