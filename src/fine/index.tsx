/** The high-quality look, for computers. Loaded before the first frame and never on phones, which get `src/phone`. */
import type { FineParts } from '../city/finish'
import { finish } from '../city/finish'
import { SKY } from '../city/daylight'
import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { Color } from 'three'
import { useGame } from '../store'
import { car, distantCar, loadCars } from './models'
import { Clutter } from './Clutter'
import { Finish } from './Finish'
import { Glow, tonesOf } from './Glow'
import { Grass } from './Grass'
import { Box } from './Box'
import { FRAGMENT, PERSON, VERTEX, joinShadows, plain } from './shaders'
import { loadRooms } from './rooms'
import { EXTRAS } from '../city/loft'
import { ALONG, moreWalks, talkers } from './crowds'
import { mountainFor } from './cliffs'
import { blankWall, drainpipe } from './walls'
import { shore, water } from './shore'
import { FINE } from './state'
import { Suns } from './Suns'
import { GROWN, Trees } from './Trees'

/** The photographed sky leans to violet. Over the Cape in summer it is a clearer blue. */
const CLEAR = new Color(0.92, 1.02, 1.07)
function Sky() {
  useFrame(() => { SKY.tint.value.lerp(tone.copy(SKY.tint.value).multiply(CLEAR), 1 - SKY.lamps.value) }, -0.7)
  return null
}
const tone = new Color()

const Look: FineParts['Look'] = ({ city, assets, near, ground, fixtures, street }) => {
  const rain = useGame((s) => s.rain)
  FINE.wet.value = rain ? 1 : 0
  const tones = useMemo(() => tonesOf(assets), [assets])
  return <><Sky /><Grass ground={ground} tones={tones} /><Clutter city={city} /><Trees city={city} /><Suns /><Glow city={city} assets={assets} near={near} ground={ground} fixtures={fixtures} /><Box city={city} street={street} /><Finish /></>
}

export async function prepare() {
  // Until they arrive, or if they don't, windows show the plain rooms phones have.
  loadRooms().catch(() => {})
  joinShadows()
  finish.parts = { uniforms: FINE, vertex: VERTEX, fragment: FRAGMENT, plain, shore, water, mountain: mountainFor('computer'), car, farCar: distantCar, blankWall, drainpipe, trees: GROWN, person: PERSON, kinds: EXTRAS, along: ALONG, walks: moreWalks, talkers, Look }
  // Cars are built once, so theirs have to be here before the street is. It comes in with the street's own files.
  await loadCars().catch(() => {})
}
