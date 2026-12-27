/** Where the opening's camera goes. Kept apart so a test can check that nothing hides the mountain. */

/** Metres east and south, and above the sea. `bearing` is in degrees. */
export type Shot = { at: [number, number]; up: number; bearing: number; fov: number; high: number }
/**
 * Where the glide starts and turns round, for wide and for tall screens. On a tall one the start screen's words cover the lower half, and `fov` gives way to `ACROSS`.
 * The pictures in `public/opening` are its first moment, so draw those again when this changes: see the README.
 */
export const GLIDE: Record<'wide' | 'tall', [Shot, Shot]> = {
  wide: [{ at: [-319, 345], up: 42, bearing: 200, fov: 48, high: 0.42 }, { at: [-313.5, 338.4], up: 43.2, bearing: 197.5, fov: 48, high: 0.42 }],
  tall: [{ at: [-309, 333], up: 44, bearing: 187, fov: 86, high: 0.25 }, { at: [-319, 345], up: 42, bearing: 188, fov: 86, high: 0.26 }],
}
