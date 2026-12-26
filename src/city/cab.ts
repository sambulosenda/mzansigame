/** Sizes of the minibus taxi that its inside, its outside and its passengers share. */
import type { Pt } from '../shared/geometry'

/** The doorway behind the front seats, from its front edge to its back edge, and how far the door slides. */
export const DOORWAY = { front: 0.35, back: -0.7, slide: 1.08, out: 0.075 }
/** Height of the taxi's floor and where its passengers sit, nearest the doorway first. */
export const TAXI_FLOOR = 0.4, TAXI_SEATS: Pt[] = [[-0.62, 0.05], [-0.62, 0.55], [-1.42, -0.2]]

/** Where its lamps shine from: how far forward and back, how high, how far out, and how tall the back ones are. */
export const TAXI_LAMPS = { nose: 2.71, tail: -2.71, high: 0.83, back: 0.97, out: 0.6, apart: 0.265, tall: 0.26 }
