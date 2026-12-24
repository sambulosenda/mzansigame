/** Bo-Kaap's street poles, with the power lines strung between them. */
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import type { City } from './data'
import { onRoad, once } from './layout'
import { Mesher, hex } from './mesher'
import type { V3 } from './mesher'
import { walkLine } from './props'
import { LAYER } from './surfaces'

const TIMBER = hex(0x6f6459), WIRE = hex(0x2b2c2e), HIGH = 8.6
/** Which streets still have their lines overhead, and the side the poles stand on, looking along the mapped line. */
const LINES: [name: string, side: 1 | -1][] = [['Chiappini Street', 1], ['Wale Street', -1], ['Dorp Street', -1], ['Rose Street', 1], ['Longmarket Street', 1], ['Pentz Street', 1]]
/** Uphill of Buitengracht Street, as far as the houses go. */
const inBoKaap = ([x, z]: Pt) => x + z * 0.93 < -352 && x > -520 && z < 0 && z > -470

export type Pole = { at: V3; dir: Pt; run: number }

export const poles = once((city: City): Pole[] => {
  const out: Pole[] = []
  LINES.forEach(([name, side], n) => {
    for (const s of city.streets) {
      if (s.name !== name || s.kind !== 'road') continue
      walkLine(s.line, 27, ([x, z], [dx, dz]) => {
        const off = (s.width / 2 + 0.4) * side, p: Pt = [x - dz * off, z + dx * off]
        if (!inBoKaap(p) || out.some((o) => distance([o.at[0], o.at[2]], p) < 15)) return
        const y = city.ground.heightAt(...p), on = onRoad(city, p, (o) => o.kind !== 'foot')
        if (city.collider.solidAt(p[0], y + 1, p[1]) || (on && on.d < on.street.width / 2 + 0.25)) return
        out.push({ at: [p[0], y, p[1]], dir: [dx, dz], run: n })
      }, 9)
    }
  })
  return out
})

export function addWires(city: City, area: (x: number, z: number) => { m: Mesher }) {
  const all = poles(city), arm = [-0.75, -0.25, 0.25, 0.75]
  /** Where wire `k` is tied on. Arms are turned across the street. */
  const tie = ({ at, dir }: Pole, k: number): V3 => [at[0] - dir[1] * arm[k], at[1] + HIGH - 0.22, at[2] + dir[0] * arm[k]]
  all.forEach((p, i) => {
    const [x, y, z] = p.at, { m } = area(x, z), across: Pt = [-p.dir[1], p.dir[0]]
    m.column([x, y, z], 0.13, 0.085, HIGH, TIMBER, 8, true, LAYER.planks)
    m.box([x, y + HIGH - 0.45, z], across, [1.75, 0.1, 0.1], TIMBER, 'fblrtu', LAYER.planks)
    arm.forEach((_, k) => { const t = tie(p, k); m.column([t[0], t[1] - 0.13, t[2]], 0.035, 0.03, 0.15, hex(0xd8d4c8), 5, true, LAYER.gloss) })
    // On to the next pole of the same street.
    const next = all.filter((q, j) => j !== i && q.run === p.run && (q.at[0] - x) * p.dir[0] + (q.at[2] - z) * p.dir[1] > 8)
      .sort((a, b) => distance([a.at[0], a.at[2]], [x, z]) - distance([b.at[0], b.at[2]], [x, z]))[0]
    if (!next || distance([next.at[0], next.at[2]], [x, z]) > 48) return
    const flip = next.dir[0] * p.dir[0] + next.dir[1] * p.dir[1] < 0
    arm.forEach((_, k) => {
      const a = tie(p, k), b = tie(next, flip ? 3 - k : k), at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * (0.55 + k * 0.05), a[2] + (b[2] - a[2]) * t], w = 0.011
      for (let j = 0; j < 7; j++) {
        const [q, r] = [at(j / 7), at((j + 1) / 7)], up = (v: V3, d: number): V3 => [v[0], v[1] + d, v[2]]
        m.quad(up(q, -w), up(r, -w), up(r, w), up(q, w), WIRE, LAYER.metal)
        m.quad(up(r, -w), up(q, -w), up(q, w), up(r, w), WIRE, LAYER.metal)
      }
    })
  })
}
