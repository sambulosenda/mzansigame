/** Turns the day's forecast into what the street shows: mains power, gusts of wind, and litter blowing about. */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Color, DoubleSide, DynamicDrawUsage, Euler, Matrix4, PlaneGeometry, Quaternion, Vector3 } from 'three'
import type { InstancedMesh, Material } from 'three'
import { powerOn, windAt } from '../life/weather'
import { daytime, player } from '../store'
import { seeded } from './buildings'
import type { City } from './data'
import { SKY, WIND } from './daylight'
import { robotClock } from './robots'
import { ROAD } from './streets'

const LITTER = 46, SPREAD = 26
const SCRAPS = ['#8a6a3a', '#a7823f', '#6f5a34', '#ece8dc', '#7a5a30', '#d8d2c2', '#93753f']

export function Weather({ city }: { city: City }) {
  const ref = useRef<InstancedMesh>(null)
  const kit = useMemo(() => {
    const r = seeded(23, 5)
    return {
      geometry: new PlaneGeometry(1, 0.62),
      bits: Array.from({ length: LITTER }, () => ({ along: (r() - 0.5) * SPREAD * 2, over: (r() - 0.5) * 26, hop: r() * 6, spin: r() * 6, pace: 0.55 + r() * 0.6, size: 0.03 + r() * 0.06, loose: r() })),
      m: new Matrix4(), at: new Vector3(), turn: new Quaternion(), angle: new Euler(), scale: new Vector3(),
      flicker: 0, wasOn: true, day: -1, wind: 0, x: player.x, z: player.z,
    }
  }, [])
  useEffect(() => () => kit.geometry.dispose(), [kit])
  useEffect(() => {
    for (let i = 0; i < LITTER; i++) ref.current?.setColorAt(i, new Color(SCRAPS[i % SCRAPS.length]))
    if (ref.current?.instanceColor) ref.current.instanceColor.needsUpdate = true
  }, [])
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05), { day, minutes } = daytime, week = Math.ceil(day / 7), today = ((day + 6) % 7) + 1

    // Off in an instant. Back with a stutter, as fridges and lamps all start together.
    const on = day === 0 || powerOn(week, today, minutes)
    if (on !== kit.wasOn) { kit.wasOn = on; kit.flicker = on ? 0.9 : 0 }
    kit.flicker = Math.max(0, kit.flicker - dt)
    SKY.mains.value = on ? (kit.flicker > 0 && Math.sin(kit.flicker * 41) > 0.2 ? 0.25 : 1) : 0
    robotClock.on = on

    // Looking around without playing keeps the clouded mountain the street was designed with.
    const strength = day === 0 ? 0.3 : windAt(week, today, minutes)
    kit.wind = day === kit.day ? kit.wind + (strength - kit.wind) * Math.min(1, dt * 0.5) : strength
    kit.day = day
    WIND.time.value += dt
    const t = WIND.time.value, gust = 0.74 + 0.2 * Math.sin(t * 0.63) + 0.12 * Math.sin(t * 1.71 + 2) + 0.06 * Math.sin(t * 3.9)
    WIND.strength.value = kit.wind * gust
    WIND.cloud.value = day === 0 ? 1 : Math.max(0, (kit.wind - 0.12) / 0.5)

    const mesh = ref.current
    if (!mesh) return
    const force = Math.max(0, WIND.strength.value - 0.22), indoors = !!city.venue?.holds(player.x, player.z)
    mesh.visible = force > 0 && !indoors
    // Scraps stay where they are on the street while the player walks through them.
    const mx = player.x - kit.x, mz = player.z - kit.z, { way } = WIND
    kit.x = player.x; kit.z = player.z
    if (!mesh.visible) return
    const ahead = mx * way.x + mz * way.z, across = mx * -way.z + mz * way.x, wrap = (v: number, by: number) => ((((v + by) % (by * 2)) + by * 2) % (by * 2)) - by
    kit.bits.forEach((b, i) => {
      const speed = force * 9 * b.pace * (0.6 + 0.4 * Math.sin(t * 1.3 + b.hop))
      b.along = wrap(b.along + Math.max(0, speed) * dt - ahead, SPREAD)
      b.over = wrap(b.over + Math.sin(t * 0.9 + b.spin) * force * dt - across, 13)
      b.spin += speed * dt * 1.6
      const x = player.x + way.x * b.along - way.z * b.over, z = player.z + way.z * b.along + way.x * b.over
      const hop = Math.abs(Math.sin(t * 1.9 * b.pace + b.hop)) * force * (b.loose > 0.8 ? 2.2 : 0.55)
      const near = Math.min(1, (SPREAD - Math.abs(b.along)) / 4, (13 - Math.abs(b.over)) / 2), show = b.loose < force * 1.6 && !city.walls.solidAt(x, 0, z)
      kit.at.set(x, city.ground.heightAt(x, z) + ROAD + 0.12 + hop, z)
      kit.turn.setFromEuler(kit.angle.set(b.spin, b.spin * 0.7 + b.hop, b.spin * 0.4))
      kit.scale.setScalar(show ? b.size * 1.6 * near : 0.0001)
      mesh.setMatrixAt(i, kit.m.compose(kit.at, kit.turn, kit.scale))
    })
    mesh.instanceMatrix.needsUpdate = true
  }, -2.5)
  return (
    <instancedMesh ref={ref} args={[kit.geometry, undefined as unknown as Material, LITTER]} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage}>
      <meshStandardMaterial side={DoubleSide} roughness={0.9} />
    </instancedMesh>
  )
}
