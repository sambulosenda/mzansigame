/** What the promenade sounds like: the sea above all, then wind, gulls, traffic and the player's own feet. */
import { me } from '../player/me'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { WIND } from '../city/daylight'
import { distance, nearestOnSegment } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { busy, gulls } from '../sound/day'
import { isReady, listen, muffle, play, prepare, running } from '../sound/mixer'
import type { Voice } from '../sound/mixer'
import type { SoundName } from '../sound/synth'
import { STRIDE, daytime, input, player, useGame } from '../store'
import { farTaxi } from '../life/FarTaxi'
import { aboard, useLife } from '../life/store'
import type { Shore } from './load'

export function SeaSound({ shore }: { shore: Shore }) {
  const voices = useRef(new Map<string, Voice>()), t = useRef({ next: 0, bird: 3, foot: 0 })
  const step = useMemo(() => shore.wall.map((p, i): [Pt, Pt] => [shore.wall[Math.max(0, i - 1)], p]).slice(1), [shore])
  useEffect(() => {
    const all = voices.current, making = setInterval(() => { if (!prepare()) clearInterval(making) }, 80)
    const stop = useLife.subscribe((s, was) => { if (s.life && was.life && s.life.cash < was.life.cash) play('pay', { gain: 0.5, indoors: true }); if (aboard(s) !== aboard(was)) play('slide', { gain: 0.7, indoors: true }) })
    return () => { clearInterval(making); stop(); all.forEach((v) => v.stop()); all.clear() }
  }, [])
  useFrame((_, raw) => {
    const d = running(), c = t.current, all = voices.current
    if (!d) return
    const foot = Math.floor(STRIDE.phase.value / Math.PI)
    if (foot !== c.foot) {
      c.foot = foot
      const soft = !shore.onLand(player.x, player.z)
      if (STRIDE.swing.value > 0.2) play((['step0', 'step1', 'step2', 'step3'] as const)[(foot * 7 + (foot >> 2)) & 3], { gain: me.deep > 0.05 ? 0.06 : soft ? 0.22 : 0.42 + 0.2 * STRIDE.swing.value, rate: (soft ? 0.62 : 0.94) + Math.random() * 0.12 })
    }
    if ((c.next -= Math.min(raw, 0.2)) > 0) return
    const gone = 0.1 - c.next
    c.next = 0.1
    const started = useGame.getState().started, h = daytime.minutes / 60, blow = WIND.strength.value
    listen(d, { x: player.x, y: player.y + 1.7, z: player.z }, input.yaw)
    muffle(d, !started ? 0 : aboard() ? 0.6 : 1)
    if (!started) { all.forEach((v) => v.stop()); all.clear(); return }
    const keep = (id: string, name: SoundName, gain: number, more: Parameters<typeof play>[1] = {}) => {
      let v = all.get(id)
      if (!v && gain > 0.01 && isReady(name)) { v = play(name, { ...more, loop: true, gain: 0 }) ?? undefined; if (v) all.set(id, v) }
      v?.gain(gain, 0.3)
      return v
    }
    const by = { x: farTaxi.x, y: player.y + 0.8, z: farTaxi.z }, engine = keep('far', 'engine', useLife.getState().far ? 0.7 : 0, { at: by, near: 5, fade: 1.5, rate: 0.8 })
    engine?.rate(0.8 + farTaxi.speed * 0.085)
    engine?.move(by)
    // The nearest stretch of surf, a little way out from the wall, and one either side of it.
    let best = Infinity, at: Pt = [player.x, player.z], u: Pt = [1, 0]
    for (const [a, b] of step) { const q = nearestOnSegment([player.x, player.z], a, b), gap = distance(q, [player.x, player.z]); if (gap < best) { best = gap; at = q; const l = distance(a, b) || 1; u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l] } }
    for (const [i, along] of [-70, 0, 75].entries()) {
      const spot = { x: at[0] + u[0] * along + u[1] * 32, y: 0.5, z: at[1] + u[1] * along - u[0] * 32 }
      keep(`surf${i}`, 'surf', (along ? 0.6 : 0.95) * (0.85 + 0.4 * blow), { at: spot, near: 22, fade: 1.1, rate: 0.94 + i * 0.05 })?.move(spot)
    }
    keep('wind', 'wind', 0.2 + 0.85 * blow * blow)?.rate(0.9 + 0.35 * blow)
    keep('hum', 'hum', 0.14 * busy(h))
    if ((c.bird -= gone) < 0) {
      c.bird = 4 + Math.random() * 11
      const a = Math.random() * Math.PI * 2, out = 20 + Math.random() * 45
      if (Math.random() < gulls(h)) play('gull', { at: { x: player.x + Math.cos(a) * out, y: player.y + 14, z: player.z + Math.sin(a) * out }, near: 26, gain: 0.4, rate: 0.88 + Math.random() * 0.24 })
    }
  })
  return null
}
