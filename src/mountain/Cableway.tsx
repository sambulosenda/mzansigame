/** The two round cars on their ropes, and the ride inside one: the floor turns slowly, once all the way round, so everyone sees everything. */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { BufferGeometry, DoubleSide, Float32BufferAttribute, LineBasicMaterial, LineSegments, MeshStandardMaterial, Vector3 } from 'three'
import type { Group, Material, Mesh } from 'three'
import { WIND } from '../city/daylight'
import { Mesher, hex } from '../city/mesher'
import type { Rgb, V3 } from '../city/mesher'
import { LAYER } from '../city/surfaces'
import { tooWindy } from '../life/peak'
import { leaveCar, useLife } from '../life/store'
import type { Pt } from '../shared/geometry'
import { browsing, daytime, input, useGame, view } from '../store'
import { HANG, RIDE, WAY, along, ropeAt, turned } from './cable'
import { Folk } from './Folk'
import type { Stander } from './Folk'

/** Metres: from the middle to the wall, up to the sill, the top of the windows and the roof. */
const WIDE = 2.62, SILL = 0.98, HEAD = 2.18, ROOF = 2.62
/** Where the player stands, and how high their eyes are. */
const PLACE = 1.98, EYES = 1.64
/** Seconds a car stands in the station, and before it pulls away with the player in it. */
const STAND = 26, SHUT = 2.2
const ROUND = 2 * (RIDE + STAND), PARTS = 36
const WHITE = hex(0xeceae4), BAND = hex(0x1f5a86), FLOOR = hex(0x4a4c4e), DARK = hex(0x2a2d30), INNER = hex(0xc9c8c2)

/** Seconds into the round trip. The first car leaves the bottom at nought. */
export const cableway = { time: 12, moving: false }
/** How far up each car is, 0 to 1, and how far through its ride. */
const where = (time: number, which: 0 | 1) => { const t = (time + (which ? RIDE + STAND : 0)) % ROUND; return t < RIDE ? along(t) : t < RIDE + STAND ? 1 : t < 2 * RIDE + STAND ? 1 - along(t - RIDE - STAND) : 0 }

