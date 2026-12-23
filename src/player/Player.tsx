import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { MathUtils, Vector3 } from 'three'
import type { City } from '../city/data'
import { distance, nearestOnSegment } from '../shared/geometry'
import { PAVEMENT, ROAD } from '../city/streets'
import { STRIDE, input, player, useGame } from '../store'

const WALK = 4.2, RUN = 9, RADIUS = 0.4
const DISTANCE = 5.2, HEAD = 1.75

/** Nearest named street, for the label at the top of the screen. */
function streetName(city: City, x: number, z: number) {
  let best = 22, name = ''
  for (const s of city.streets) {
    if (!s.name) continue
    for (let i = 1; i < s.line.length; i++) {
      const d = distance([x, z], nearestOnSegment([x, z], s.line[i - 1], s.line[i])) - (s.name === 'Greenmarket Square' ? 12 : 0)
      if (d < best) { best = d; name = s.name }
    }
  }
  return name
}

export function Player({ city }: { city: City }) {
  const { camera } = useThree()
  const phase = useRef(0)
  const labelIn = useRef(0)
  const look = useMemo(() => ({ dir: new Vector3(), dist: DISTANCE, eye: new Vector3(), feet: player.y }), [])
  const bare = useGame((s) => s.bare)

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    const push = Math.min(1, Math.hypot(input.x, input.y))
    const speed = (input.run || push > 0.95 ? RUN : WALK) * push
    if (push > 0.05) {
      player.moved = true
      // Yaw 0 looks north (-z) and turns clockwise, like a compass.
      const heading = input.yaw + Math.atan2(input.x, input.y)
      const { ground } = city
      let x = MathUtils.clamp(player.x + Math.sin(heading) * speed * dt, ground.x0 + 45, ground.x1 - 45)
      let z = MathUtils.clamp(player.z - Math.cos(heading) * speed * dt, ground.z0 + 45, ground.z1 - 45)
      ;[x, z] = city.collider.resolve(x, z, RADIUS)
      player.x = x
      player.z = z
      const turn = ((heading - player.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI
      player.facing += turn * Math.min(1, dt * 12)
    }
    player.y = city.ground.heightAt(player.x, player.z)
    phase.current = push > 0.05 ? phase.current + dt * (3.4 + speed * 0.95) : phase.current
    STRIDE.phase.value = phase.current
    STRIDE.swing.value += ((push > 0.05 ? Math.min(1.5, 0.6 + speed * 0.1) : 0) - STRIDE.swing.value) * Math.min(1, dt * 10)
    // Pavements stand a little higher than the road.
    const onRoad = city.streets.some((s) => s.kind !== 'foot' && s.line.some((p, i) => i > 0 && distance([player.x, player.z], nearestOnSegment([player.x, player.z], s.line[i - 1], p)) < s.width / 2))
    player.step += ((onRoad ? ROAD : PAVEMENT) - player.step) * Math.min(1, dt * 14)

    const { dir, eye } = look
    dir.set(-Math.sin(input.yaw) * Math.cos(input.pitch), Math.sin(input.pitch), Math.cos(input.yaw) * Math.cos(input.pitch))
    const y = player.y + HEAD
    if (bare) {
      // Viewpoint shots are taken from eye level, like a person holding a camera.
      camera.position.set(player.x, y, player.z)
    } else {
      let free = 0.6
      while (free < DISTANCE && !city.collider.solidAt(player.x + dir.x * (free + 0.4), y + dir.y * free, player.z + dir.z * (free + 0.4))) free += 0.3
      look.dist = free < look.dist ? free : Math.min(free, look.dist + dt * 4)
      camera.position.set(player.x + dir.x * look.dist, y + 0.35 + dir.y * look.dist, player.z + dir.z * look.dist)
      camera.position.y = Math.max(camera.position.y, city.ground.heightAt(camera.position.x, camera.position.z) + 0.4)
    }
    eye.copy(camera.position).sub(dir)
    camera.lookAt(eye)

    labelIn.current -= dt
    if (labelIn.current < 0) {
      labelIn.current = 0.4
      const street = streetName(city, player.x, player.z)
      if (street !== useGame.getState().street) useGame.getState().set({ street })
    }
  }, -1)

  return null
}
