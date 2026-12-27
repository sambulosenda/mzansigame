import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import type { City } from '../city/data'
import { distance, nearestOnSegment } from '../shared/geometry'
import { strideTurn } from '../city/gait'
import { bump as rock } from '../city/rocking'
import { FEELS, TOPPLES, standersIn } from '../city/standers'
import { look as lookAt, passers, traffic } from '../city/vehicles'
import { SKY, WIND } from '../city/daylight'
import { PAVEMENT, ROAD } from '../city/streets'
import { cab, sit } from '../life/Kombi'
import { paused, useLife } from '../life/store'
import { STRIDE, input, lens, player, useGame, view } from '../store'
import type { Film } from '../store'
import { LEDGE } from '../city/collider'
import { boundsOf } from './bounds'
import { TRIPS, fall, fright, look as watchRoad, newWatch } from './road'
import { fallOff, jump, leap, split, stop } from './jump'
import { busy, hands, jolt, letGo, me, shake, shove } from './me'
import { momentum } from './walking'
import { Fall } from '../physics/fall'
import { shelter } from '../physics/street'
import { say } from '../life/store'
import { bumped } from '../life/knocks'
import { useFriends } from '../friends/shared'
import { play } from '../sound/mixer'

/** Metres a second: a brisk walk, a steady run, and an easy walk between tables. */
const WALK = 1.7, RUN = 5, STROLL = 1.4
const DISTANCE = 5.2, HEAD = 1.75, FOV = 62
/** A photo is taken with a slightly longer lens, which is kinder to faces. */
const PHOTO_FOV = 46
/** Brightness of the light beside the camera, the same by day and night. */
const FILL = 0.55
/** Degrees the view widens at a full run, and how fast it swings round behind someone who is on the move, in radians a second. */
const WIDER = 8, SWINGS = 0.95
/** Milliseconds the view stays where the player last turned it. */
const OWN = 1600
/** Kilograms someone can jump with in their hands. */
const LIGHT = 0.6
/** How near two people can stand, and what someone says when you run into them, for a Capetonian to check. */
const CLOSE = 0.56, SORRY = ['Haibo! Watch where you’re going!', 'Eish, slow down!', 'Hey! Mind yourself, man!', 'Jislaaik, where’s the fire?']

/** Whoever was run into says so, now and then. */
function sorry(w: { sorry: number }) {
  if (w.sorry >= 0 || !useLife.getState().life) return
  say(`“${SORRY[Math.floor(Math.random() * SORRY.length)]}”`)
  w.sorry = 5
}

/** A fixed shot shares the screen with a panel, along the bottom on phones and on the right otherwise, so its middle moves into the free part. */
function frame(camera: PerspectiveCamera, shot: boolean, width: number, height: number, photo: boolean, inside: boolean, wider: number) {
  const tall = height > width, fov = inside ? (tall ? (shot ? 78 : 64) : 56) : photo ? PHOTO_FOV : shot && tall ? 80 : FOV + (shot ? 0 : wider), up = shot && tall ? Math.round(height * 0.18) : 0, left = shot && !tall ? Math.round(width * (height < 500 ? 0.26 : 0.14)) : 0
  if (camera.fov === fov && (camera.view?.enabled ? camera.view.offsetY : 0) === up && (camera.view?.enabled ? camera.view.offsetX : 0) === left && (!shot || camera.view?.fullWidth === width)) return
  camera.fov = fov
  if (shot) camera.setViewOffset(width, height, left, up, width, height)
  else camera.clearViewOffset()
  camera.updateProjectionMatrix()
}

