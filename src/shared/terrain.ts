import { toWorld } from './projection'

/** The mountain backdrop and its satellite picture cover this box. */
export const TERRAIN = { west: 18.365, south: -33.985, east: 18.475, north: -33.89 }
/** What is seen from the top of the mountain: close by, and out to the horizon. */
export const MOUNTAIN_VIEW = { west: 18.34, south: -33.99, east: 18.52, north: -33.87 }
export const MOUNTAIN_HORIZON = { west: 18.02, south: -34.38, east: 18.92, north: -33.46 }
/** What is seen from Chapman's Peak Drive close by. The horizon is the mountain's. */
export const COAST_VIEW = { west: 18.29, south: -34.165, east: 18.42, north: -34.015 }

const [x0, z0] = toWorld([TERRAIN.west, TERRAIN.north]), [x1, z1] = toWorld([TERRAIN.east, TERRAIN.south])
export const TERRAIN_BOX = { x0, z0, x1, z1 }
