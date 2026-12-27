/** The player's own stall and shop in the street, whoever works there, Mr Adams at his door, and friends at the street party. */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, Matrix4, MeshStandardMaterial, SRGBColorSpace } from 'three'
import type { InstancedMesh, Material } from 'three'
import { cartAt, cartFloor } from '../city/cart'
import type { City } from '../city/data'
import { SKY } from '../city/daylight'
import { personGeometry } from '../city/loft'
import type { PersonKind } from '../city/loft'
import { Mesher, hex, shade } from '../city/mesher'
import type { V3 } from '../city/mesher'
import { Patches, place } from '../city/moving'
import { Figure, manned } from '../city/poses'
import { standersIn } from '../city/standers'
import type { Stander } from '../city/standers'
import { PAVEMENT, ROAD } from '../city/streets'
import { LAYER } from '../city/surfaces'
import { boundsOf } from '../player/bounds'
import type { Pt } from '../shared/geometry'
import { player } from '../store'
import { ACROSS, BAND, mallAt } from './mall'
import { isParty, openNow } from './nights'
import { NAMES, PAINTS } from './path'
import type { PersonId, Shop } from './path'
import type { Places } from './places'
import { storeOpen } from './rules'
import type { Life } from './rules'
import { useLife } from './store'

export function Business({ city, places, solid, crowd }: { city: City; places: Places; solid: Material; crowd: Material }) {
  const shop = useLife((s) => s.life?.path.shop ?? null), playing = useLife((s) => !!s.life)
  const helping = useLife((s) => !!s.life && helperIn(s.life) && !s.life.shift?.own), adams = useLife((s) => !!s.life && storeOpen(s.life.time)), party = useLife((s) => !!s.life && isParty(s.life) && openNow(s.life))
  if (!playing) return null
  const { own } = places, door = places.spot('furniture')
  return (
    <>
      <StallBoard city={city} places={places} shop={shop} />
      <ShopFront city={city} places={places} shop={shop} />
      {shop?.kit.includes('lights') && <Lights city={city} places={places} solid={solid} />}
      {helping && <Someone city={city} material={crowd} kind="skirt" colour="#d8842b" at={own.at(0.2, -0.55)} way={own.out} pose="talk2" id="helper" there={() => { const { life } = useLife.getState(); return !!life && helperIn(life) && !life.shift?.own }} />}
      {adams && <Someone city={city} material={crowd} kind="elder" colour="#6f5a45" at={adamsAt(door)} way={[-door.face[0], -door.face[1]]} pose="wait2" id="adams" raised there={() => { const { life } = useLife.getState(); return !!life && storeOpen(life.time) }} />}
      {party && FRIENDS.map(([kind, colour, pose], i) => <Someone key={colour} city={city} material={crowd} kind={kind} colour={colour} at={mallAt(BAND.s - 5.6 - i * 0.95, BAND.t - 1.6 - (i % 2) * 0.5)} way={[-ACROSS[0], -ACROSS[1]]} pose={pose} id={`guest ${i}`} raised there={() => { const { life } = useLife.getState(); return !!life && isParty(life) && openNow(life) }} />)}
    </>
  )
}

/** Where each of the five stands, how high the ground is there, and where to look at them from. */
export function standsAt(city: City, places: Places, id: PersonId): { at: Pt; up: number; eye: Pt } {
  const { heightAt } = city.ground, { work, fruit } = places
  if (id === 'joy') { const at = work.at(0.2, -0.55); return { at, up: heightAt(...at) + ROAD, eye: work.at(0.55, 1.2) } }
  if (id === 'nomvula') { const at = fruit.at(0, -0.55); return { at, up: heightAt(...at) + ROAD, eye: fruit.at(0.35, 1.2) } }
  // From the end of the counter, where the coffee machine isn't in the way. She turns round for it.
  if (id === 'lindiwe') return { at: cartAt(-0.2, -0.85), up: cartFloor(city.ground), eye: cartAt(1.5, -0.7) }
  const door = places.spot('furniture'), { at: [x, z], face: [fx, fz] } = places.spot('crew'), adams = id === 'adams'
  const at = adams ? city.walls.resolve(...adamsAt(door), 0.35) : city.walls.resolve(x + fx * 1.5 + fz, z + fz * 1.5 - fx, 0.35), ahead = adams ? Math.atan2(-door.face[1], -door.face[0]) : Math.atan2(z - at[1], x - at[0])
  return { at, up: heightAt(...at) + PAVEMENT, eye: before(city, at, ahead) }
}
/** Where to look at someone's face from: in front of them, or as near to it as leaves no post in between. */
export function before(city: City, at: Pt, ahead: number): Pt {
  const from = (turn: number): Pt => [at[0] + Math.cos(ahead + turn) * 1.7, at[1] + Math.sin(ahead + turn) * 1.7], { fits } = boundsOf(city)
  const open = (turn: number) => { const [ex, ez] = from(turn); return [0.4, 0.55, 0.7, 0.85, 1].every((k) => fits(at[0] + (ex - at[0]) * k, at[1] + (ez - at[1]) * k, 0.16)) }
  const turn = [0.15, -0.15, 0.4, -0.4, 0.65, -0.65, 0.9, -0.9, 1.2, -1.2].find(open) ?? 0.15
  return from(turn)
}

