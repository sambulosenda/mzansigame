import type { Pt } from './geometry'

/** World origin: Long Street level with Greenmarket Square. x = east, z = south, in metres. */
export const ORIGIN = { lon: 18.4187, lat: -33.9228 }

const RAD = Math.PI / 180
const sin2 = Math.sin(ORIGIN.lat * RAD) ** 2
const E2 = 0.00669437999014
const A = 6378137
/** Metres per degree at the origin on the WGS84 ellipsoid. */
const M_LON = (RAD * A * Math.cos(ORIGIN.lat * RAD)) / Math.sqrt(1 - E2 * sin2)
const M_LAT = (RAD * A * (1 - E2)) / (1 - E2 * sin2) ** 1.5
/** Longitude and latitude to world metres (x = east, z = south). */
export const toWorld = ([lon, lat]: number[]): Pt => [(lon - ORIGIN.lon) * M_LON, (ORIGIN.lat - lat) * M_LAT]
export const toLonLat = ([x, z]: Pt): Pt => [ORIGIN.lon + x / M_LON, ORIGIN.lat - z / M_LAT]
