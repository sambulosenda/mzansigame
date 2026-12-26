/** First Thursdays on Church Street: pictures on show, strings of lights, a band, a braai and everyone who came. */
import { boundsOf } from '../player/bounds'
import { createPath } from '../city/props'
import { createLane, weave } from '../city/weave'
import { footings } from '../city/footing'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DynamicDrawUsage, Matrix4, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three'
import type { InstancedMesh, Material, Mesh, Points, Vector3 } from 'three'
import type { City } from '../city/data'
import { SKY } from '../city/daylight'
import { strideTurn } from '../city/gait'
import { festive } from '../city/lamps'
import { WARM, halo } from '../city/Lighting'
import { WALKERS, personGeometry } from '../city/loft'
import { Mesher, hex, shade } from '../city/mesher'
import type { Rgb, V3 } from '../city/mesher'
import { Patches, place } from '../city/moving'
import { Figure, bodies, talks, waits } from '../city/poses'
import { shading } from '../city/sight'
import { PAVEMENT } from '../city/streets'
import { LAYER } from '../city/surfaces'
import type { Pt } from '../shared/geometry'
import { player, useGame, view } from '../store'
import { paintPicture } from './art'
import { steamMaterial } from './CoffeeCart'
import { ACROSS, ALONG, BAND, BOARD, BRAAI, HANGS, guests, mallAt } from './mall'
import type { Guest, Role } from './mall'
import { GALLERIES, gathering } from './nights'
import type { Places } from './places'
import { useLife } from './store'

const full = () => { const { life } = useLife.getState(); return life ? gathering(life.week, life.day, life.time) : 0 }

export function FirstThursday({ city, places, solid, crowd, phone }: { city: City; places: Places; solid: Material; crowd: Material; phone: boolean }) {
  // Nothing here exists, or costs anything, on any other evening.
  const on = useLife((s) => !!s.life && gathering(s.life.week, s.life.day, s.life.time) > 0)
  return on && (
    <>
      <Show city={city} places={places} solid={solid} phone={phone} />
      <Guests city={city} places={places} material={crowd} phone={phone} />
      <Close city={city} places={places} />
    </>
  )
}

/** Where a picture's middle is, and the directions right and out of it as you face it. */
function hang(city: City, places: Places, gallery: number, picture: number) {
  const { s, side } = HANGS[gallery], t = (places.walls[gallery] - BOARD) * side, [bx, bz] = mallAt(s, t), y = city.ground.heightAt(bx, bz) + PAVEMENT
  const right: Pt = [-ALONG[0] * side, -ALONG[1] * side], out: Pt = [-ACROSS[0] * side, -ACROSS[1] * side], k = picture ? 0.84 : -0.84
  return { right, out, y, at: (r: number, up: number, o: number): V3 => [bx + right[0] * (k + r) + out[0] * o, y + up, bz + right[1] * (k + r) + out[1] * o] }
}
const WIDE = 1.36, HIGH = 1.02, EYE = 1.62

const NAVY = hex(0x223c7c), WHITE = hex(0xf0ece2), WOOD = hex(0x8a5f3c), DARK = hex(0x232323), STEEL = hex(0x8f9a9e)

