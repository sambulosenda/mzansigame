/** Draws everything loose in the street, and runs what moves it. Also the player's own falls, spray from the sea and black marks on the road. */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DynamicDrawUsage, InstancedMesh, Matrix4, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, SphereGeometry, Vector3 } from 'three'
import type { Material } from 'three'
import type { City } from '../city/data'
import { patch } from '../city/moving'
import { standersIn } from '../city/standers'
import { traffic } from '../city/vehicles'
import { AREAS } from '../friends/protocol'
import { shared } from '../friends/shared'
import { recovered } from '../life/knocks'
import { paused, useLife } from '../life/store'
import { boundsOf } from '../player/bounds'
import { jump } from '../player/jump'
import { hands, letGo, me, shove, useHands } from '../player/me'
import { fall } from '../player/road'
import { play } from '../sound/mixer'
import type { SoundName } from '../sound/synth'
import { STRIDE, player, useGame, view } from '../store'
import { floorOf } from './floor'
import { obstacles } from './obstacles'
import { rotate } from './solver'
import type { V3 } from './solver'
import { GALE, looseIn } from './street'
import type { Thing } from './street'
import { KINDS, NAMES, shapeOf } from './things'
import { tellFriends } from './friends'

const SEEN = 90
/** Drops of water in the air, and pieces of rubber on the road. */
const DROPS = 70, MARKS = 90
const NONE = new Matrix4().makeScale(0, 0, 0), FLAT = new Quaternion(), ONE = new Vector3(1, 1, 1)

