/** More people for computers: walkers on the streets around Long Street, and small groups who have stopped to talk. */
import type { Bystander } from '../city/Bystanders'
import type { City } from '../city/data'
import { junctions } from '../city/layout'
import { EXTRAS, WALKERS } from '../city/loft'
import { waits } from '../city/poses'
import { loopRound, thingsInTheWay } from '../city/walks'
import type { Walk } from '../city/walks'
import { seeded } from '../city/buildings'
import { findPlaces } from '../life/places'
import { byMosque } from '../physics/things'
import { boundsOf } from '../player/bounds'
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'

/** People of each kind added to Long Street's own pavements. */
export const ALONG = 3
const BUSY: Record<string, number> = { 'Loop Street': 2, 'Bree Street': 1, 'Wale Street': 1, 'Church Street': 1, 'Longmarket Street': 1, 'Shortmarket Street': 1, 'Castle Street': 1, 'Hout Street': 1, 'Kloof Street': 1, 'Burg Street': 1 }

/** The longest unbroken stretch of a street. */
function stretch(city: City, name: string): { line: Pt[]; width: number } | null {
  let best: { line: Pt[]; width: number } | null = null, most = 60
  let rest = city.streets.filter((s) => s.name === name && s.kind !== 'service')
  while (rest.length) {
    let line = [...rest[0].line]
    const { width } = rest[0]
    rest = rest.slice(1)
    for (let grown = true; grown;) {
      grown = false
      for (const s of rest) {
        const first = s.line[0], last = s.line[s.line.length - 1]
        if (distance(line[line.length - 1], first) < 1) line = [...line, ...s.line.slice(1)]
        else if (distance(line[line.length - 1], last) < 1) line = [...line, ...[...s.line].reverse().slice(1)]
        else if (distance(line[0], last) < 1) line = [...s.line.slice(0, -1), ...line]
        else if (distance(line[0], first) < 1) line = [...[...s.line].reverse().slice(0, -1), ...line]
        else continue
        rest = rest.filter((o) => o !== s); grown = true
        break
      }
    }
    const long = line.reduce((n, p, i) => n + (i ? distance(p, line[i - 1]) : 0), 0)
    if (long > most) { most = long; best = { line, width } }
  }
  return best
}

export function moreWalks(city: City): Walk[] {
  if (city.away) return []
  const things = thingsInTheWay(city.props)
  return Object.entries(BUSY).flatMap(([name, each]) => {
    const s = stretch(city, name)
    return s ? [{ path: loopRound(s.line, s.width / 2 + 1.7, things, city.collider.solidAt), each }] : []
  })
}

/** Two or three people facing each other near the kerb, or someone waiting on their own. */
export function talkers(city: City): Bystander[] {
  if (city.away) return []
  const all = [...WALKERS, ...EXTRAS], out: Bystander[] = [], r = seeded(47, 5), { roomy } = boundsOf(city), meets = junctions(city)
  const spots = (Object.values(findPlaces(city)).flat() as unknown[]).flatMap((p) => { const at = (p as { at?: unknown } | null)?.at; return Array.isArray(at) ? [at as Pt] : [] })
  for (const s of city.streets) {
    if (s.name !== 'Long Street' && !BUSY[s.name ?? '']) continue
    const gap = s.name === 'Long Street' ? 21 : 40
    for (let i = 1; i < s.line.length; i++) {
      const a = s.line[i - 1], b = s.line[i], long = distance(a, b), u: Pt = [(b[0] - a[0]) / long, (b[1] - a[1]) / long]
      for (let d = r() * gap; d < long - 2; d += gap * (0.6 + r() * 0.8)) {
        const side = r() > 0.5 ? 1 : -1, off = s.width / 2 + (s.name === 'Long Street' ? 1.05 : 1.3), many = 1 + Math.floor(r() * 2.6), turn = r() * 6.3, x = a[0] + u[0] * d - u[1] * off * side, z = a[1] + u[1] * d + u[0] * off * side
        const kinds = [r(), r(), r()], does = Math.floor(r() * 9)
        if (byMosque(city, [x, z]) || spots.some((p) => distance(p, [x, z]) < 4) || meets.some((m) => distance(m.at, [x, z]) < s.width / 2 + 7)) continue
        const group = Array.from({ length: many }, (_, k): Bystander => {
          const way = turn + (k / many) * 6.283 + (many > 1 ? (kinds[k] - 0.5) * 0.4 : 0), far = many > 1 ? 0.58 : 0, dx = Math.cos(way), dz = Math.sin(way)
          return { x: x + dx * far, z: z + dz * far, dx: -dx, dz: -dz, kind: all[Math.floor(kinds[k] * all.length)], up: 0, does: many > 1 ? (k === does % many ? 'talk1' : k ? 'talk2' : 'wait0') : waits(does) }
        }).filter((p) => p.kind !== 'runner')
        if (group.every((p) => roomy(p.x, p.z))) out.push(...group)
      }
    }
  }
  return out
}
