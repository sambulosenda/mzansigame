/** How long people's steps are at every speed. Phase 0 of a stride is the left heel landing. */

/** Metres covered by one full stride, left and right, at a speed in metres a second. */
export const strideLength = (speed: number) => (speed < 5 ? 0.75 + 0.534 * speed : 3.42 + 0.35 * (speed - 5))
/** How far through its stride a body moves, in radians, after covering `metres`. */
export const strideTurn = (metres: number, speed: number) => (metres / strideLength(speed)) * Math.PI * 2

/** Which part of the body a corner belongs to, stored in `limb.x`. The sign is the side. */
export const PART = { body: 0, leg: 1, arm: 2, skirt: 3 }
