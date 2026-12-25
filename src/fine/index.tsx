/** The high-quality look, for computers. Loaded before the first frame and never on phones. */
import type { FineParts } from '../city/finish'
import { finish } from '../city/finish'
import { SKY } from '../city/daylight'
import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { Color } from 'three'
import { useGame } from '../store'
import { corner, fineCar, fineTaxi, fineTaxiDoor } from './cars'
import { farCar } from './far'
import { Finish } from './Finish'
import { Glow, tonesOf } from './Glow'
import { Grass } from './Grass'
import { Box } from './Box'
import { FRAGMENT, VERTEX, joinShadows, plain } from './shaders'
import { shore, water } from './shore'
import { FINE } from './state'
import { Suns } from './Suns'

/** The photographed sky leans to violet. Over the Cape in summer it is a clearer blue. */
const CLEAR = new Color(0.8, 1.06, 1.16)
function Sky() {
  useFrame(() => { SKY.tint.value.lerp(tone.copy(SKY.tint.value).multiply(CLEAR), 1 - SKY.lamps.value) }, -0.7)
  return null
}
const tone = new Color()

const Look: FineParts['Look'] = ({ city, assets, near, ground, fixtures, street }) => {
  const rain = useGame((s) => s.rain)
  FINE.wet.value = rain ? 1 : 0
  const tones = useMemo(() => tonesOf(assets), [assets])
  return <><Sky /><Grass ground={ground} tones={tones} /><Suns /><Glow city={city} assets={assets} near={near} ground={ground} fixtures={fixtures} /><Box city={city} street={street} /><Finish /></>
}

export function prepare() {
  joinShadows()
  finish.parts = { uniforms: FINE, vertex: VERTEX, fragment: FRAGMENT, plain, shore, water, car: fineCar, farCar, taxi: fineTaxi, taxiDoor: fineTaxiDoor, corner, Look }
}