export function Loose({ city, material }: { city: City; material: Material }) {
  const loose = useMemo(() => looseIn(city), [city]), { floor } = useMemo(() => floorOf(city), [city])
  const kinds = useMemo(() => NAMES.map((kind) => ({ kind, all: loose.things.filter((t) => t.kind === kind), geometry: shapeOf(kind) })).filter((k) => k.all.length), [loose])
  const meshes = useRef<(InstancedMesh | null)[]>([]), shades = useRef<InstancedMesh>(null), drops = useRef<InstancedMesh>(null), marks = useRef<InstancedMesh>(null)
  const kit = useMemo(() => ({
    m: new Matrix4(), q: new Quaternion(), at: new Vector3(), size: new Vector3(), low: [0, 0, 0] as V3,
    ground: new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0.012, 0), drop: new SphereGeometry(1, 5, 4), strip: new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    water: new MeshStandardMaterial({ color: '#e4eef0', roughness: 0.2 }), rubber: new MeshBasicMaterial({ color: '#0b0b0c', transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 }),
    spray: Array.from({ length: DROPS }, () => ({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, size: 0 })), next: 0,
    lines: Array.from({ length: MARKS }, () => ({ x: 0, z: 0, dx: 1, dz: 0, long: 0, left: 0 })), line: 0, tyres: new Map<object, { x: number; z: number; speed: number }>(), wet: false, tidy: 0, quiet: 0, cross: 0,
  }), [])
  useEffect(() => () => { kinds.forEach((k) => k.geometry.dispose()); kit.ground.dispose(); kit.drop.dispose(); kit.strip.dispose(); kit.water.dispose(); kit.rubber.dispose() }, [kinds, kit])
  // Nobody carries a crate into a taxi, or to another part of the city.
  useEffect(() => () => { letGo(); hands.near = null; fall.now = null; obstacles.length = 0 }, [loose])

  /** Water thrown up at a spot. */
  const splash = (x: number, y: number, z: number, hard: number) => {
    for (let i = 0; i < 5 + hard * 9; i++) {
      const d = kit.spray[kit.next = (kit.next + 1) % DROPS], a = Math.random() * Math.PI * 2, v = (0.5 + Math.random()) * (0.5 + hard)
      Object.assign(d, { x, y, z, vx: Math.cos(a) * v + me.vx * 0.5, vy: 1 + Math.random() * 1.6 * (0.6 + hard), vz: Math.sin(a) * v + me.vz * 0.5, size: 0.008 + Math.random() * 0.018 })
    }
  }

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05), held = useGame.getState().photo || (!!useLife.getState().life && paused()), out = !!view.shot || view.ride || !!view.film, now = fall.now
    if (held || dt <= 0) return
    if (now && !loose.doll.fall && now.doll) loose.doll.fall = now
    if (!now) loose.doll.fall = null
    // Hands first, so what is carried is where the hands are when everything else moves.
    if (hands.thing && useLife.getState().panel) letGo()
    useHands(loose, dt, player.y + player.step + jump.up)
    const back = loose.step(dt, { vx: me.vx, vz: me.vz, solid: !now && !out && !useGame.getState().hidden }, me.blow * GALE), bounds = boundsOf(city)
    standersIn(city).update(dt)
    if (now) {
      now.update(dt, bounds.free, floor)
      player.x = now.x; player.z = now.z
      if (now.act) player.facing = now.at.facing
      me.vx = me.vz = 0
      if (now.done) { fall.now = null; recovered(now.hard) }
    } else if (back[0] || back[1]) {
      const l = Math.hypot(...back), k = Math.min(1, 0.09 / l)
      ;[player.x, player.z] = bounds.step(player.x, player.z, back[0] * k, back[1] * k, player.y + player.step + jump.up, me.on || jump.stage === 'air')
      const nx = back[0] / l, nz = back[1] / l, into = -(me.vx * nx + me.vz * nz), stop = Math.min(1, l / Math.max(0.01, into * dt))
      if (into > 0) { me.vx += nx * into * stop; me.vz += nz * into * stop }
      // Running into something heavy nearly takes your feet away.
      if (into > 3.4 && stop > 0.35 && me.reel <= 0) shove(nx * 0.6, nz * 0.6, 0.5)
    }
    hands.near = now || out || jump.stage === 'air' || hands.thing || useLife.getState().panel ? null : loose.reach()

    // Sounds of whatever was knocked, loudest when it was hit hardest.
    if ((kit.quiet -= dt) < 0) for (const t of loose.things) {
      const { body: b } = t
      if (b.hit > 1.1 && !b.held) { play(KINDS[t.kind].sound as SoundName, { at: { x: b.x, y: b.y, z: b.z }, near: 3.5, gain: Math.min(0.8, 0.1 + b.hit * 0.09), rate: 0.9 + Math.random() * 0.2 }); kit.quiet = 0.04 }
      if (b.hit > 1.2 && b.sea && b.sea[0] > b.y - b.reach) splash(b.x, b.sea[0], b.z, 0.4)
      b.hit = 0
    }

    // A driver hit by a crate says so.
    if (loose.cross && (kit.cross -= dt) < 0) { play('hoot', { at: { ...loose.cross, y: player.y + 0.8 }, near: 9, gain: 0.55, rate: 1.05 }); kit.cross = 3; loose.cross = null }
    // Big things in the road are worth braking for.
    obstacles.length = 0
    for (const t of loose.things) if (t.moved && t.body.reach > 0.24 && !t.body.held && Math.hypot(t.body.x - player.x, t.body.z - player.z) < 60) obstacles.push([t.body.x, t.body.z])

    if ((kit.tidy -= dt) < 0) {
      kit.tidy = 1
      // With friends, everyone in this part of the city counts, so all screens tidy the same things.
      const others = shared.now?.walkers.filter((w) => w.area === AREAS.indexOf(useLife.getState().area)) ?? []
      loose.tidy((x, z) => Math.min(Math.hypot(x - player.x, z - player.z), ...others.map((o) => Math.hypot(x - o.x, z - o.z))))
    }
    tellFriends(loose, dt)
  }, -0.9)

  useFrame(({ camera }, raw) => {
    const dt = Math.min(raw, 0.05), { m, q, at, size, low } = kit
    let shade = 0
    kinds.forEach(({ kind, all }, k) => {
      const mesh = meshes.current[k]
      if (!mesh) return
      let n = 0
      const small = KINDS[kind].mass < 0.2
      for (const t of all) {
        const { body: b } = t, away = Math.hypot(b.x - camera.position.x, b.z - camera.position.z)
        if (away > (small ? 32 : SEEN)) continue
        mesh.setMatrixAt(n++, m.compose(at.set(b.x, b.y, b.z), q.set(...b.q), ONE))
        if (away > 45 || !shades.current) continue
        // The shade spreads and goes as something leaves the ground.
        const ground = floor(b.x, b.z), wide = widthOf(t, low), high = Math.max(0, b.y - ground - wide.high), fade = 1 / (1 + high * 2.2)
        if (high < 1.6) shades.current.setMatrixAt(shade++, m.compose(at.set(b.x, ground, b.z), FLAT, size.set(wide.x * 2.7 * fade, 1, wide.z * 2.7 * fade)))
      }
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
    })
    if (shades.current) { shades.current.count = shade; shades.current.instanceMatrix.needsUpdate = true }

    // Every step through the shallows throws up water.
    const foot = Math.sin(STRIDE.phase.value) > 0
    if (me.deep > 0.05 && foot !== kit.wet && STRIDE.speed.value > 0.5) { splash(player.x + (Math.random() - 0.5) * 0.3, player.y + 0.18 + me.deep, player.z + (Math.random() - 0.5) * 0.3, Math.min(1, STRIDE.speed.value / 3)); play('splash', { gain: 0.12 + Math.min(0.4, STRIDE.speed.value * 0.1), rate: 0.85 + Math.random() * 0.3 }) }
    kit.wet = foot
    if (drops.current) {
      let n = 0
      for (const d of kit.spray) {
        if (d.y < -50) continue
        d.vy -= 9.8 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt
        if (d.vy < -3.2) { d.y = -99; continue }
        drops.current.setMatrixAt(n++, m.compose(at.set(d.x, d.y, d.z), FLAT, size.setScalar(d.size)))
      }
      drops.current.count = n
      drops.current.visible = n > 0
      drops.current.instanceMatrix.needsUpdate = true
    }

    // Wheels that stop faster than the car leave rubber behind.
    for (const c of traffic(player.x, player.z, 40)) {
      const was = kit.tyres.get(c.of), hard = was && raw > 0 ? (was.speed - c.speed) / Math.max(raw, 0.004) : 0
      if (was && hard > 5 && c.speed > 1.5 && !c.of.inked) {
        const long = Math.hypot(c.x - was.x, c.z - was.z)
        if (long < 1.2) for (const s of [-1, 1]) Object.assign(kit.lines[kit.line = (kit.line + 1) % MARKS], { x: c.x - c.dx * 1.25 - c.dz * s * (c.wide - 0.16), z: c.z - c.dz * 1.25 + c.dx * s * (c.wide - 0.16), dx: c.dx, dz: c.dz, long, left: 25 })
      }
      if (was) Object.assign(was, { x: c.x, z: c.z, speed: c.speed }); else kit.tyres.set(c.of, { x: c.x, z: c.z, speed: c.speed })
    }
    if (kit.tyres.size > 90) kit.tyres.clear()
    if (marks.current) {
      let any = false
      kit.lines.forEach((l, i) => {
        if (l.left <= 0) { marks.current!.setMatrixAt(i, NONE); return }
        any = true
        l.left -= dt
        const e = l.long / 2, y0 = floor(l.x - l.dx * e, l.z - l.dz * e), y1 = floor(l.x + l.dx * e, l.z + l.dz * e)
        q.setFromUnitVectors(X, at.set(l.dx * l.long, y1 - y0, l.dz * l.long).normalize())
        marks.current!.setMatrixAt(i, m.compose(at.set(l.x, (y0 + y1) / 2 + 0.012, l.z), q, size.set(l.long, 1, 0.13 * Math.min(1, l.left / 6))))
      })
      marks.current.visible = any
      if (any) marks.current.instanceMatrix.needsUpdate = true
    }
  }, -0.45)

  return (
    <>
      {kinds.map(({ kind, all, geometry }, k) => <instancedMesh key={kind} ref={(r) => { meshes.current[k] = r }} args={[geometry, material, all.length]} frustumCulled={false} receiveShadow instanceMatrix-usage={DynamicDrawUsage} />)}
      <instancedMesh ref={shades} args={[kit.ground, patch, loose.things.length || 1]} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} />
      {city.away && <instancedMesh ref={drops} args={[kit.drop, kit.water, DROPS]} frustumCulled={false} visible={false} instanceMatrix-usage={DynamicDrawUsage} />}
      <instancedMesh ref={marks} args={[kit.strip, kit.rubber, MARKS]} frustumCulled={false} visible={false} instanceMatrix-usage={DynamicDrawUsage} />
    </>
  )
}
const X = new Vector3(1, 0, 0)

/** Half of the room something takes up on the ground as it lies now, and how high its middle is then. */
function widthOf({ body: b }: Thing, v: V3) {
  let x = 0.02, y = 0.02, z = 0.02
  for (const [px, py, pz, r] of b.points) { rotate(b.q, px, py, pz, v); x = Math.max(x, Math.abs(v[0]) + r); y = Math.max(y, Math.abs(v[1]) + r); z = Math.max(z, Math.abs(v[2]) + r) }
  return { x, z, high: y }
}