/** Everything that stands still. */
function Show({ city, places, solid, phone }: { city: City; places: Places; solid: Material; phone: boolean }) {
  const gl = useThree((s) => s.gl), dots = useRef<Points>(null), smoke = useRef<Mesh>(null)
  const kit = useMemo(() => {
    const bulbs = strings(city)
    const points = new BufferGeometry()
    points.setAttribute('position', new BufferAttribute(new Float32Array(bulbs.flat(2)), 3))
    const texture = new CanvasTexture(poster(phone ? 512 : 1024))
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 8
    return {
      bulbs, points, texture, stands: stands(city, places, bulbs), pictures: pictures(city, places), glow: halo(WARM, 150), smoke: steamMaterial(), puff: new PlaneGeometry(1.1, 1.7),
      art: new MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: new Color(1, 1, 1), emissiveIntensity: 0, roughness: 0.8 }),
    }
  }, [city, places, phone])
  useEffect(() => () => { for (const k of [kit.points, kit.texture, kit.stands, kit.pictures, kit.glow, kit.smoke, kit.puff, kit.art]) k.dispose() }, [kit])
  useEffect(() => {
    for (const row of kit.bulbs.filter((_, i) => i % 2)) festive.push({ at: row[Math.floor(row.length / 2)], power: 0.42 })
    GALLERIES.forEach((_, i) => { const h = hang(city, places, i, 0); festive.push({ at: h.at(0.84, 2.85, 1.3), power: 0.2 }) })
    gl.shadowMap.needsUpdate = true
    return () => { festive.length = 0; gl.shadowMap.needsUpdate = true }
  }, [kit, city, places, gl])
  useFrame((_, raw) => {
    const lit = SKY.lamps.value * SKY.mains.value
    if (dots.current) dots.current.visible = lit > 0.02
    kit.art.emissiveIntensity = (0.22 + 0.4 * SKY.lamps.value) * SKY.mains.value
    kit.smoke.uniforms.time.value += Math.min(raw, 0.05) * 0.5
    kit.smoke.uniforms.much.value = 0.2
  })
  const [sx, sz] = mallAt(BRAAI.s - 0.45, BRAAI.t), sy = city.ground.heightAt(sx, sz) + PAVEMENT
  return (
    <>
      <mesh geometry={kit.stands} material={solid} castShadow receiveShadow />
      <mesh geometry={kit.pictures} material={kit.art} />
      <points ref={dots} geometry={kit.points} material={kit.glow} frustumCulled={false} />
      <mesh ref={smoke} geometry={kit.puff} material={kit.smoke} position={[sx, sy + 1.75, sz]} />
    </>
  )
}

/** One picture sheet for the whole street: eight pictures in two columns, then the four galleries' names. */
function poster(size: number) {
  const canvas = document.createElement('canvas'), w = size / 2, h = (w * 3) / 4, row = size / 8
  canvas.width = size
  canvas.height = size * 2
  const c = canvas.getContext('2d')!
  GALLERIES.forEach((g, i) => {
    g.pictures.forEach((p, k) => paintPicture(c, p.id, k * w, i * h, w, h))
    const y = h * 4 + i * row
    c.fillStyle = ['#1d1c1a', '#2b3f38', '#7a2b22', '#20405c'][i]
    c.fillRect(0, y, size, row)
    c.fillStyle = '#f6ecd6'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = `600 ${row * 0.56}px Georgia, "Times New Roman", serif`
    c.fillText(g.name, size / 2, y + row * 0.54)
  })
  return canvas
}

/** The pictures and name boards, each a flat card showing its part of the sheet. */
function pictures(city: City, places: Places) {
  const p: number[] = [], uv: number[] = [], n: number[] = []
  const card = (a: V3, b: V3, c: V3, d: V3, out: Pt, [u0, v0, u1, v1]: number[]) => {
    p.push(...a, ...b, ...c, ...a, ...c, ...d)
    uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1)
    for (let i = 0; i < 6; i++) n.push(out[0], 0, out[1])
  }
  GALLERIES.forEach((g, i) => {
    g.pictures.forEach((_, k) => {
      const h = hang(city, places, i, k), w = WIDE / 2, top = 1 - (i * 3) / 16
      card(h.at(-w, EYE - HIGH / 2, 0.075), h.at(w, EYE - HIGH / 2, 0.075), h.at(w, EYE + HIGH / 2, 0.075), h.at(-w, EYE + HIGH / 2, 0.075), h.out, [k / 2, top - 3 / 16, k / 2 + 0.5, top])
    })
    const h = hang(city, places, i, 0), top = 0.25 - i / 16
    card(h.at(-0.36, 2.42, 0.075), h.at(2.04, 2.42, 0.075), h.at(2.04, 2.72, 0.075), h.at(-0.36, 2.72, 0.075), h.out, [0, top - 1 / 16, 1, top])
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(n), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  return g
}

/** Strings of bulbs from wall to wall, back and forth down the mall. */
function strings(city: City): V3[][] {
  const hook = (i: number): V3 => { const [x, z] = mallAt(6 + i * 5.6, i % 2 ? 4.35 : -4.35); return [x, city.ground.heightAt(x, z) + 5.15, z] }
  return Array.from({ length: 10 }, (_, i) => {
    const a = hook(i), b = hook(i + 1), many = 17
    return Array.from({ length: many }, (_, k): V3 => { const f = (k + 0.5) / many; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f - 0.62 * 4 * f * (1 - f), a[2] + (b[2] - a[2]) * f] })
  })
}

