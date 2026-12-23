import { unpackRing } from '../shared/format'
import type { CityFile, GroundFile, MountainFile, PropsFile, StreetsFile } from '../shared/format'
import { createGround } from './ground'
import { createCollider } from './collider'
import type { Pt } from '../shared/geometry'

const get = async <T,>(name: string): Promise<T> => {
  const res = await fetch(`./city/${name}.json`)
  if (!res.ok) throw new Error(`Could not load ${name} (${res.status})`)
  return res.json()
}

export async function loadCity() {
  const [ground, mountain, buildings, streets, props] = await Promise.all([
    get<GroundFile>('ground'), get<MountainFile>('mountain'), get<CityFile>('buildings'),
    get<StreetsFile>('streets'), get<PropsFile>('props'),
  ])
  const near = buildings.near.map((b) => ({ ...b, ring: unpackRing(b.p), base: b.g / 10, height: b.h / 10 }))
  const far = buildings.far.map((b) => ({ ...b, ring: unpackRing(b.p), base: b.g / 10, height: b.h / 10 }))
  const lines = streets.streets.map((s) => ({ name: s.n, kind: s.k, width: s.w / 10, line: unpackRing(s.p) as Pt[] }))
  return {
    ground: createGround(ground), mountain, near, far, streets: lines, route: unpackRing(streets.route), props,
    collider: createCollider(near.map((b) => ({ ring: b.ring, top: b.base + b.height }))),
  }
}

export type City = Awaited<ReturnType<typeof loadCity>>
export type Building = City['near'][number]
export type Street = City['streets'][number]
