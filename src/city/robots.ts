/** Robots (traffic lights): which way may go, and when. Lenses and traffic both read this, so they always agree. */
export type Signal = 'go' | 'slow' | 'stop'

/** Streets that run up and down the hill beside Long Street take one turn, and the streets across them take the other. */
const HILL = /^(Lower |Upper )?(Long|Loop|Bree|Breë|Burg|Adderley|Buitengracht|Rose|Chiappini|Parliament|Plein|Kloof|Queen Victoria|Buitenkant|Canterbury|Saint John|Saint George)/
/** Seconds: green and orange for the hill, everyone waits, green and orange across, everyone waits. */
const GO = 20, SLOW = 3, CLEAR = 2, ACROSS = 13
export const CYCLE = GO + SLOW + CLEAR + ACROSS + SLOW + CLEAR

/** Real seconds since the page opened. Moved on once a frame by the traffic. */
export const robotClock = { seconds: 0, /** False during load-shedding, when every robot is dark. */ on: true }

export function robotFor(street: string | undefined, seconds: number): Signal {
  const hill = HILL.test(street ?? ''), t = (seconds + (hill ? 0 : SLOW + CLEAR + ACROSS)) % CYCLE, go = hill ? GO : ACROSS
  return t < go ? 'go' : t < go + SLOW ? 'slow' : 'stop'
}
