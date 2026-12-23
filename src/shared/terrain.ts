import { toWorld } from './projection'

/** The mountain backdrop and its satellite picture cover this box. */
export const TERRAIN = { west: 18.365, south: -33.985, east: 18.475, north: -33.89 }
const [x0, z0] = toWorld([TERRAIN.west, TERRAIN.north]), [x1, z1] = toWorld([TERRAIN.east, TERRAIN.south])
export const TERRAIN_BOX = { x0, z0, x1, z1 }
