/** Keeps the bounced light up to date as the player walks and the sun moves, a little work each frame. */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DataTexture, FloatType, NearestFilter, RedFormat, Vector3 } from 'three'
import type { DirectionalLight } from 'three'
import type { BufferGeometry } from 'three'
import type { NearTile } from '../city/buildings'
import type { City } from '../city/data'
import type { Assets } from '../city/assets'
import { LAYER, LAYER_GAIN } from '../city/surfaces'
import { player } from '../store'
import { createBounce } from './bounce'
import { mainWay } from './measure'
import { FINE } from './state'
import { Voxels, frameAt } from './voxels'
import type { Frame, Tones } from './voxels'

/** Metres walked before the block is laid out again round the player, and the change in the sun's direction that is worth a new round. */
const WALKED = 26, TURNED = 0.025

/** What each surface gives back on average, from its own picture. */
export function tonesOf({ surfaces }: Assets): Tones {
  const { data, width } = surfaces.colour.image as unknown as { data: Uint8Array; width: number }, each = width * width * 4
  const scans = LAYER_GAIN.map((gain, id) => {
    const sum = [0, 0, 0], to = id * each
    let n = 0
    for (let i = to; i < to + each; i += 4 * 1009) { for (let k = 0; k < 3; k++) sum[k] += (data[i + k] / 255) ** 2.2; n++ }
    return sum.map((v) => Math.min(1, (v / n) * gain)) as [number, number, number]
  })
  const even = (v: number) => [v, v, v] as const, glass = even(0.08), row = even(0.7), shop = even(0.35), one = even(0.9)
  return (id) => scans[id] ?? (id === LAYER.glass || id === LAYER.shopGlass ? glass : id === LAYER.shopRow ? shop : id >= LAYER.sashRow && id <= LAYER.curtainRow ? row : one)
}

export function Glow({ city, assets, near, ground, fixtures }: { city: City; assets: Assets; near: NearTile[]; ground: BufferGeometry[]; fixtures: { solid: BufferGeometry; leaves: BufferGeometry | null }[] }) {
  const { gl, scene } = useThree()
  const kit = useMemo(() => {
    return { bounce: createBounce(assets), voxels: new Voxels(), tones: tonesOf(assets), along: mainWay(city) }
  }, [city, assets])
  const job = useRef<{ frame: Frame; list: (() => void)[]; shown: string } | null>(null), had = useRef({ at: [Infinity, 0], sun: new Vector3(), shown: '', rounds: 0 })
  useEffect(() => {
    const { ground: g } = city, t = new DataTexture(g.y, g.cols, g.rows, RedFormat, FloatType)
    t.minFilter = t.magFilter = NearestFilter
    t.needsUpdate = true
    FINE.groundMap.value = t
    FINE.groundAt.value.set(g.x0, g.z0, g.step, 0)
    return () => { t.dispose(); kit.bounce.dispose() }
  }, [city, kit])

  const lay = (): NonNullable<typeof job.current> => {
    const frame = frameAt([player.x, player.z], kit.along, city.ground.heightAt), { voxels, tones } = kit, close = near.filter((t) => Math.hypot(t.x - player.x, t.z - player.z) < t.radius + 125)
    const roofAt = (x: number, z: number) => {
      const y = city.ground.heightAt(x, z)
      let up = 0
      while (up < 48 && city.walls.solidAt(x, y + up + 1, z)) up += 2.4
      return up ? y + up : -Infinity
    }
    return {
      frame, shown: close.map((t) => t.now.shown.id).join(),
      list: [
        () => { voxels.clear(); for (const g of ground) voxels.add(g, frame, tones) },
        ...fixtures.map((f) => () => { voxels.add(f.solid, frame, tones); if (f.leaves) voxels.add(f.leaves, frame, () => [0.55, 0.6, 0.45], 0.16) }),
        ...close.map((t) => () => { voxels.add(t.now.shown, frame, tones); if (t.now.lace) voxels.add(t.now.lace, frame, () => [0.9, 0.9, 0.9], 0.4) }),
        () => { voxels.finish(frame, roofAt, city.ground.heightAt) },
      ],
    }
  }
  useFrame(() => {
    const { bounce, voxels } = kit, was = had.current, sun = scene.getObjectByName('sun') as DirectionalLight | undefined
    if (!sun) return
    const way = new Vector3().copy(sun.position).sub(sun.target.position).normalize()
    // A jump to another part of town starts afresh, rather than showing the old street's light for a while.
    if (was.rounds > 1 && Math.hypot(player.x - was.at[0], player.z - was.at[1]) > 70) { job.current = null; was.rounds = 0 }
    const now = was.rounds < 2, step = () => bounce.step(gl, sun.color, sun.intensity, scene.environmentIntensity, now)
    if (!job.current && !bounce.busy) {
      const shown = near.filter((t) => Math.hypot(t.x - player.x, t.z - player.z) < t.radius + 125).map((t) => t.now.shown.id).join()
      if (Math.hypot(player.x - was.at[0], player.z - was.at[1]) > WALKED || shown !== was.shown) job.current = lay()
      else if (was.sun.distanceTo(way) > TURNED || (was.rounds === 1)) { was.sun.copy(way); bounce.start(gl, null, null, way) }
    }
    const j = job.current
    if (j) {
      // On arriving somewhere the street is laid out at once. After that, one part a frame.
      do j.list.shift()?.(); while (now && j.list.length)
      if (j.list.length) return
      was.at = [player.x, player.z]; was.shown = j.shown; was.sun.copy(way)
      job.current = null
      // The old place's light no longer matters after a jump. Otherwise it is finished first.
      if (bounce.busy && !now) while (!step());
      bounce.start(gl, voxels.data, j.frame.matrix, way)
    }
    if (step()) was.rounds++
  }, -0.2)
  return null
}
