/** Shape of the files the pipeline writes and the game reads. Lengths are decimetres unless noted. */
export const KINDS = ['shop', 'victorian', 'deco', 'office', 'tower', 'bokaap', 'house', 'civic', 'plain', 'flats'] as const
export type Kind = (typeof KINDS)[number]

export const HEROES = [
  'baths', 'palmMosque', 'townHouse', 'methodist', 'sendinggestig', 'lutheran', 'stGeorges', 'mutual', 'auwal', 'standardBank', 'grooteKerk', 'shafee', 'noor', 'imperial',
] as const
export type Hero = (typeof HEROES)[number]

/** What an outside wall faces. */
export const WALL = { party: 0, side: 1, street: 2, longStreet: 3 } as const

export type BuildingRow = {
  /** First corner, then steps from corner to corner. Clockwise seen from above. */
  p: number[]
  /** Ground level at the lowest corner. */
  g: number
  /** Height above `g`. */
  h: number
  /** Index into KINDS. */
  k: number
  /** One WALL digit per edge. */
  w: string
  /** Index into HEROES, for landmarks. */
  hero?: number
}

export type CityFile = {
  source: string
  near: BuildingRow[]
  far: BuildingRow[]
}

/** Points run the way traffic flows where `oneway` is set. */
export type StreetRow = { n?: string; p: number[]; w: number; k: 'road' | 'foot' | 'service'; oneway?: 1 }
export type StreetsFile = {
  streets: StreetRow[]
  /** Long Street as one line, in the direction traffic flows (uphill, towards the mountain). */
  route: number[]
}

/** A walking street, the pavement beside a road, the strip down its middle, or a planted one. */
export type Paving = 'mall' | 'side' | 'median' | 'garden'

export type PropsFile = {
  trees: number[]
  palms: number[]
  lamps: number[]
  signals: number[]
  /** Market stalls: x, z, angle in degrees. */
  stalls: number[]
  minarets: number[]
  /** Where people cross, on the middle line of the road. */
  crossings: number[]
  benches: number[]
  bins: number[]
  bollards: number[]
  stops: { n?: string; x: number; z: number }[]
  squares: number[][]
  greens: number[][]
  /** Brick paving that fills an uneven gap, as matching points down its left and right edges. */
  paved: { k: Paving; l: number[]; r: number[] }[]
  /** Takeaway kiosks and flower stalls: x, z, angle in degrees. */
  kiosks: number[]
  flowers: number[]
  /** Old-style lanterns on walking streets, and tall double lamps down the middle of the road: x, z, angle in degrees. */
  lanterns: number[]
  masts: number[]
  /** The open roof over the flower sellers' passage. */
  flowerMarket: number[]
}

export type GroundFile = {
  /** World metres. */
  x: number; z: number; step: number
  cols: number; rows: number
  /** Decimetres above sea level. */
  y: number[]
}

export type MountainFile = { v: number[]; f: number[] }

/** The sea's edge at Sea Point. Rings and lines are packed like everything else; angles are in degrees. */
export type ShoreFile = {
  /** Top of the sea wall, with the sea on the left. */
  wall: number[]
  /** The middle of the promenade. */
  promenade: number[]
  beaches: number[][]
  /** Where people can walk, and the edge of it behind the first buildings. */
  zone: number[]; limit: number[]
  /** The patterned walk over the Pavilion's changing rooms, and its pools. */
  terrace: number[]; pools: number[][]
  /** Kiosks and toilets beside the promenade, and car parks. */
  huts: number[][]; lots: number[][]
  /** x, z, angle. */
  cars: number[]; seats: number[]
  pines: number[]; bushes: number[]
  /** x, z, and hundredths of the way the arm reaches. */
  lamps: number[]
  /** Flights down to the sand: the opening in the wall, the way the wall runs there, and which way along it they go down. */
  steps: { x: number; z: number; dx: number; dz: number; way: 1 | -1 }[]
  /** Beach Road's two halves, the way traffic runs. */
  out: number[]; back: number[]
  /** Heights of beach, rocks and sea bed in centimetres, in runs along each row, with a digit for how sandy each spot is. */
  grid: { x: number; z: number; step: number; cols: number; rows: { c: number; y: number[]; sand: string }[][] }
}

export function packRing(ring: [number, number][]) {
  const out: number[] = []
  let px = 0, pz = 0
  for (const [x, z] of ring) {
    const ix = Math.round(x * 10), iz = Math.round(z * 10)
    out.push(ix - px, iz - pz)
    px = ix; pz = iz
  }
  return out
}

export function unpackRing(p: number[]) {
  const out: [number, number][] = []
  let x = 0, z = 0
  for (let i = 0; i < p.length; i += 2) out.push([(x += p[i]) / 10, (z += p[i + 1]) / 10])
  return out
}
