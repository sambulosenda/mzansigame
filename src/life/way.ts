import type { Pt } from '../shared/geometry'

/** Where the waitress waits, beside the end of the counter. Metres along the front, then in from the street. */
export const REST: Pt = [10.4, 6.3]

/** The way from the counter to a table, round the furniture. */
export function wayTo({ s, t }: { s: number; t: number }): Pt[] {
  if (t > 6) return [REST, [10.7, 6], [s, 6], [s, 6.6]]
  if (s > 12) return [REST, [11.4, 5.8], [14, 5.6], ...(t < 3 ? [[14, 3.2], [s, 3.2], [s, 2.85]] as Pt[] : [[14.2, 5.9], [s, 5.9], [s, 5.75]] as Pt[])]
  if (t > 3) return [REST, [10.4, 5.95], [s, 5.95], [s, 5.5]]
  const gap = [5, 8.2, 11.4].reduce((a, b) => (Math.abs(b - s) < Math.abs(a - s) ? b : a))
  return [REST, [10.4, 5.95], [gap, 5.95], [gap, 3.4], [s, 3.4], [s, 2.7]]
}
