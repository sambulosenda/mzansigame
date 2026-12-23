/** Robots (traffic lights): which way may go, and when. Lenses and traffic both read this, so they always agree. */
export type Signal = 'go' | 'slow' | 'stop'

/** Streets that run up and down the hill beside Long Street take one turn, and the streets across them take the other. */
const HILL = /^(Lower |Upper )?(Long|Loop|Bree|Breë|Burg|Adderley|Buitengracht|Rose|Chiappini|Parliament|Plein|Kloof|Queen Victoria|Buitenkant|Canterbury|Saint John|Saint George)/
/** Seconds: green and orange for the hill, everyone waits, green and orange across, everyone waits. */
const GO = 20, SLOW = 3, CLEAR = 2, ACROSS = 13
export const CYCLE = GO + SLOW + CLEAR + ACROSS + SLOW + CLEAR

/** Real seconds since the page opened. Moved on once a frame by the traffic. */
export const robotClock = { seconds: 0, /** False during load-shedding, when every robot is dark. */ on: true }

/** Where a street is in its turn, starting from green, and how long its green lasts. */
function turnOf(street: string | undefined, seconds: number) {
  const hill = HILL.test(street ?? '')
  return { t: (seconds + (hill ? 0 : SLOW + CLEAR + ACROSS)) % CYCLE, go: hill ? GO : ACROSS }
}

export function robotFor(street: string | undefined, seconds: number): Signal {
  const { t, go } = turnOf(street, seconds)
  return t < go ? 'go' : t < go + SLOW ? 'slow' : 'stop'
}

/** The green man, the red man flashing (finish crossing, but don't start), and the red man. */
export type Man = 'walk' | 'flash' | 'wait'
/** Seconds before a street's cars get green that its green man goes, and that its red man stops flashing. */
const HURRY = 9, OVER = 1.5
/** What the man says to people about to cross this street. */
export function manFor(street: string | undefined, seconds: number): Man {
  const { t, go } = turnOf(street, seconds), left = CYCLE - t
  return t < go + SLOW + CLEAR || left <= OVER ? 'wait' : left > HURRY ? 'walk' : 'flash'
}
/** Seconds until someone can set off across this street. 0 while the green man shows and they have the `need` seconds it takes them. */
export function untilWalk(street: string | undefined, seconds: number, need = 0) {
  const { t, go } = turnOf(street, seconds)
  if (manFor(street, seconds) === 'walk' && CYCLE - t > need + OVER) return 0
  return (go + SLOW + CLEAR - t + CYCLE) % CYCLE
}
