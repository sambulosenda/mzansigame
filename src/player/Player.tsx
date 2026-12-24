import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import type { City } from '../city/data'
import { distance, nearestOnSegment } from '../shared/geometry'
import { strideTurn } from '../city/gait'
import { traffic } from '../city/vehicles'
import { SKY, WIND } from '../city/daylight'
import { PAVEMENT, ROAD } from '../city/streets'
import { HIGH } from '../city/venue'
import { paused, useLife } from '../life/store'
import { STRIDE, input, lens, player, useGame, view } from '../store'
import { boundsOf } from './bounds'
import { LASTS, THROWN, fall, fright, look as watchRoad, newWatch, tumble } from './road'
import { bumped, recovered } from '../life/knocks'
import { useFriends } from '../friends/shared'

/** Metres a second: a brisk walk, a steady run, and an easy walk between tables. */
const WALK = 1.7, RUN = 5, STROLL = 1.4
const DISTANCE = 5.2, HEAD = 1.75, FOV = 62
/** A photo is taken with a slightly longer lens, which is kinder to faces. */
const PHOTO_FOV = 46
/** Brightness of the light beside the camera, the same by day and night. */
const FILL = 0.55

/** A fixed shot shares the screen with a panel, along the bottom on phones and on the right otherwise, so its middle moves into the free part. */
function frame(camera: PerspectiveCamera, shot: boolean, width: number, height: number, photo: boolean) {
  const tall = height > width, fov = photo ? PHOTO_FOV : shot && tall ? 80 : FOV, up = shot && tall ? Math.round(height * 0.18) : 0, left = shot && !tall ? Math.round(width * 0.14) : 0
  if (camera.fov === fov && (camera.view?.enabled ? camera.view.offsetY : 0) === up && (camera.view?.enabled ? camera.view.offsetX : 0) === left && (!shot || camera.view?.fullWidth === width)) return
  camera.fov = fov
  if (shot) camera.setViewOffset(width, height, left, up, width, height)
  else camera.clearViewOffset()
  camera.updateProjectionMatrix()
}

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
  // As people here write it.
  return name.replace('Saint ', 'St ')
}

