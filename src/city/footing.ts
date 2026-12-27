/** What people bump into, worked out from the shapes that are drawn, so nothing in the street can be left out by mistake. */
import { inside } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { Collider, Solid } from './collider'
import type { Block, V3 } from './mesher'

/** Above the ground: the most anyone steps over, and the lowest they walk under. */
const SHIN = 0.32, OVERHEAD = 1.75
/** Metres something has to rise above what it stands on to be in the way of someone up there. */
const TALLER = 0.25
/** The highest top anyone gets onto with a jump. */
export const HOP = 0.7

const round = (x: number, z: number, r: number) => Array.from({ length: 6 }, (_, i): Pt => [x + Math.cos((i * Math.PI) / 3) * r, z + Math.sin((i * Math.PI) / 3) * r])
export const trunk = (at: V3, r: number): Block => ({ ring: round(at[0], at[2], r), y0: at[1], y1: at[1] + 4 })
/** Someone who stays where they are. */
export const person = (x: number, z: number, when?: () => boolean): Solid => ({ ring: round(x, z, 0.24), top: 1e4, when })

/** The solid footprints among some drawn blocks. Those flush with a wall that is solid already are left out. */
export function footings(blocks: Block[], heightAt: (x: number, z: number) => number, walls?: Collider): Solid[] {
  const size = ({ ring }: Block) => Math.max(...ring.map((p) => Math.hypot(p[0] - ring[0][0], p[1] - ring[0][1])))
  const kept: { ring: Pt[]; x: number; z: number; r: number; lid: number }[] = [], cells = new Map<string, typeof kept>()
  const cell = (x: number, z: number) => `${Math.floor(x / 6)},${Math.floor(z / 6)}`
  // Biggest first, so the goods on a table disappear into the table.
  for (const b of blocks.filter(({ ring, y0, y1 }) => { const ground = ring.map((p) => heightAt(...p)); return y1 > Math.min(...ground) + SHIN && y0 < Math.max(...ground) + OVERHEAD }).sort((a, b) => size(b) - size(a))) {
    if (walls && b.ring.every(([x, z]) => !walls.clear(x, z, 0.25))) continue
    const x = b.ring.reduce((s, p) => s + p[0], 0) / b.ring.length, z = b.ring.reduce((s, p) => s + p[1], 0) / b.ring.length, key = cell(x, z), near = cells.get(key) ?? []
    // What stands well above the top of it stays, such as the back of a bench or a tree in its box, for whoever jumps up there.
    if (near.some((k) => (k.lid > b.y1 - TALLER || k.lid > heightAt(k.x, k.z) + HOP) && b.ring.every((p) => inside(p, k.ring)))) continue
    const one = { ring: b.ring, x, z, r: size(b), lid: b.y1 }
    kept.push(one)
    cells.set(key, [...near, one])
  }
  return kept.map(({ ring, lid }) => ({ ring, top: 1e4, lid }))
}