/** Aims the opening's camera dead level and slides the picture up or down instead, so walls stay upright. */
function point(camera: PerspectiveCamera, { eye, bearing, fov, high }: Film, width: number, height: number) {
  camera.position.set(...eye)
  camera.rotation.set(0, -bearing, 0)
  camera.fov = fov
  camera.setViewOffset(width, height, 0, Math.round(height * (0.5 - high)), width, height)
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
  const air = useRef({ kept: 1, look: 0, drift: 0, sorry: 0, ground: NaN, hold: 0, /** Seconds in which they may still have to slip clear of what they came down beside. */ slip: 0 })
  const labelIn = useRef(0)
  const look = useMemo(() => ({ dir: new Vector3(), dist: DISTANCE, eye: new Vector3(), /** What the camera follows, a little behind the player. */ at: new Vector3(NaN, 0, 0), wider: 0, /** Metres higher for standing on something. */ up: 0, time: 0, calm: matchMedia('(prefers-reduced-motion: reduce)').matches }), [])
  const bare = useGame((s) => s.bare), friends = useFriends((s) => s.phase !== 'off'), watch = useRef(newWatch())

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    // Standing still while the clock does: no strolling off with a menu open.
    const { photo } = useGame.getState(), held = photo || (!!useLife.getState().life && paused())
    const out = !!view.shot || view.ride || !!view.film || !!view.hold, { panel, riding } = useLife.getState(), working = !!panel || riding >= 0
    if (held || out) { me.vx = me.vz = me.reel = 0 }
    if (out) { if (fall.now) fall.now = null; if (hands.thing) letGo(); if (jump.stage) stop(jump) }
    const push = held || fall.now || out || busy() ? 0 : Math.min(1, Math.hypot(input.x, input.y))
    const indoors = city.indoors(player.x, player.z), bounds = boundsOf(city), { ground } = city
    // Walls keep the south-easter off, so look upwind now and then.
    const w = air.current
    if ((w.look -= dt) < 0) { w.look = 0.12; w.kept += ((indoors ? 0 : shelter(city, player.x, player.y, player.z)) - w.kept) * 0.35 }
    const blow = me.blow = WIND.strength.value * w.kept, sea = city.away?.sea(player.x, player.z, WIND.time.value) ?? null
    me.deep = sea ? Math.max(0, sea[0] - player.y - PAVEMENT) : 0
    // How high their feet are, which decides what they can get onto and over.
    const feet = player.y + player.step + jump.up, up = me.on || jump.stage === 'air'
    const load = hands.thing ? hands.thing.body.mass : 0
    // Yaw 0 looks north (-z) and turns clockwise, like a compass.
    const heading = push > 0.05 ? input.yaw + Math.atan2(input.x, input.y) : player.facing
    let speed = 0
    if (!held && !out && !fall.now) {
      if (push > 0.05) player.moved = true
      if (push > 0.05) w.drift = 0
      const hx = Math.sin(heading), hz = -Math.cos(heading), climb = (ground.heightAt(player.x + hx * 0.6, player.z + hz * 0.6) - ground.heightAt(player.x - hx * 0.6, player.z - hz * 0.6)) / 1.2
      const aim = (indoors ? STROLL : input.run || input.shift ? (load ? RUN * 0.8 : RUN) : WALK) * push
      const moved = momentum(me, { dt, aim, hx, hz, climb, facing: player.facing, blow, way: WIND.way, idle: w.drift < 0.8 && !working, sea, deep: me.deep, air: jump.stage === 'air' })
      // In short steps, so nobody runs through a thin wall between two frames.
      const far = Math.hypot(...moved), steps = Math.max(1, Math.ceil(far / 0.12)), [fromX, fromZ] = [player.x, player.z]
      w.slip = up ? 0.5 : w.slip - dt
      if (far > 1e-5 || w.slip > 0) {
        const tx = MathUtils.clamp(fromX + moved[0], ground.x0 + 45, ground.x1 - 45) - fromX, tz = MathUtils.clamp(fromZ + moved[1], ground.z0 + 45, ground.z1 - 45) - fromZ
        for (let i = 0; i < steps; i++) [player.x, player.z] = bounds.step(player.x, player.z, tx / steps, tz / steps, feet, up)
        // So do people who stand somewhere: they stagger and look round, or go down.
        const fast = Math.hypot(me.vx, me.vz), who = fast > FEELS && !indoors ? standersIn(city).near(player.x, player.z) : null
        if (who) {
          const dx = who.now.x - player.x, dz = who.now.z - player.z, gap = Math.hypot(dx, dz) || 1, into = (me.vx * dx + me.vz * dz) / gap
          const did = into > FEELS ? standersIn(city).push(who, (dx / gap) * into * 0.62, (dz / gap) * into * 0.62, null, into > TOPPLES) : ''
          if (did) {
            jolt(did === 'fall' ? 0.3 : Math.min(0.2, into * 0.04))
            play('thud', { at: { x: who.now.x, y: who.now.y + 0.6, z: who.now.z }, near: 4, gain: did === 'fall' ? 0.35 : Math.min(0.2, into * 0.05) })
            if (into > 2.4) { shove((-dx / gap) * 1.1, (-dz / gap) * 1.1, 0.6); sorry(w) }
          }
        }
        // Whatever a wall stops is gone, so nobody shoots off when they come round its corner.
        const gx = player.x - fromX, gz = player.z - fromZ, went = Math.hypot(gx, gz)
        // Running flat into a parked car rocks it.
        const lost = Math.hypot(me.vx, me.vz) - went / dt
        if (lost > 2.4 && rock(city, player.x + hx * 0.4, player.z + hz * 0.4, lost * 0.75, 30)) { jolt(0.2); lookAt(player.x, player.z) }
        if (went < far * 0.98) { const k = Math.min(1, dt * 14); me.vx += (gx / dt - me.vx) * k; me.vz += (gz / dt - me.vz) * k }
        speed = went / dt
        if (push < 0.05 && me.reel <= 0) w.drift += went
      }
      // They turn to where they look to throw, whichever way they were walking.
      const throwing = !!hands.thing && hands.stage === 'throw', to = throwing ? input.yaw : heading
      if (push > 0.05 || throwing) player.facing += (((to - player.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * (throwing ? 16 : 12))
      // People are solid too. Running into someone sends both of you staggering.
      w.sorry -= dt
      for (const p of passers) {
        const dx = player.x - p.x, dz = player.z - p.z, gap = Math.hypot(dx, dz)
        if (gap >= CLOSE || gap < 0.01 || indoors) continue
        const nx = dx / gap, nz = dz / gap, into = -(me.vx * nx + me.vz * nz)
        ;[player.x, player.z] = bounds.step(player.x, player.z, nx * Math.min(CLOSE - gap, 3 * dt), nz * Math.min(CLOSE - gap, 3 * dt), feet, up)
        if (into > 0) { me.vx += nx * into * 0.8; me.vz += nz * into * 0.8 }
        if (into > TOPPLES && !p.steady && !p.knock) {
          p.knock = { x: -nx * into * 0.62, z: -nz * into * 0.62 }
          jolt(0.3)
        }
        if (into > 2.4 && p.push.since > 1) {
          Object.assign(p.push, { x: -nx * into * 0.45, z: -nz * into * 0.45, since: 0 })
          shove(nx * 1.1, nz * 1.1, 0.6)
          sorry(w)
        }
      }
    }
    // Taxis and cars are solid too, moving or not, and a moving one can knock you down.
    if (!held && !out && !fall.now) {
      const cars = traffic(player.x, player.z)
      // Nobody is knocked down over a coffee machine, or while they serve someone. With friends the street doesn't stop for that.
      if (!useGame.getState().testing && !working) {
        const hit = watchRoad(watch.current, player.x, player.z, cars, dt)
        if (hit) {
          const { bump, car } = hit, { speed: fast = 0 } = car
          Object.assign(fright, { id: fright.id + 1, bump, x: car.x, z: car.z })
          jolt(bump === 'miss' ? 0.3 : bump === 'clip' ? 0.6 : 1)
          lookAt(player.x, player.z)
          if (bump !== 'miss') {
            if (hands.thing) letGo()
            if (fast >= TRIPS && me.posed) { fall.now = new Fall(me.posed, { x: player.x, y: player.y + player.step + jump.up, z: player.z, facing: player.facing }, me.vx, me.vz, bump === 'knock'); stop(jump); me.vx = me.vz = me.lean = me.bank = 0 }
            else shove(car.dx * (1.1 + fast * 0.55), car.dz * (1.1 + fast * 0.55), 1.1)
          }
          bumped(bump)
        }
      }
      if (!fall.now) [player.x, player.z] = bounds.dodge(player.x, player.z, cars, feet)
    }
    player.y = city.ground.heightAt(player.x, player.z)
    // A running jump holds the longest moment of the stride.
    if (jump.stage === 'air' && jump.run) STRIDE.phase.value += (w.hold - STRIDE.phase.value) * Math.min(1, dt * 12)
    else STRIDE.phase.value += strideTurn(speed * dt, speed)
    STRIDE.speed.value = speed
    // Knees bend while finding their feet.
    STRIDE.sink.value += (Math.min(1, me.reel) * 0.45 - STRIDE.sink.value) * Math.min(1, dt * 9)
    STRIDE.swing.value += (Math.min(1, speed) - STRIDE.swing.value) * Math.min(1, dt * 12)
    // Pavements stand a little higher than the road.
    const onRoad = city.streets.some((s) => s.kind !== 'foot' && s.line.some((p, i) => i > 0 && distance([player.x, player.z], nearestOnSegment([player.x, player.z], s.line[i - 1], p)) < s.width / 2))
    const base = indoors ? indoors.floor - player.y : onRoad ? ROAD : PAVEMENT, top = out || fall.now ? -Infinity : bounds.topAt(player.x, player.z, feet) - player.y, on = top > base + 0.02, to = on ? top : base, off = jump.stage
    // Off the edge of a bench or a wall they drop. Onto a kerb or up a flat rock is only a step.
    const drop = w.ground - player.y - to
    if (me.on && off !== 'air' && drop > LEDGE && drop < 2.5) fallOff(jump, drop, speed)
    me.on = on
    player.step = jump.stage === 'air' ? to : player.step + (to - player.step) * Math.min(1, dt * 14)
    // Jumping, over whatever the ground does meanwhile.
    const level = player.y + player.step, rise = off === 'air' && Math.abs(level - w.ground) < 1.2 ? level - w.ground : 0
    w.ground = level
    if (held) jump.asked = false
    else {
      const hard = leap(jump, dt, { able: !out && !fall.now && !working && !busy() && load < LIGHT && me.reel < 0.2, speed: Math.hypot(me.vx, me.vz), deep: me.deep, rise })
      if (jump.stage === 'air' && off !== 'air') { w.hold = split(STRIDE.phase.value); play('step1', { gain: 0.5, indoors: true }) }
      if (hard) { jolt(0.14); play('step0', { gain: 0.8, rate: 0.85, indoors: true }); play('thud', { gain: 0.14, indoors: true }) }
    }

    const { dir, eye, at } = look
    // Unless the player has just turned it, the view comes round behind them as they go, and strolling sideways becomes a bend.
    if (push > 0.05 && speed > 0.4 && !photo && !indoors && !hands.thing && !useGame.getState().testing && performance.now() - input.looked > OWN) {
      const by = Math.atan2(Math.sin(heading - input.yaw), Math.cos(heading - input.yaw))
      if (Math.abs(by) < 2.6) input.yaw += Math.sin(by) * Math.min(1, 0.3 + speed / RUN) * SWINGS * dt
    }
    // It trails a little behind, which shows how fast they go, and dips and rises less than they do.
    const low = fall.now ? 0.5 : -jump.up * 0.5
    if (view.ride || !(Math.hypot(player.x - at.x, player.z - at.z) < 3)) at.set(player.x, player.y - low, player.z)
    else { const k = 1 - Math.exp(-dt * 9), v = 1 - Math.exp(-dt * (fall.now ? 4 : 10)); at.x += (player.x - at.x) * k; at.z += (player.z - at.z) * k; at.y += (player.y - low - at.y) * v }
    look.time += dt
    look.up += (Math.max(0, player.step - PAVEMENT) - look.up) * (bare ? 1 : 1 - Math.exp(-dt * 9))
    look.wider += ((view.ride || indoors ? 0 : WIDER * Math.min(1, Math.max(0, (speed - WALK) / (RUN - WALK)))) - look.wider) * (1 - Math.exp(-dt * 3.5))
    shake.much = Math.max(0, shake.much - dt * (0.5 + shake.much * 1.4))
    dir.set(-Math.sin(input.yaw) * Math.cos(input.pitch), Math.sin(input.pitch), Math.cos(input.yaw) * Math.cos(input.pitch))
    const y = (bare ? player.y : at.y) + HEAD + (view.ride ? 1 : 0) + look.up, reach = view.ride ? DISTANCE + 4 : indoors ? DISTANCE - 1.8 : DISTANCE
    if (view.film && !view.shot) {
      const { film } = view
      point(camera as PerspectiveCamera, film, size.width, size.height)
      STRIDE.fill.value = 0
      return
    }
    // While fares are being counted the panel hides part of the road, so frame it the same way.
    frame(camera as PerspectiveCamera, !!view.shot || (view.ride && useLife.getState().panel === 'taxi'), size.width, size.height, photo, cab.on || !!view.hold, bare || look.calm ? 0 : Math.round(look.wider * 20) / 20)
    if (view.shot) {
      camera.position.set(...view.shot.eye)
      camera.lookAt(...view.shot.look)
      // Enough light to see your own face by while dressing.
      STRIDE.fill.value = view.stand ? FILL / SKY.exposure.value : 0
      return
    }
    if (view.hold) { view.hold(camera as PerspectiveCamera, dt); STRIDE.fill.value = 0; return }
    if (photo) {
      // The further back, the higher it aims, so the street and the mountain fill the space above.
      const base = player.y + player.step + 1.3 + lens.away * 0.11
      let free = 0.5
      while (free < lens.away && !city.walls.solidAt(player.x + dir.x * (free + 0.3), base + dir.y * free, player.z + dir.z * (free + 0.3))) free += 0.1
      camera.position.set(player.x + dir.x * free, Math.max(base + dir.y * free, city.ground.heightAt(player.x + dir.x * free, player.z + dir.z * free) + 0.35), player.z + dir.z * free)
      camera.lookAt(player.x, base, player.z)
      STRIDE.fill.value = FILL / SKY.exposure.value
      if (!friends) STRIDE.wave.value = lens.wave
      return
    }
    STRIDE.fill.value = 0
    if (!friends) STRIDE.wave.value = false
    if (cab.on) sit(camera as PerspectiveCamera, dt)
    else if (bare) {
      // Viewpoint shots are taken from eye level, like a person holding a camera.
      camera.position.set(player.x, y, player.z)
    } else {
      let free = 0.6
      while (free < reach && !city.walls.solidAt(at.x + dir.x * (free + 0.4), y + dir.y * free, at.z + dir.z * (free + 0.4))) free += 0.3
      look.dist = free < look.dist ? free : Math.min(free, look.dist + dt * 4)
      // Pressed up against a wall, it looks over the player's head rather than into it.
      camera.position.set(at.x + dir.x * look.dist, y + 0.35 + dir.y * look.dist + Math.max(0, 3 - look.dist) * 0.22, at.z + dir.z * look.dist)
      const under = city.indoors(camera.position.x, camera.position.z)
      if (under) camera.position.y = Math.min(camera.position.y, under.floor + under.high - 1.45)
      camera.position.y = Math.max(camera.position.y, city.ground.heightAt(camera.position.x, camera.position.z) + 0.4)
    }
    if (!cab.on) camera.lookAt(eye.copy(camera.position).sub(dir))
    if (shake.much > 0.01 && !cab.on && !bare && !look.calm) {
      const k = shake.much ** 2 * 0.045, t = look.time * 34
      camera.rotateX((Math.sin(t) + Math.sin(t * 0.63 + 1)) * k * 0.5); camera.rotateY((Math.sin(t * 0.81 + 2) + Math.sin(t * 0.47)) * k * 0.5); camera.rotateZ(Math.sin(t * 0.71 + 4) * k)
    }

    labelIn.current -= dt
    if (labelIn.current < 0) {
      labelIn.current = 0.4
      const street = indoors ? indoors.name : streetName(city, player.x, player.z) || city.away?.label(player.x, player.z) || ''
      if (street !== useGame.getState().street) useGame.getState().set({ street })
    }
  }, -1)

  return null
}