/** Auntie Joy, Uncle Faiez, Lindiwe, Sis Nomvula and Mr Adams, in the colours they always wear. */
const FRIENDS: [PersonKind, string, string][] = [['woman', '#7a4fa3', 'talk2'], ['jacket', '#5d6b4a', 'wait2'], ['woman', '#c65a34', 'talk0'], ['woman', '#2f8f83', 'talk2'], ['elder', '#6f5a45', 'wait0']]

const helperIn = ({ path, day, time }: Life) => !!path.shop?.helper && day !== 7 && time >= 8 * 60 && time < 17 * 60
/** Beside his door, on the side away from the pavement board. */
const adamsAt = ({ at, face }: { at: Pt; face: Pt }): Pt => [at[0] + face[1] * 1.5 + face[0] * 0.4, at[1] - face[0] * 1.5 + face[1] * 0.4]

const moving = new Matrix4()
/** Draws someone where a push has sent them, until they stand as they did. */
export function follow(mesh: InstancedMesh, slot: number, s: Stander | null | undefined, size = 0.95) {
  if (!s?.stirred) return
  const { x, y, z, dx, dz } = s.now
  mesh.setMatrixAt(slot, place(moving, x, y, z, dx, dz, size))
  mesh.instanceMatrix.needsUpdate = true
}

/** One person who stands and waits, and is only drawn when the player is near. */
export function Someone({ city, material, kind, colour, at, way, pose, id, raised, there }: { city: City; material: Material; kind: PersonKind; colour: string; at: Pt; way: Pt; pose: string; id: string; /** On a pavement rather than the square. */ raised?: boolean; there: () => boolean }) {
  const ref = useRef<InstancedMesh>(null), { geometry, gait } = useMemo(() => manned(personGeometry(kind), 1), [kind]), figure = useMemo(() => new Figure(id.length, pose), [id, pose])
  const [x, z] = useMemo(() => city.walls.resolve(...at, 0.35), [city, at[0], at[1]])
  useEffect(() => () => geometry.dispose(), [geometry])
  const stood = useRef<Stander | null>(null)
  useFrame(() => {
    if (!ref.current || !(ref.current.visible = Math.hypot(player.x - x, player.z - z) < 90)) return
    follow(ref.current, 0, stood.current)
    figure.draw(gait, 0)
  }, -0.5)
  const [dx, dz] = way
  useEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const l = Math.hypot(dx, dz) || 1, y = city.ground.heightAt(x, z) + (raised ? PAVEMENT : ROAD)
    stood.current = standersIn(city).stand(id, { x, z, dx: dx / l, dz: dz / l, y }, { figure, steady: true, there })
    mesh.setMatrixAt(0, place(new Matrix4(), x, y, z, dx, dz, 0.95))
    mesh.setColorAt(0, new Color(colour))
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [city, x, z, dx, dz, colour, id, raised, there, figure])
  return <><instancedMesh ref={ref} args={[geometry, material, 1]} frustumCulled={false} /><Patches of={ref} count={1} size={[1, 0.9]} /></>
}