function stands(city: City, places: Places, bulbs: V3[][]) {
  const m = new Mesher(true)
  for (const row of bulbs) row.forEach((b, i) => {
    m.box([b[0], b[1] - 0.05, b[2]], [1, 0], [0.05, 0.07, 0.05], hex(0xffd79a), 'fblrtu', LAYER.glow)
    const n = row[i + 1]
    if (!n) return
    const up = (v: V3, y: number): V3 => [v[0], v[1] + y, v[2]]
    m.quad(up(b, 0.015), up(n, 0.015), up(n, 0.03), up(b, 0.03), DARK)
    m.quad(up(n, 0.015), up(b, 0.015), up(b, 0.03), up(n, 0.03), DARK)
  })
  // White boards on feet, with a thin dark frame round each picture and a shaded lamp above.
  GALLERIES.forEach((_, i) => {
    const h = hang(city, places, i, 0), box = (r: number, up: number, o: number, size: V3, c: Rgb, layer: number) => m.box(h.at(0.84 + r, up, o), h.right, size, c, 'fblrtu', layer)
    box(0, 0.12, 0, [3.5, 2.7, 0.06], WHITE, LAYER.plain)
    for (const k of [-1.5, 1.5]) { box(k, 0, 0.1, [0.07, 0.12, 0.6], DARK, LAYER.metal) }
    for (const k of [-0.84, 0.84]) {
      box(k, EYE - HIGH / 2 - 0.035, 0.045, [WIDE + 0.07, HIGH + 0.07, 0.04], DARK, LAYER.planks)
      box(k + 0.5, EYE - HIGH / 2 - 0.2, 0.04, [0.16, 0.09, 0.02], hex(0xd8d2c2), LAYER.stucco)
      box(k, 2.28, 0.16, [0.02, 0.02, 0.3], DARK, LAYER.metal)
      box(k, 2.24, 0.3, [0.5, 0.05, 0.06], DARK, LAYER.metal)
      box(k, 2.225, 0.3, [0.46, 0.015, 0.04], hex(0xffe2b0), LAYER.glow)
    }
  })
  // The braai: half a drum on legs with coals in it, and a table with a cloth.
  {
    const y0 = (() => { const [x, z] = mallAt(BRAAI.s, BRAAI.t); return city.ground.heightAt(x, z) + PAVEMENT })()
    const p = (s: number, y: number, t: number): V3 => { const [x, z] = mallAt(BRAAI.s + s, BRAAI.t + t); return [x, y0 + y, z] }
    const box = (s: number, y: number, t: number, size: V3, c: Rgb, layer: number = LAYER.stucco) => m.box(p(s, y, t), ALONG, size, c, 'fblrtu', layer)
    for (const s of [-0.95, 0.05]) for (const t of [-0.24, 0.24]) box(s, 0, t, [0.04, 0.62, 0.04], DARK, LAYER.metal)
    box(-0.45, 0.6, 0, [1.15, 0.16, 0.42], DARK, LAYER.metal)
    box(-0.45, 0.76, 0, [1.2, 0.14, 0.6], DARK, LAYER.metal)
    box(-0.45, 0.9, 0, [1.1, 0.012, 0.5], hex(0xff5a1c), LAYER.glow)
    for (let i = 0; i < 16; i++) box(-0.99 + i * 0.072, 0.95, 0, [0.012, 0.012, 0.56], STEEL, LAYER.metal)
    // Coils of wors.
    for (const s of [-0.78, -0.42, -0.08]) for (let ring = 0; ring < 3; ring++) {
      const r = 0.05 + ring * 0.042
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; m.column(p(s + Math.cos(a) * r, 0.962, Math.sin(a) * r), 0.021, 0.017, 0.03, shade(hex(0x6b3420), 0.85 + (i % 3) * 0.14), 5, true, LAYER.gloss) }
    }
    box(1.0, 0, 0, [1.3, 0.82, 0.62], hex(0xb5472e), LAYER.stucco)
    box(1.0, 0.82, 0, [1.4, 0.03, 0.7], WHITE, LAYER.stucco)
    for (let i = 0; i < 8; i++) box(0.55 + (i % 4) * 0.13, 0.85, i < 4 ? -0.12 : 0.05, [0.1, 0.06, 0.15], hex(0xd9a05c), LAYER.stucco)
    for (const [s, c] of [[1.2, 0xb32017], [1.29, 0xe0a91c]]) m.column(p(s, 0.85, 0.1), 0.03, 0.02, 0.17, hex(c), 9, true, LAYER.gloss)
    for (let i = 0; i < 9; i++) m.column(p(1.42 + (i % 3) * 0.08, 0.85, -0.12 + Math.floor(i / 3) * 0.09), 0.036, 0.03, 0.06, hex(0x9a5a22), 7, true, LAYER.gloss)
    // Canopy on four posts.
    for (const s of [-1.35, 1.85]) for (const t of [-0.95, 0.75]) box(s, 0, t, [0.045, 2.35, 0.045], STEEL, LAYER.metal)
    const w0 = -1.5, w1 = 2, eave = 2.3, ridge = 2.75, mid = -0.1, cloth = hex(0xf0ece2)
    for (const k of [-1, 1]) {
      const t = mid + 1.05 * k, a = k > 0 ? w0 : w1, b = k > 0 ? w1 : w0
      m.quad(p(a, eave, t), p(b, eave, t), p(b, ridge, mid), p(a, ridge, mid), cloth, LAYER.stripes, [0, 0, 5, 1])
      m.quad(p(b, eave, t), p(a, eave, t), p(a, ridge, mid), p(b, ridge, mid), shade(cloth, 0.6), LAYER.stripes, [0, 0, 5, 1])
      m.quad(p(a, eave - 0.2, t), p(b, eave - 0.2, t), p(b, eave, t), p(a, eave, t), cloth, LAYER.stripes, [0, 0, 5, 1])
      m.quad(p(b, eave - 0.2, t), p(a, eave - 0.2, t), p(a, eave, t), p(b, eave, t), shade(cloth, 0.6), LAYER.stripes, [0, 0, 5, 1])
    }
    for (const [s, k] of [[w0, -1], [w1, 1]]) { const c = [p(s, eave, mid - 1.05), p(s, eave, mid + 1.05), p(s, ridge, mid)] as const; m.face(...(k > 0 ? [c[1], c[0], c[2]] as const : c), cloth, LAYER.stucco); m.face(...(k > 0 ? c : [c[1], c[0], c[2]] as const), shade(cloth, 0.6), LAYER.stucco) }
  }
  // The band: a marimba with a cloth down its front, and two drums on a stand.
  {
    const y0 = (() => { const [x, z] = mallAt(BAND.s, BAND.t); return city.ground.heightAt(x, z) + PAVEMENT })()
    const p = (s: number, y: number, t: number): V3 => { const [x, z] = mallAt(BAND.s + s, BAND.t + t); return [x, y0 + y, z] }
    const box = (s: number, y: number, t: number, size: V3, c: Rgb, layer: number = LAYER.planks) => m.box(p(s, y, t), ALONG, size, c, 'fblrtu', layer)
    box(-0.75, 0.12, -0.32, [1.62, 0.72, 0.03], NAVY, LAYER.stucco)
    for (let i = 0; i < 11; i++) for (let k = 0; k < 4; k++) box(-1.48 + i * 0.146 + (k % 2) * 0.06, 0.2 + k * 0.17, -0.338, [0.045, 0.045, 0.01], WHITE, LAYER.stucco)
    for (const s of [-1.52, 0.02]) for (const t of [-0.28, 0.2]) box(s, 0, t, [0.05, 0.84, 0.05], WOOD)
    for (const t of [-0.22, 0.14]) box(-0.75, 0.8, t, [1.6, 0.05, 0.05], WOOD)
    for (let i = 0; i < 15; i++) box(-1.47 + i * 0.103, 0.86, -0.04, [0.085, 0.028, 0.62 - i * 0.02], shade(hex(0x9c4f28), 0.85 + (i % 2) * 0.25))
    for (const [s, r, y] of [[0.68, 0.19, 0.78], [1.14, 0.16, 0.86]]) {
      m.column(p(s, 0, -0.22), r * 0.72, r, y, hex(0x7a3b1f), 16, false, LAYER.planks)
      m.column(p(s, y, -0.22), r + 0.012, r + 0.012, 0.03, hex(0xe8d9b8), 16, true, LAYER.stucco)
      for (const k of [0.3, 0.62]) m.column(p(s, y * k, -0.22), r * (0.735 + k * 0.28) + 0.008, r * (0.735 + k * 0.28) + 0.012, 0.035, hex(0xe0ab2e), 16, false, LAYER.stucco)
    }
    // The hat for tips.
    m.column(p(-0.1, 0, -1.0), 0.17, 0.17, 0.012, DARK, 14, true)
    m.column(p(-0.1, 0, -1.0), 0.09, 0.1, 0.1, DARK, 14, false)
  }
  boundsOf(city).add('first thursday', footings(m.blocks, city.ground.heightAt, city.collider), () => full() > 0)
  return m.build()
}

