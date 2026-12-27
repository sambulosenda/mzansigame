/** What a visitor sees before they start: a slow glide above Long Street, with Table Mountain behind it and the taxis below. */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { City } from '../city/data'
import { useLife } from '../life/store'
import { daytime, player, view } from '../store'
import type { Film } from '../store'
import { GLIDE } from './glide'
import type { Shot } from './glide'

/** Degrees from one side of a tall screen to the other: the flat top of Table Mountain, with a little to spare. */
const ACROSS = 54, WIDEST = 92
/** Seconds from one end to the other. */
const SLOW = 32
/** Early on a summer evening, when low gold sun rakes across the mountain's cliffs and the roofs. */
const TIME = 18 * 60
/** How far from the street below someone can have wandered before coming back here. */
const NEAR = 40

const between = (a: number, b: number, k: number) => a + (b - a) * k
function along([a, b]: [Shot, Shot], k: number): Film {
  return {
    eye: [between(a.at[0], b.at[0], k), between(a.up, b.up, k), between(a.at[1], b.at[1], k)],
    bearing: (between(a.bearing, b.bearing, k) * Math.PI) / 180, fov: between(a.fov, b.fov, k), high: between(a.high, b.high, k),
  }
}

/** `start` is the spot on Long Street below, whose buildings are drawn in full. `drawn` runs once the view is really on the screen. */
export function Opening({ city, start, drawn }: { city: City; start: () => void; drawn: () => void }) {
  const shape = useThree((s) => s.size.width / s.size.height), wide = shape > 0.9, gone = useRef(0), frames = useRef(0)
  const still = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  useEffect(() => {
    const was = daytime.minutes, { x, z } = player
    start()
    // Coming back from a week or from friends, they may have stopped right here.
    if (Math.hypot(player.x - x, player.z - z) < NEAR) Object.assign(player, { x, z, y: city.ground.heightAt(x, z) })
    daytime.minutes = TIME
    return () => {
      view.film = null
      // A week or a shared street sets its own time.
      if (!useLife.getState().life && daytime.minutes === TIME) daytime.minutes = was
    }
  }, [city, start])
  useFrame((_, dt) => {
    if (!still && frames.current > 3) gone.current += Math.min(dt, 0.05)
    view.film = along(GLIDE[wide ? 'wide' : 'tall'], (1 - Math.cos((gone.current / SLOW) * Math.PI)) / 2)
    if (!wide) view.film.fov = Math.min(WIDEST, (Math.atan(Math.tan((ACROSS * Math.PI) / 360) / shape) * 360) / Math.PI)
    if (++frames.current === 4) drawn()
  }, -1.5)
  return null
}