function cabin() {
  const shell = new Mesher(), floor = new Mesher(), glass = new Mesher()
  const at = (i: number, r: number, y: number): V3 => { const a = (i / PARTS) * Math.PI * 2; return [Math.sin(a) * r, y, -Math.cos(a) * r] }
  /** One band of the round wall. Both sides are drawn: `inside` is how the inner one is painted. */
  const wall = (m: Mesher, r0: number, y0: number, r1: number, y1: number, colour: Rgb, inside: Rgb | null, layer: number = LAYER.gloss) => {
    for (let i = 0; i < PARTS; i++) { m.quad(at(i, r0, y0), at(i + 1, r0, y0), at(i + 1, r1, y1), at(i, r1, y1), colour, layer); if (inside) m.quad(at(i + 1, r0 - 0.07, y0), at(i, r0 - 0.07, y0), at(i, r1 - 0.07, y1), at(i + 1, r1 - 0.07, y1), inside) }
  }
  wall(shell, WIDE - 0.5, -0.42, WIDE - 0.08, -0.12, DARK, null, LAYER.metal)
  wall(shell, WIDE - 0.08, -0.12, WIDE, 0.12, WHITE, WHITE)
  wall(shell, WIDE, 0.12, WIDE, 0.52, WHITE, INNER); wall(shell, WIDE, 0.52, WIDE, 0.78, BAND, INNER); wall(shell, WIDE, 0.78, WIDE, SILL, WHITE, INNER)
  wall(shell, WIDE, HEAD, WIDE - 0.05, ROOF - 0.12, WHITE, INNER); wall(shell, WIDE - 0.05, ROOF - 0.12, WIDE - 0.4, ROOF + 0.1, WHITE, null)
  for (let i = 0; i < PARTS; i++) {
    shell.face(at(i, WIDE - 0.4, ROOF + 0.1), at(i + 1, WIDE - 0.4, ROOF + 0.1), [0, ROOF + 0.22, 0], WHITE, LAYER.gloss)
    shell.face(at(i + 1, WIDE - 0.05, ROOF - 0.14), at(i, WIDE - 0.05, ROOF - 0.14), [0, ROOF - 0.14, 0], INNER)
    shell.face(at(i + 1, WIDE - 0.3, -0.42), at(i, WIDE - 0.3, -0.42), [0, -0.42, 0], DARK, LAYER.metal)
    floor.face(at(i, WIDE - 0.12, 0), at(i + 1, WIDE - 0.12, 0), [0, 0, 0], FLOOR, LAYER.concrete, [[at(i, 1, 0)[0] * 2, at(i, 1, 0)[2] * 2], [at(i + 1, 1, 0)[0] * 2, at(i + 1, 1, 0)[2] * 2], [0, 0]])
    // Window posts, and a rail to hold on to.
    if (i % 3 === 0) { const p = at(i, WIDE - 0.035, SILL); shell.box(p, [Math.cos((i / PARTS) * Math.PI * 2), Math.sin((i / PARTS) * Math.PI * 2)], [0.055, HEAD - SILL, 0.075], DARK, 'fblr', LAYER.metal) }
    floor.quad(at(i, WIDE - 0.2, 1.03), at(i + 1, WIDE - 0.2, 1.03), at(i + 1, WIDE - 0.24, 1.07), at(i, WIDE - 0.24, 1.07), hex(0xa9adaf), LAYER.metal)
    floor.quad(at(i + 1, WIDE - 0.24, 1.01), at(i, WIDE - 0.24, 1.01), at(i, WIDE - 0.24, 1.07), at(i + 1, WIDE - 0.24, 1.07), hex(0xa9adaf), LAYER.metal)
    glass.quad(at(i, WIDE - 0.02, SILL), at(i + 1, WIDE - 0.02, SILL), at(i + 1, WIDE - 0.02, HEAD), at(i, WIDE - 0.02, HEAD), WHITE)
  }
  // The arm that hangs from the ropes, and the wheels on them.
  const d: Pt = WAY, side: Pt = [-WAY[1], WAY[0]]
  for (const s of [-0.5, 0.5]) shell.box([side[0] * s, ROOF, side[1] * s], d, [0.34, HANG - ROOF - 0.1, 0.12], WHITE, 'fblr', LAYER.gloss)
  shell.box([0, ROOF + 0.05, 0], side, [1.7, 0.34, 0.7], WHITE, 'fblrt', LAYER.gloss)
  shell.box([0, HANG - 0.55, 0], side, [1.5, 0.28, 0.6], DARK, 'fblrtu', LAYER.metal)
  for (const s of [-0.5, 0.5]) shell.box([side[0] * s, HANG - 0.42, side[1] * s], d, [4.4, 0.34, 0.16], DARK, 'fblrtu', LAYER.metal)
  return { shell: shell.build(), floor: floor.build(), glass: glass.build() }
}

/** Where other passengers stand on the floor: bearing in degrees from the player, and metres from the middle. */
const OTHERS: [number, number, Stander['kind']][] = [[42, 1.95, 'woman'], [68, 1.9, 'man'], [118, 1.95, 'elder'], [150, 1.7, 'skirt'], [178, 2, 'jacket'], [214, 1.9, 'bob'], [262, 1.95, 'runner'], [312, 2, 'long']]

