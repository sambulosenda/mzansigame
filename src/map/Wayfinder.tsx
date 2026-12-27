/** Works out the way to the place picked on the map, or else to the next goal, for the maps and the yellow arrow. */
import { labelOf } from '../life/label'
import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { compass } from '../life/compass'
import type { Guide } from '../life/guide'
import type { Spot } from '../life/places'
import { aboard, say, useLife } from '../life/store'
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { player } from '../store'
import { THERE, pick, picked, useAtlas, way } from './atlas'

/** Seconds between looks at the way. */
const EVERY = 0.2

export function Wayfinder({ spots, goal, guide }: { spots: Spot[]; /** What the game suggests next. */ goal: () => Spot | null; /** Leads round the buildings. Without it the way is a straight line. */ guide?: Pick<Guide, 'trail'> }) {
  const wait = useRef(0)
  useEffect(() => {
    useAtlas.setState({ spots, to: null })
    return () => { useAtlas.setState({ spots: [], to: null }); Object.assign(way, { line: [], goal: null }) }
  }, [spots])
  useFrame((_, dt) => {
    if ((wait.current -= Math.min(dt, EVERY)) > 0) return
    wait.current = EVERY
    const s = useLife.getState(), mine = picked(), to = mine ?? (s.life ? goal() : null), here: Pt = [player.x, player.z]
    // During a round the taxi keeps its own distance to the next stop.
    if (!to || s.life?.trip) { way.line = []; way.goal = null; return }
    if (mine && !aboard(s) && distance(here, mine.at) < THERE) { pick(null); say(`You’re at ${labelOf(mine, s.life).replace(/^Your /, 'your ')}.`); return }
    const line = guide ? guide.trail(here, to.at) : [here, to.at], next = line[1]
    let gap = 0
    for (let i = 1; i < line.length; i++) gap += distance(line[i - 1], line[i])
    // Nobody walks while they ride, so only the place itself shows.
    Object.assign(way, { line: aboard(s) ? [] : line, goal: to.at })
    Object.assign(compass, { gap, bearing: Math.atan2(next[0] - here[0], here[1] - next[1]) })
  })
  return null
}
