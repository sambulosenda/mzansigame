/** What the street sounds like at each hour. Kept apart from the player so it can be tested. */
import { NOON, SUNDAY } from '../life/rules'

const between = (h: number, from: number, to: number, soft = 0.5) => Math.max(0, Math.min(1, (h - from) / soft, (to - h) / soft))
export const busy = (h: number) => 0.3 + 0.7 * between(h, 6, 23, 2.5)
/** Traders set up from eight and pack up by late afternoon. */
export const market = (h: number) => between(h, 7.5, 17.5, 1)
/** Shops play music by day; the bars take over at night. */
export const shopMusic = (h: number) => between(h, 8.5, 18.5, 0.5)
export const barMusic = (h: number) => between(h, 16.5, 24.5, 1.5)
/** Hadedas shout at first light and again on the way home. */
export const hadedas = (h: number) => Math.max(between(h, 5.5, 8.5, 0.5), between(h, 17, 19.5, 0.5) * 0.7)
export const gulls = (h: number) => between(h, 6, 19, 1)

/** The gun is fired at noon every day but Sunday. Sleeping past it, or skipping a whole day, doesn't count. */
export const gunBetween = (day: number, was: number, now: number) => day !== SUNDAY && was < NOON && now >= NOON && now - was <= 60
