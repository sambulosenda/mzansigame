import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Group, MathUtils, Mesh, MeshLambertMaterial, Vector3 } from 'three'
import type { City } from '../city/data'
import { distance, nearestOnSegment } from '../shared/geometry'
import { input, player, useGame } from '../store'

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
  const body = useRef<Group>(null)
  const limbs = useRef<(Mesh | null)[]>([])
  const phase = useRef(0)
  const labelIn = useRef(0)
  const look = useMemo(() => ({ dir: new Vector3(), dist: DISTANCE, eye: new Vector3(), feet: player.y }), [])
  const bare = useGame((s) => s.bare)
  const mats = useMemo(() => {
    const m = (color: string) => new MeshLambertMaterial({ color })
    return { skin: m('#8a5a3c'), shirt: m('#f4b41f'), jeans: m('#33415c'), shoes: m('#f2efe8'), hair: m('#1f1512'), bag: m('#b5392f') }
  }, [])
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats])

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
    phase.current = push > 0.05 ? phase.current + dt * (4 + speed * 1.1) : 0
    const swing = Math.sin(phase.current) * Math.min(0.9, 0.25 + speed * 0.08) * (push > 0.05 ? 1 : 0)
    limbs.current.forEach((l, i) => { if (l) l.rotation.x = i % 2 ? swing : -swing })
    if (body.current) {
      body.current.position.set(player.x, player.y + Math.abs(swing) * 0.06, player.z)
      body.current.rotation.y = -player.facing
    }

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

  const limb = (i: number) => (el: Mesh | null) => { limbs.current[i] = el }
  return (
    <group ref={body} visible={!bare}>
      <mesh position={[0, 1.12, 0]} material={mats.shirt} castShadow><boxGeometry args={[0.46, 0.6, 0.26]} /></mesh>
      <mesh position={[0, 1.15, 0.2]} material={mats.bag} castShadow><boxGeometry args={[0.34, 0.44, 0.18]} /></mesh>
      <mesh position={[0, 1.6, 0]} material={mats.skin} castShadow><boxGeometry args={[0.24, 0.27, 0.24]} /></mesh>
      <mesh position={[0, 1.75, 0.015]} material={mats.hair}><boxGeometry args={[0.28, 0.12, 0.28]} /></mesh>
      {[-0.12, 0.12].map((x, i) => (
        <group key={x} position={[x, 0.84, 0]}>
          <mesh ref={limb(i)} material={mats.jeans}>
            <boxGeometry args={[0.18, 0.02, 0.2]} />
            <mesh position={[0, -0.38, 0]} material={mats.jeans} castShadow><boxGeometry args={[0.18, 0.76, 0.2]} /></mesh>
            <mesh position={[0, -0.8, -0.04]} material={mats.shoes}><boxGeometry args={[0.19, 0.1, 0.3]} /></mesh>
          </mesh>
        </group>
      ))}
      {[-0.3, 0.3].map((x, i) => (
        <group key={x} position={[x, 1.38, 0]}>
          <mesh ref={limb(3 - i)} material={mats.shirt}>
            <boxGeometry args={[0.13, 0.12, 0.16]} />
            <mesh position={[0, -0.3, 0]} material={mats.skin} castShadow><boxGeometry args={[0.12, 0.54, 0.13]} /></mesh>
          </mesh>
        </group>
      ))}
    </group>
  )
}