const SHIRTS = ['#d9483b', '#f0b429', '#2f8f83', '#4a6fb5', '#f3efe6', '#7a4fa3', '#e07a9b', '#3b3f46'].map((c) => new Color(c))

function Guests({ city, places, material, phone }: { city: City; places: Places; material: Material; phone: boolean }) {
  const all = useMemo(() => guests(places.walls, phone), [places, phone]), [kinds, setKinds] = useState(1)
  // One kind of person at a time, so the game never stops to build them all at once.
  useEffect(() => {
    if (kinds >= WALKERS.length) return
    const t = setTimeout(() => setKinds(kinds + 1), 120)
    return () => clearTimeout(t)
  }, [kinds])
  return WALKERS.slice(0, kinds).map((_, k) => <Group key={k} kind={k} city={city} material={material} all={all} beyond={phone ? 12 : 22} />)
}

/** What those who aren't just standing about do. */
const DOES: Partial<Record<Role, (i: number) => string>> = { talk: talks, play: () => 'drum', cook: () => 'stir' }

/** Everyone of one build. They stand, talk, watch and stroll, and make room for the player. */
function Group({ kind, city, material, all, beyond }: { kind: number; city: City; material: Material; all: Guest[]; beyond: number }) {
  const whole = useRef<InstancedMesh>(null), plain = useRef<InstancedMesh>(null)
  // Those who stroll go round the band, the braai and whatever else stands on the mall.
  const lane = useMemo(() => { const { fits, version } = boundsOf(city); return createLane(createPath([mallAt(0, 0), mallAt(70, 0)]), 0, fits, () => version() * 2 + (full() > 0 ? 1 : 0)) }, [city])
  const { people, levels, m, gaze } = useMemo(() => {
    const people = all.map((g, i) => ({ ...g, i, figure: new Figure(i, DOES[g.role]?.(i) ?? waits(i)), here: null as boolean | null, phase: i * 1.7, pushS: 0, pushT: 0, wish: g.t, weaver: { off: g.t, aim: g.t, cell: -1 }, size: 0.93 + ((i * 5) % 7) * 0.012 })).filter((g) => g.i % WALKERS.length === kind)
    const levels = bodies((far) => personGeometry(WALKERS[kind], false, undefined, far), people.length)
    return { people, levels, m: new Matrix4(), gaze: { x: 0, y: 0, z: 0 } as Vector3 }
  }, [all, kind])
  useEffect(() => () => levels.forEach((l) => { l.geometry.dispose(); l.lean.dispose() }), [levels])
  useFrame(({ camera, clock }, raw) => {
    const meshes = [whole.current, plain.current], used = [0, 0], dt = Math.min(raw, 0.05), now = clock.elapsedTime, much = full()
    if (!meshes[0] || !meshes[1]) return
    const e = camera.matrixWorld.elements
    gaze.x = -e[8]; gaze.z = -e[10]
    const { panel } = useLife.getState(), looking = panel === 'gallery' && view.shot
    for (const g of people) {
      const walks = g.role === 'stroll'
      if (walks) {
        g.s += g.ds * 1.15 * dt
        if (g.s > 67 || g.s < 3) { g.ds = -g.ds; g.s = Math.min(67, Math.max(3, g.s)) }
        g.phase = (g.phase + strideTurn((1.15 * dt) / g.size, 1.15)) % (Math.PI * 2)
      }
      if (walks) g.t = weave(g.weaver, lane, g.s, Math.sign(g.ds), g.wish, 1.15 * dt)
      let [x, z] = mallAt(g.s + g.pushS, g.t + g.pushT)
      // Step out of the player's way, and drift back once they have passed.
      const px = x - player.x, pz = z - player.z, gap = Math.hypot(px, pz) || 0.01, push = !looking && gap < 0.85 && g.role !== 'play' && g.role !== 'cook' ? (0.85 - gap) / gap : 0
      g.pushS += (push * (px * ALONG[0] + pz * ALONG[1]) * 8 - g.pushS * (push ? 0 : 0.7)) * dt
      g.pushT += (push * (px * ACROSS[0] + pz * ACROSS[1]) * 8 - g.pushT * (push ? 0 : 0.7)) * dt
      ;[x, z] = mallAt(g.s + g.pushS, g.t + g.pushT)
      const cx = x - camera.position.x, cz = z - camera.position.z, away = Math.hypot(cx, cz), ahead = cx * gaze.x + cz * gaze.z
      // People come and go only where the player isn't looking.
      if (g.here === null || away > 24 || ahead < -1) g.here = much > g.from * 0.9
      if (!g.here || ahead < -3 || away > 120) continue
      // Nobody stands between you and the picture.
      if (looking && ahead > 0 && ahead < 4.5 && Math.abs(cx * gaze.z - cz * gaze.x) < 1.6) continue
      const hears = g.role === 'listen' || g.role === 'play', sway = walks ? 0 : hears ? Math.sin(now * 3.7 + g.i) * 0.08 : 0
      const ds = g.ds - g.dt * sway, dtt = g.dt + g.ds * sway, bob = hears ? Math.abs(Math.sin(now * 3.7 + g.i * 0.4)) * 0.018 : 0
      const k = away > beyond ? 1 : 0, slot = used[k]++
      g.figure.stride(g.phase, walks ? 1 : 0, 1.15)
      g.figure.draw(levels[k].gait, slot, g.i, away > 50 ? 4 : k ? 2 : 1)
      meshes[k]!.setMatrixAt(slot, place(m, x, city.ground.heightAt(x, z) + PAVEMENT + bob, z, ALONG[0] * ds + ACROSS[0] * dtt, ALONG[1] * ds + ACROSS[1] * dtt, g.size))
      meshes[k]!.setColorAt(slot, SHIRTS[(g.i * 3 + kind) % SHIRTS.length])
    }
    meshes.forEach((mesh, k) => {
      mesh!.count = used[k]
      shading.set(mesh!, { shape: levels[k].lean })
      mesh!.instanceMatrix.needsUpdate = true
      if (mesh!.instanceColor) mesh!.instanceColor.needsUpdate = true
    })
  }, -0.5)
  return [whole, plain].map((ref, k) => <group key={k}><instancedMesh ref={ref} args={[levels[k].geometry, material, people.length]} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage} /><Patches of={ref} count={people.length} size={[1, 0.9]} /></group>)
}

