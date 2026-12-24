/** "Test my phone": runs the player up Long Street for half a minute and times every frame. */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { City } from '../city/data'
import { input, player, trial } from '../store'
import { useLife } from '../life/store'
import { wayUp } from './wayup'

/** Seconds that are timed, after a few to let the street settle. */
export const LONG = 30
const SETTLE = 3

export function Trial({ city }: { city: City }) {
  const way = useMemo(() => wayUp(city), [city]), run = useRef({ last: 0, gone: 0, next: 0 })
  useEffect(() => {
    const [[x, z], b] = [way[0], way[8]]
    Object.assign(player, { x, z, y: city.ground.heightAt(x, z), facing: Math.atan2(b[0] - x, z - b[1]) })
    input.yaw = player.facing
    input.pitch = 0.08
    run.current = { last: 0, gone: 0, next: 0 }
    return () => { Object.assign(input, { x: 0, y: 0, run: false }) }
  }, [city, way])
  // Before the player moves, so the step is taken in the same frame.
  useFrame(({ gl }) => {
    const r = run.current, now = performance.now(), took = r.last ? now - r.last : 0
    if (useLife.getState().journey) return
    r.last = now
    r.gone += took / 1000
    if (r.gone > SETTLE && took) trial.frames.push(took)
    trial.left = Math.min(LONG, LONG + SETTLE - r.gone)
    if (trial.left <= 0) { trial.drawn = gl.getPixelRatio(); return trial.done() }
    // Heads for a point just ahead, and looks around a little on the way.
    while (r.next < way.length - 1 && Math.hypot(way[r.next][0] - player.x, way[r.next][1] - player.z) < 2) r.next++
    const [x, z] = way[r.next], heading = Math.atan2(x - player.x, player.z - z), glance = Math.sin(r.gone * 0.7) * 0.5
    const turn = ((heading + glance - input.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI
    input.yaw += turn * Math.min(1, (Math.min(took, 100) / 1000) * 3)
    const going = r.next < way.length - 1
    Object.assign(input, { x: going ? Math.sin(heading - input.yaw) : 0, y: going ? Math.cos(heading - input.yaw) : 0, run: true })
  }, -2)
  return null
}