/** A painted board. Its lettering is drawn once, and again only when the name or the colour changes. */
function Board({ lines, paint, at, right, wide, high }: { lines: string[]; paint: number; /** Its middle. */ at: V3; /** To the right, as you face it. */ right: Pt; wide: number; high: number }) {
  const text = lines.join('\n'), [x, y, z] = at, [rx, rz] = right
  const { geometry, material, texture } = useMemo(() => {
    const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!, h = 192, w = Math.round((h * wide) / high), css = `#${paint.toString(16).padStart(6, '0')}`, rows = text.split('\n')
    canvas.width = w; canvas.height = h
    c.fillStyle = css
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#e8c878'
    c.lineWidth = 5
    c.strokeRect(12, 12, w - 24, h - 24)
    c.fillStyle = '#fbf3df'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    rows.forEach((row, i) => {
      let size = (rows.length > 1 ? (i ? 0.2 : 0.36) : 0.5) * h
      const font = () => { c.font = `700 ${size}px Georgia, "Times New Roman", serif` }
      font()
      while (c.measureText(row).width > w - 70) { size -= 2; font() }
      c.fillText(row, w / 2, h * (rows.length > 1 ? (i ? 0.74 : 0.4) : 0.53))
    })
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 8
    // The front, and a plain edge and back so it has some thickness.
    const m = new BufferGeometry(), p = (s: number, u: number, o: number) => [x + rx * s - rz * o, y + u, z + rz * s + rx * o], a = wide / 2, b = high / 2, d = -0.05
    const quads = [[p(-a, -b, 0), p(a, -b, 0), p(a, b, 0), p(-a, b, 0)], [p(a, -b, d), p(-a, -b, d), p(-a, b, d), p(a, b, d)], [p(-a, b, 0), p(a, b, 0), p(a, b, d), p(-a, b, d)], [p(-a, -b, d), p(a, -b, d), p(a, -b, 0), p(-a, -b, 0)], [p(a, -b, 0), p(a, -b, d), p(a, b, d), p(a, b, 0)], [p(-a, -b, d), p(-a, -b, 0), p(-a, b, 0), p(-a, b, d)]]
    const order = [0, 1, 2, 0, 2, 3], corner = [[0, 0], [1, 0], [1, 1], [0, 1]]
    m.setAttribute('position', new BufferAttribute(new Float32Array(quads.flatMap((q) => order.flatMap((i) => q[i]))), 3))
    m.setAttribute('uv', new BufferAttribute(new Float32Array(quads.flatMap((_, k) => order.flatMap((i) => (k ? [0.01, 0.01] : corner[i])))), 2))
    m.computeVertexNormals()
    return { geometry: m, texture, material: new MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: new Color(1, 1, 1), emissiveIntensity: 0, roughness: 0.6 }) }
  }, [text, paint, x, y, z, rx, rz, wide, high])
  useEffect(() => () => { geometry.dispose(); texture.dispose(); material.dispose() }, [geometry, texture, material])
  useFrame(() => { material.emissiveIntensity = 0.3 * SKY.lamps.value * SKY.mains.value })
  return <mesh geometry={geometry} material={material} castShadow receiveShadow />
}

const PLAIN = 0x2b3a42
/** Hangs from the front of the awning: to let, or the name once it is the player's. */
function StallBoard({ city, places, shop }: { city: City; places: Places; shop: Shop | null }) {
  const { own } = places, y = city.ground.heightAt(...own.at(0, 0)), grand = shop?.kit.includes('board')
  // On the front of the table until there is a proper board to hang.
  const [x, z] = own.at(0, grand ? 1.44 : 1.03), right: Pt = own.axis
  return shop
    ? <Board lines={[NAMES[shop.name]]} paint={PAINTS[shop.paint]} at={[x, y + (grand ? 2.12 : 0.5), z]} right={right} wide={grand ? 3.0 : 1.7} high={grand ? 0.42 : 0.3} />
    : <Board lines={['TO LET', 'Ask here']} paint={PLAIN} at={[x, y + 0.5, z]} right={right} wide={1.3} high={0.52} />
}

/** Over the door on Long Street. */
function ShopFront({ city, places, shop }: { city: City; places: Places; shop: Shop | null }) {
  const { at, face } = places.spot('shop'), [x, z] = useMemo((): Pt => {
    // Walk in from where the player stands until the wall.
    let d = 0
    while (d < 4 && !city.collider.solidAt(at[0] + face[0] * d, 0, at[1] + face[1] * d)) d += 0.02
    return [at[0] + face[0] * (d - 0.12), at[1] + face[1] * (d - 0.12)]
  }, [city, at, face])
  const y = city.ground.heightAt(...at) + PAVEMENT, right: Pt = [-face[1], face[0]]
  return shop?.shop
    ? <Board lines={[NAMES[shop.name], 'Made in Cape Town']} paint={PAINTS[shop.paint]} at={[x, y + 3.2, z]} right={right} wide={4.2} high={0.86} />
    : <Board lines={['TO LET', 'Shop with stock room']} paint={PLAIN} at={[x, y + 2.7, z]} right={right} wide={1.9} high={0.66} />
}

/** Bulbs strung along the front edge of the player's awning. */
function Lights({ city, places, solid }: { city: City; places: Places; solid: Material }) {
  const geometry = useMemo(() => {
    const m = new Mesher(), { own } = places, y = city.ground.heightAt(...own.at(0, 0))
    for (const t of [1.42, -1.42]) for (let i = 0; i < 15; i++) {
      const f = i / 14, [x, z] = own.at(-1.75 + 3.5 * f, t), h = y + 1.88 - 0.1 * Math.sin(f * Math.PI * 3) ** 2
      m.box([x, h, z], own.axis, [0.032, 0.045, 0.032], hex(0xffd79a), 'fblrtu', LAYER.glow)
      m.box([x, h + 0.045, z], own.axis, [0.26, 0.007, 0.007], shade(hex(0x2c2a28), 1), 'fblrtu')
    }
    return m.build()
  }, [city, places])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh geometry={geometry} material={solid} />
}
