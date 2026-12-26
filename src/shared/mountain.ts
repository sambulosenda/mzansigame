/** Shape of the files behind the top of Table Mountain. Metres unless noted; rings and lines are packed in decimetres like the rest of the map. */
import { MOUNTAIN_HORIZON, MOUNTAIN_VIEW } from './terrain'
import { toWorld } from './projection'
import type { MountainFile } from './format'

type Box = { x0: number; z0: number; x1: number; z1: number }
const boxOf = (b: typeof MOUNTAIN_VIEW): Box => { const [x0, z0] = toWorld([b.west, b.north]), [x1, z1] = toWorld([b.east, b.south]); return { x0, z0, x1, z1 } }
/** The three pictures the land wears: the city in detail, everything round it, and the horizon. */
export const PICTURES = { city: { x0: -4400, z0: -2700, x1: 2768, z1: 4468 }, near: boxOf(MOUNTAIN_VIEW), far: boxOf(MOUNTAIN_HORIZON) } satisfies Record<string, Box>
export type PictureName = keyof typeof PICTURES

/** What is seen from up there. */
export type ViewFile = {
  near: MountainFile; far: MountainFile
  /** Every building as one block, the ones that show most first. Half metres, degrees, and a roof: 0 flat, else how steep in tenths. */
  homes: { x: number[]; z: number[]; long: number[]; wide: number[]; turn: number[]; base: number[]; high: number[]; roof: number[] }
  /** Clumps of trees between them: half metres, and metres. */
  trees: { x: number[]; z: number[]; y: number[]; r: number[] }
  /** Street lamps, for after dark: half metres, and metres. */
  lamps: { x: number[]; z: number[]; y: number[] }
}

export type WayKind = 'path' | 'steps' | 'wild'
/** What stands and lies at the top and round the lower station. */
export type TopFile = {
  /** The edge of the cliffs, with the drop on the left. */
  rim: number[]
  ways: { k: WayKind; w: number; p: number[] }[]
  walls: number[][]; fences: number[][]; bridges: number[][]
  /** Beds of fynbos, and bare rock. */
  heath: number[][]; rock: number[][]
  benches: number[]; bins: number[]; boards: number[]; views: number[]
  /** Outlines of the buildings. */
  station: number[]; cafe: number[]; shop: number[]; toilets: number[]; lower: number[]; hall: number[]; huts: number[][]
  /** Tafelberg Road, and the footway beside it. */
  road: number[]; footway: number[]
}
