/** The better picture for phones: what shows most of the high-quality look in `src/fine`, worked out in cheaper ways. Loaded before the first frame, and never on computers. */
import { ShaderChunk } from 'three'
import { finish } from '../city/finish'
import type { PhoneParts } from '../city/finish'
import { fineCar } from '../fine/cars'
import { CABIN_VERTEX } from '../fine/cabin'
import { mountainFor } from '../fine/cliffs'
import { farCar } from '../fine/far'
import { DIFFER, PERSON_HEAD, PERSON_SUN, PERSON_SURFACE, PERSON_VERTEX, manly } from '../fine/people'
import { loadRooms, roomsFor } from '../fine/rooms'
import { FINE } from '../fine/state'
import { SKY } from '../city/daylight'
import { LAYER } from '../city/surfaces'
import { CABIN } from './cabin'
import { WARMTH } from './warmth'

/** Dots across each room's picture. */
const ROOM = 256

const HEAD = /* glsl */ `
  #define FINE 1
  ${WARMTH.head}
  ${roomsFor({ steps: 8, closer: 3, thrifty: true })}
  ${CABIN}`

const SURFACE = /* glsl */ `
  // Polished paint is deepest seen square on.
  if (id == ${LAYER.gloss}) { surfaceRough = 0.16; diffuseColor.rgb *= mix(0.72, 1.06, abs(dot(normalize(vNormal), normalize(vViewPosition)))); }
  if (id == ${LAYER.carGlass}) { glow = cabin(vMetres.x, vMetres.y > 0.5); diffuseColor.rgb = vec3(0.004); surfaceRough = 0.04; mirror = 1.0; }`

const MIRROR = /* glsl */ `
  // Round a tight corner the whole street is squeezed into a few dots, which would sparkle.
  vec3 seen = textureLod(street, way, max(surfaceRough * 5.0, log2(max(1.0, 90.0 * length(fwidth(way)))))).rgb;
  if (id == ${LAYER.glass} || id == ${LAYER.shopGlass}) { bounce_ = mix(0.1, 1.0, pow(1.0 - facing, 5.0)); glow *= id == ${LAYER.shopGlass} ? mix(0.5, 1.0, lamps) : 1.0; }`

const parts: PhoneParts = {
  uniforms: { rooms: FINE.rooms, roomsOn: FINE.roomsOn, dark: SKY.lamps },
  vertex: CABIN_VERTEX,
  fragment: { head: HEAD, surface: SURFACE, ambient: WARMTH.ambient, mirror: MIRROR, end: '', room: 'glow = roomsOn > 0.5 ? inside(vMetres, toward, shop) : room(vMetres, toward, shop);' },
  person: { shape: 'differ(posed, WHO, limb);', vertexHead: `flat varying int vWho; varying float vMan;\n${DIFFER}`, vertex: PERSON_VERTEX, head: PERSON_HEAD, surface: PERSON_SURFACE, normal: '', manly },
  plain: (shader) => {
    shader.uniforms.dark = SKY.lamps
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${WARMTH.head}\nvoid main() {`).replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${WARMTH.ambient}`)
  },
  mountain: mountainFor('phone'),
  car: fineCar, farCar,
}

/** Lets skin and hair use the sun's light, right after it has been added. */
function sunOnPeople() {
  const from = ShaderChunk.lights_fragment_begin, at = from.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )')
  if (at < 0 || from.includes('PEOPLE')) return
  ShaderChunk.lights_fragment_begin = `${from.slice(0, at)}#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )\n${PERSON_SUN}\n#endif\n${from.slice(at)}`
}

export function prepare() {
  // Until they arrive, or if they don't, windows show plain rooms.
  loadRooms('./looks/phone', ROOM).catch(() => {})
  sunOnPeople()
  finish.phone = parts
}