/** Stands the camera in front of the picture you are looking at, and moves across to the other one. */
function Close({ city, places }: { city: City; places: Places }) {
  const on = useLife((s) => s.panel === 'gallery'), gallery = useLife((s) => s.gallery), picture = useLife((s) => s.picture)
  const tall = useThree((s) => s.size.height > s.size.width)
  const aim = useMemo(() => {
    const h = hang(city, places, gallery, picture)
    // The screen's text covers the bottom of a phone and the right of a computer, so the picture is moved clear of it.
    return tall ? { eye: h.at(0, 1.5, 3.1), look: h.at(0, EYE - 0.78, 0) } : { eye: h.at(0.35, 1.62, 2.1), look: h.at(0.35, EYE, 0) }
  }, [city, places, gallery, picture, tall])
  useEffect(() => {
    if (!on) return
    useGame.getState().set({ hidden: true })
    return () => { view.shot = null; useGame.getState().set({ hidden: useLife.getState().riding >= 0 }) }
  }, [on])
  useFrame((_, raw) => {
    if (!on) return
    if (!view.shot) { view.shot = { eye: [...aim.eye], look: [...aim.look] }; return }
    const k = 1 - Math.exp(-Math.min(raw, 0.1) * 5)
    for (let i = 0; i < 3; i++) { view.shot.eye[i] += (aim.eye[i] - view.shot.eye[i]) * k; view.shot.look[i] += (aim.look[i] - view.shot.look[i]) * k }
  }, -1.6)
  return null
}

/** A picture bought from a gallery, over the bed. `at` holds its corners from the bottom left. */
export function Hung({ id, at }: { id: string; at: V3[] }) {
  const kit = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 512; canvas.height = 384
    paintPicture(canvas.getContext('2d')!, id, 0, 0, 512, 384)
    const map = new CanvasTexture(canvas), geometry = new BufferGeometry()
    map.colorSpace = SRGBColorSpace
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, 1, 2, 0, 2, 3].flatMap((i) => at[i])), 3))
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]), 2))
    geometry.computeVertexNormals()
    return { map, geometry, material: new MeshStandardMaterial({ map, emissiveMap: map, emissive: new Color(1, 1, 1), emissiveIntensity: 0.16, roughness: 0.85 }) }
  }, [id, at])
  useEffect(() => () => { kit.map.dispose(); kit.geometry.dispose(); kit.material.dispose() }, [kit])
  return <mesh geometry={kit.geometry} material={kit.material} />
}
