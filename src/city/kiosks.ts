/** Where the Mall's kiosks stand in the way. Kept apart from their drawing, since the server reads this too. */
import type { Pt } from '../shared/geometry'

/** Half the length and depth of a kiosk, for bumping into. */
export const KIOSK: Pt = [1.7, 1.5]
export const kioskRings = (list: number[]) => Array.from({ length: list.length / 3 }, (_, i): Pt[] => {
  const [x, z, turn] = [list[i * 3] / 10, list[i * 3 + 1] / 10, (list[i * 3 + 2] * Math.PI) / 180], [c, s] = [Math.cos(turn), Math.sin(turn)]
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]): Pt => [x + c * KIOSK[0] * a - s * KIOSK[1] * b, z + s * KIOSK[0] * a + c * KIOSK[1] * b])
})