export function Cableway({ solid, crowd, phone }: { solid: Material; crowd: Material; phone: boolean }) {
  const cars = useRef<(Group | null)[]>([]), floors = useRef<(Group | null)[]>([]), pane = useRef<Mesh>(null), ride = useRef({ way: null as 'up' | 'down' | null, since: 0 })
  const kit = useMemo(() => {
    const pos: number[] = [], n = 48
    // Two carrying ropes and a pulling rope for each car.
    for (const side of [-1, 1]) for (const [off, low] of [[-0.5, 0], [0.5, 0], [0, 0.5]]) for (let i = 0; i < n; i++) for (const t of [i / n, (i + 1) / n]) { const p = ropeAt(-0.012 + t * 1.022, side); pos.push(p[0] - WAY[1] * off, p[1] - low, p[2] + WAY[0] * off) }
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(pos, 3))
    return { ...cabin(), ropes: new LineSegments(g, new LineBasicMaterial({ color: '#2b3034', transparent: true, opacity: 0.75, fog: false })), pane: new MeshStandardMaterial({ color: '#0d1a20', transparent: true, opacity: 0.34, roughness: 0.08, metalness: 0.2, depthWrite: false, side: DoubleSide }), aim: new Vector3() }
  }, [])
  const others = useMemo(() => OTHERS.slice(0, phone ? 6 : 8).map(([deg, r, kind]): Stander => { const a = (deg * Math.PI) / 180; return { at: [Math.sin(a) * r, 0, -Math.cos(a) * r], face: [Math.sin(a), -Math.cos(a)], kind } }), [phone])
  useEffect(() => () => { kit.shell.dispose(); kit.floor.dispose(); kit.glass.dispose(); kit.ropes.geometry.dispose(); kit.ropes.material.dispose(); kit.pane.dispose(); view.hold = null; useGame.getState().set({ hidden: false }) }, [kit])

  useFrame((_, raw) => {
    const dt = browsing() ? 0 : Math.min(raw, 0.1), { car, life } = useLife.getState(), now = ride.current, h = daytime.minutes / 60
    const running = car || (h >= 7.25 && h < 21.1 && !(life && tooWindy(life)))
    if (car !== now.way) {
      Object.assign(now, { way: car, since: 0 })
      // The player always gets the first car. The other one meets it halfway.
      if (car) { cableway.time = car === 'up' ? 0 : RIDE + STAND; input.yaw = 0; input.pitch = 0.2 }
      useGame.getState().set({ hidden: !!car })
      view.hold = car ? hold : null
    }
    if (car) now.since += dt
    // From inside the windows are open.
    if (pane.current) pane.current.visible = !car
    const start = cableway.time
    if (running && (!car || now.since > SHUT)) cableway.time = (cableway.time + dt) % ROUND
    // On a day like this both cars stay in their stations.
    else if (!running && cableway.time !== 0) { const at = where(cableway.time, 0); cableway.time = at > 0 && at < 1 ? (cableway.time + dt) % ROUND : at === 1 ? RIDE + 1 : 0 }
    cableway.moving = cableway.time !== start && where(start, 0) > 0 && where(start, 0) < 1
    for (const i of [0, 1] as const) {
      const g = cars.current[i], f = floors.current[i], t = where(cableway.time, i), p = ropeAt(t, i ? 1 : -1), sway = Math.sin(cableway.time * 0.9 + i) * 0.006 * (1 + 4 * WIND.strength.value) * Math.min(1, t * 12, (1 - t) * 12)
      if (!g || !f) continue
      g.position.set(p[0], p[1] - HANG, p[2])
      g.rotation.set(sway * 0.6, 0, sway)
      // Turning the same way going down as going up.
      f.rotation.y = (now.way === 'down' ? t - 1 : -t) * Math.PI * 2
    }
    if (car && now.since > RIDE + SHUT + 0.8) leaveCar()
  }, -2)

  const hold = useMemo(() => (camera: { position: Vector3; lookAt: (v: Vector3) => void }) => {
    const { way, since } = ride.current, g = cars.current[0]
    if (!way || !g) return
    // The floor carries the player round with it, and their view as well.
    const a = turned(Math.max(0, since - SHUT))
    camera.position.set(g.position.x + Math.sin(a) * PLACE, g.position.y + EYES, g.position.z - Math.cos(a) * PLACE)
    const yaw = input.yaw + a, c = Math.cos(input.pitch)
    kit.aim.set(Math.sin(yaw) * c, -Math.sin(input.pitch), -Math.cos(yaw) * c).add(camera.position)
    camera.lookAt(kit.aim)
  }, [kit])
  const inside = () => !!useLife.getState().car

  return (
    <>
      <primitive object={kit.ropes} />
      {[0, 1].map((i) => (
        <group key={i} ref={(g) => { cars.current[i] = g }}>
          <mesh geometry={kit.shell} material={solid} castShadow receiveShadow />
          <group ref={(g) => { floors.current[i] = g }}>
            <mesh geometry={kit.floor} material={solid} receiveShadow />
            {!i && <Folk list={others} material={crowd} seen={inside} seed={3} />}
          </group>
          <mesh ref={i ? undefined : pane} geometry={kit.glass} material={kit.pane} renderOrder={3} />
        </group>
      ))}
    </>
  )
}
