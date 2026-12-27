/** Where the sun is and how the street is lit at any time of day. Midsummer in Cape Town: up about 05:30, down about 20:00. */
import { Color, Vector3, Vector4 } from 'three'

type Rgb = [number, number, number]
type Key = { at: number; sun: Rgb; power: number; soft: number; sky: Rgb; haze: Rgb; dusk: Rgb; exposure: number; lamps: number }

const DAY: Omit<Key, 'at'> = { sun: [1, 0.823, 0.597], power: 4.6, soft: 0.95, sky: [1, 1, 1], haze: [0.456, 0.597, 0.745], dusk: [0, 0, 0], exposure: 1.25, lamps: 0 }
const NIGHT: Omit<Key, 'at'> = { sun: [0.45, 0.6, 1], power: 0.3, soft: 0.075, sky: [0.012, 0.018, 0.042], haze: [0.012, 0.017, 0.035], dusk: [0, 0, 0], exposure: 1.9, lamps: 1 }

/** The light through the day. Between 08:00 and 15:30 it is the look the street was designed in, and then it slowly turns to gold. */
const KEYS: Key[] = [
  { at: 0, ...NIGHT }, { at: 4.6, ...NIGHT },
  { at: 5.5, sun: [1, 0.4, 0.16], power: 0, soft: 0.3, sky: [0.3, 0.28, 0.38], haze: [0.3, 0.25, 0.28], dusk: [0.7, 0.3, 0.12], exposure: 1.5, lamps: 0.7 },
  { at: 6.3, sun: [1, 0.6, 0.32], power: 2.6, soft: 0.62, sky: [0.75, 0.7, 0.72], haze: [0.5, 0.47, 0.48], dusk: [0.35, 0.18, 0.07], exposure: 1.32, lamps: 0 },
  { at: 8, ...DAY }, { at: 15.5, ...DAY },
  { at: 17.2, ...DAY, sun: [1, 0.74, 0.46], power: 4.7, sky: [0.98, 0.93, 0.87], haze: [0.47, 0.53, 0.6], dusk: [0.14, 0.07, 0.025] },
  { at: 18.7, sun: [1, 0.66, 0.36], power: 4.4, soft: 0.68, sky: [0.88, 0.72, 0.6], haze: [0.56, 0.45, 0.38], dusk: [0.8, 0.36, 0.1], exposure: 1.25, lamps: 0 },
  { at: 19.6, sun: [1, 0.42, 0.16], power: 3.4, soft: 0.4, sky: [0.5, 0.34, 0.33], haze: [0.52, 0.27, 0.16], dusk: [2.2, 0.72, 0.14], exposure: 1.35, lamps: 0.45 },
  { at: 20.05, sun: [1, 0.28, 0.1], power: 0, soft: 0.24, sky: [0.2, 0.17, 0.27], haze: [0.2, 0.13, 0.15], dusk: [1.2, 0.34, 0.1], exposure: 1.55, lamps: 1 },
  { at: 20.9, ...NIGHT, power: 0.08, soft: 0.09, sky: [0.035, 0.045, 0.1], haze: [0.03, 0.034, 0.06], dusk: [0.08, 0.03, 0.03] },
  { at: 21.6, ...NIGHT }, { at: 24, ...NIGHT },
]
/** Compass bearing: rising in the east, north at midday, setting in the west. */
const BEARING: [number, number][] = [[5.5, 115], [9, 82], [12.75, 0], [15, -42], [18, -92], [20.05, -118]]
/** Height, as a share of the height at 15:00. */
const HEIGHT: [number, number][] = [[5.5, 0], [6.3, 0.16], [9, 0.72], [12.75, 1.2], [15, 1], [17, 0.6], [18.7, 0.28], [19.6, 0.08], [20.05, 0]]

function along(points: [number, number][], h: number) {
  if (h <= points[0][0]) return points[0][1]
  for (let i = 1; i < points.length; i++) {
    const [a, from] = points[i - 1], [b, to] = points[i]
    if (h <= b) return from + ((to - from) * (h - a)) / (b - a)
  }
  return points[points.length - 1][1]
}

/** Light at `minutes` past midnight. `noon` is the sun's height at 15:00, in radians. */
export function lightAt(minutes: number, noon: number) {
  const h = (minutes / 60) % 24, i = Math.max(1, KEYS.findIndex((k) => k.at >= h)), a = KEYS[i - 1], b = KEYS[i], t = (h - a.at) / (b.at - a.at)
  const one = (x: number, y: number) => x + (y - x) * t, three = (x: Rgb, y: Rgb) => x.map((v, k) => one(v, y[k])) as Rgb
  const moon = h < 5.5 || h > 20.05
  return {
    bearing: along(BEARING, h), height: moon ? 0.9 : Math.max(0.03, Math.min(1.35, along(HEIGHT, h) * noon)), moon,
    sun: three(a.sun, b.sun), power: one(a.power, b.power), soft: one(a.soft, b.soft), sky: three(a.sky, b.sky), haze: three(a.haze, b.haze),
    dusk: three(a.dusk, b.dusk), exposure: one(a.exposure, b.exposure), lamps: one(a.lamps, b.lamps),
  }
}

/** Most lamps that light any one spot. The nearest ones to the player are used. */
export const LIT = 10
/** Rooms lit from inside at once. */
export const LIT_ROOMS = 3

/** The south-easter. In town it comes over the mountain and runs down the streets towards the harbour. */
export const WIND = {
  time: { value: 0 },
  /** From 0 to 1, gusts included. */
  strength: { value: 0 },
  /** How much of the tablecloth lies on the mountain. */
  cloud: { value: 1 },
  way: new Vector3(0.69, 0, -0.724),
}

/** Read by every shader that needs to know the time of day. */
export const SKY = {
  /** Direction to the sun, wherever it is. */
  sun: { value: new Vector3(0, 1, 0) },
  turn: { value: 0 },
  tint: { value: new Color(1, 1, 1) },
  haze: { value: new Color(...DAY.haze) },
  dusk: { value: new Color(0, 0, 0) },
  /** Strength of soft light compared with daytime. */
  soft: { value: 1 },
  lamps: { value: 0 },
  /** 1 with the power on, 0 during load-shedding. */
  mains: { value: 1 },
  /** Position and strength of the nearest lamps. */
  /** The lit rooms nearest the player that they can enter. For each, a corner and direction along its front, then its width, depth, floor and brightness. */
  roomAt: { value: Array.from({ length: LIT_ROOMS }, () => new Vector4(0, 0, 1, 0)) }, roomSize: { value: Array.from({ length: LIT_ROOMS }, () => new Vector4()) },
  lit: { value: Array.from({ length: LIT }, () => new Vector4()) },
  exposure: { value: DAY.exposure },
}
