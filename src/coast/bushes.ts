/** Fynbos beside the road, near enough to the car to be seen as plants. Growing it all at once would be millions of leaves, so each stretch has its own and only the near ones are drawn. */
import { InstancedBufferAttribute, InstancedBufferGeometry, Sphere, Vector3 } from 'three'
import { seeded } from '../city/buildings'
import { shape } from '../mountain/plants'
import type { Kind } from '../mountain/plants'
import { STRETCH } from './built'
import type { Ground } from './ground'
import type { Bed, Road } from './road'

const SHORT = STRETCH / 4
export function buildBushes(road: Road, ground: Ground, phone: boolean) {
  const shapes = { restio: shape('restio', false), bush: shape('bush', !phone), crassula: shape('crassula', false) }, r = seeded(47, 11), b = {} as Bed, out: { g: InstancedBufferGeometry; kind: Kind; at: Vector3 }[] = []
  const each = phone ? 70 : 230
  for (let from = 0; from < road.length; from += SHORT) {
    const lists: Record<Kind, number[]> = { restio: [], bush: [], crassula: [] }
    for (let k = 0; k < each; k++) {
      const d = from + r() * SHORT
      road.at(d, b)
      const sea = r() < 0.5, off = 1.6 + r() ** 1.7 * 34, o = sea ? b.r + off + 0.6 : -b.l - off, x = b.x - b.dz * o, z = b.z + b.dx * o, y = ground.heightAt(x, z)
      if (y === null || y < 3 || Math.abs(d - road.toll) < 40 && Math.abs(o) < 18) continue
      // Nothing stands between the lookout and the sunset.
      if (sea && Math.abs(d - road.lookout) < 34) continue
      // Another bend of the same road may pass here.
      const near = road.nearest(x, z), bed = road.at(near.d)
      if (near.o > -bed.l - 1.2 && near.o < bed.r + 1.4) continue
      const slope = Math.hypot((ground.heightAt(x + 0.7, z) ?? y) - y, (ground.heightAt(x, z + 0.7) ?? y) - y) / 0.7
      // On a cliff only the ledges hold something.
      if (slope > 1.5 && r() > 0.12 || slope > 0.8 && r() > 0.55) continue
      const u = r(), kind: Kind = u < 0.33 ? 'restio' : u < 0.985 ? 'bush' : 'crassula', size = kind === 'bush' ? 0.45 + r() ** 2 * 1.7 : 0.5 + r() * 0.6
      lists[kind].push(x, y - 0.1 - slope * size * 0.16, z, size)
    }
    for (const kind of Object.keys(lists) as Kind[]) {
      const list = lists[kind], n = list.length / 4, s = shapes[kind]
      if (!n) continue
      const g = new InstancedBufferGeometry(), at = new Vector3()
      for (const name of ['position', 'normal', 'tone']) g.setAttribute(name, s.attributes[name])
      g.setIndex(s.index); g.setAttribute('at', new InstancedBufferAttribute(new Float32Array(list), 4)); g.instanceCount = n
      for (let i = 0; i < n; i++) at.add(new Vector3(list[i * 4], list[i * 4 + 1], list[i * 4 + 2]))
      at.divideScalar(n)
      g.boundingSphere = new Sphere(at, 85)
      out.push({ g, kind, at })
    }
  }
  return out
}