export function Player({ city }: { city: City }) {
  const { camera, size } = useThree()
  const pace = useRef(0)
  const labelIn = useRef(0)
  const look = useMemo(() => ({ dir: new Vector3(), dist: DISTANCE, eye: new Vector3(), feet: player.y }), [])
  const bare = useGame((s) => s.bare), friends = useFriends((s) => s.phase !== 'off'), waving = useRef(0), watch = useRef(newWatch())

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    // Standing still while the clock does: no strolling off with a menu open.
    const { photo } = useGame.getState(), held = photo || (!!useLife.getState().life && paused())
    if (held) pace.current = 0
    if ((view.shot || view.ride) && fall.now) fall.now = null
    const push = held || fall.now || view.shot || view.ride ? 0 : Math.min(1, Math.hypot(input.x, input.y))
    // Build up to speed and slow down over a few steps, like a body with weight.
    const indoors = !!city.venue?.holds(player.x, player.z)
    const aim = (indoors ? STROLL : input.run || input.shift ? RUN : WALK) * push
    pace.current += (aim - pace.current) * Math.min(1, dt * (aim > pace.current ? 5 : 11))
    if (aim === 0 && pace.current < 0.15) pace.current = 0
    // Leaning into the south-easter slows you down, and it helps you along the other way.
    const { way } = WIND, along = Math.sin(player.facing) * way.x - Math.cos(player.facing) * way.z
    const speed = pace.current * (indoors ? 1 : 1 + 0.2 * along * Math.max(0, WIND.strength.value - 0.2))
    if (speed > 0 && !view.shot && !view.ride) {
      if (push > 0.05) player.moved = true
      // Yaw 0 looks north (-z) and turns clockwise, like a compass.
      const heading = push > 0.05 ? input.yaw + Math.atan2(input.x, input.y) : player.facing
      const { ground } = city
      let x = MathUtils.clamp(player.x + Math.sin(heading) * speed * dt, ground.x0 + 45, ground.x1 - 45)
      let z = MathUtils.clamp(player.z - Math.cos(heading) * speed * dt, ground.z0 + 45, ground.z1 - 45)
      // In short steps, so nobody runs through a thin wall between two frames.
      const steps = Math.ceil((speed * dt) / 0.12), [fromX, fromZ] = [player.x, player.z], [dx, dz] = [(x - fromX) / steps, (z - fromZ) / steps]
      ;[x, z] = [fromX, fromZ]
      for (let i = 0; i < steps; i++) [x, z] = boundsOf(city).step(x, z, dx, dz)
      player.x = x
      player.z = z
      const turn = ((heading - player.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI
      player.facing += turn * Math.min(1, dt * 12)
    }
    // Taxis and cars are solid too, moving or not, and a moving one can knock you down.
    if (!held && !view.shot && !view.ride) {
      const cars = traffic(player.x, player.z), was = fall.now
      if (was) {
        const kind = was.hard ? 'knock' : 'clip', before = tumble(was.t, was.hard).thrown, far = (tumble(was.t += dt, was.hard).thrown - before) * THROWN[kind]
        for (let i = 0; i < 4; i++) [player.x, player.z] = boundsOf(city).step(player.x, player.z, (was.dx * far) / 4, (was.dz * far) / 4)
        if (was.t > LASTS[kind]) { fall.now = null; recovered(was.hard) }
      } else if (!useGame.getState().testing) {
        const hit = watchRoad(watch.current, player.x, player.z, cars, dt)
        if (hit) {
          const { bump, car } = hit
          Object.assign(fright, { id: fright.id + 1, bump, x: car.x, z: car.z })
          if (bump !== 'miss') { pace.current = 0; fall.now = { t: 0, hard: bump === 'knock', dx: car.dx, dz: car.dz } }
          bumped(bump)
        }
      }
      [player.x, player.z] = boundsOf(city).dodge(player.x, player.z, cars)
    }
    player.y = city.ground.heightAt(player.x, player.z)
    STRIDE.phase.value += strideTurn(speed * dt, speed)
    STRIDE.speed.value = speed
    STRIDE.sink.value = fall.now ? tumble(fall.now.t, fall.now.hard).sink : 0
    STRIDE.swing.value += (Math.min(1, speed) - STRIDE.swing.value) * Math.min(1, dt * 12)
    // Pavements stand a little higher than the road.
    const onRoad = city.streets.some((s) => s.kind !== 'foot' && s.line.some((p, i) => i > 0 && distance([player.x, player.z], nearestOnSegment([player.x, player.z], s.line[i - 1], p)) < s.width / 2))
    player.step += ((indoors ? city.venue!.floor - player.y : onRoad ? ROAD : PAVEMENT) - player.step) * Math.min(1, dt * 14)

    const { dir, eye } = look
    dir.set(-Math.sin(input.yaw) * Math.cos(input.pitch), Math.sin(input.pitch), Math.cos(input.yaw) * Math.cos(input.pitch))
    const y = player.y + HEAD + (view.ride ? 1 : 0) + Math.max(0, player.step - PAVEMENT), reach = view.ride ? DISTANCE + 4 : indoors ? DISTANCE - 1.8 : DISTANCE
    // While fares are being counted the panel hides part of the road, so frame it the same way.
    frame(camera as PerspectiveCamera, !!view.shot || (view.ride && useLife.getState().panel === 'taxi'), size.width, size.height, photo)
    if (view.shot) {
      camera.position.set(...view.shot.eye)
      camera.lookAt(...view.shot.look)
      return
    }
    if (photo) {
      // The further back, the higher it aims, so the street and the mountain fill the space above.
      const base = player.y + player.step + 1.3 + lens.away * 0.11
      let free = 0.5
      while (free < lens.away && !city.walls.solidAt(player.x + dir.x * (free + 0.3), base + dir.y * free, player.z + dir.z * (free + 0.3))) free += 0.1
      camera.position.set(player.x + dir.x * free, Math.max(base + dir.y * free, city.ground.heightAt(player.x + dir.x * free, player.z + dir.z * free) + 0.35), player.z + dir.z * free)
      camera.lookAt(player.x, base, player.z)
      waving.current += rawDelta
      STRIDE.fill.value = FILL / SKY.exposure.value
      const up = STRIDE.wave.value
      if (!friends) up.set(up.x + ((lens.wave ? 1 : 0) - up.x) * Math.min(1, dt * 7), Math.sin(waving.current * 7) * 0.6)
      return
    }
    STRIDE.fill.value = 0
    if (!friends && STRIDE.wave.value.x > 0) STRIDE.wave.value.x = Math.max(0, STRIDE.wave.value.x - dt * 4)
    if (bare) {
      // Viewpoint shots are taken from eye level, like a person holding a camera.
      camera.position.set(player.x, y, player.z)
    } else {
      let free = 0.6
      while (free < reach && !city.walls.solidAt(player.x + dir.x * (free + 0.4), y + dir.y * free, player.z + dir.z * (free + 0.4))) free += 0.3
      look.dist = free < look.dist ? free : Math.min(free, look.dist + dt * 4)
      // Pressed up against a wall, it looks over the player's head rather than into it.
      camera.position.set(player.x + dir.x * look.dist, y + 0.35 + dir.y * look.dist + Math.max(0, 3 - look.dist) * 0.22, player.z + dir.z * look.dist)
      if (city.venue?.holds(camera.position.x, camera.position.z)) camera.position.y = Math.min(camera.position.y, city.venue.floor + HIGH - 1.45)
      camera.position.y = Math.max(camera.position.y, city.ground.heightAt(camera.position.x, camera.position.z) + 0.4)
    }
    eye.copy(camera.position).sub(dir)
    camera.lookAt(eye)

    labelIn.current -= dt
    if (labelIn.current < 0) {
      labelIn.current = 0.4
      const street = indoors ? 'Mama Zola’s' : streetName(city, player.x, player.z) || city.away?.label(player.x, player.z) || ''
      if (street !== useGame.getState().street) useGame.getState().set({ street })
    }
  }, -1)

  return null
}
