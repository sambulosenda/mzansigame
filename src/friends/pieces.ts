/** What friends see besides walking: a body that falls, bends down or throws, and the things people kick about. Both sides import this file. */
import { BONES, HIPS, MOMENT } from '../city/skeleton'
import type { Quat } from '../physics/solver'

const TURN = Math.PI * 2

/** One moment of somebody's whole body, for when walking doesn't describe it. `part` changes whenever it is told from a new direction, `last` ends it. */
export type Moving = { slot: number; area: number; x: number; y: number; z: number; facing: number; part: number; last: boolean; moment: Float32Array }
const HEAD = 17, HIP = 8000
export const BODY = HEAD + BONES * 3 + 9 * 2
export function packBody({ slot, area, x, y, z, facing, part, last, moment }: Moving) {
  const v = new DataView(new ArrayBuffer(BODY))
  v.setUint8(0, slot); v.setUint8(1, area)
  v.setFloat32(2, x); v.setFloat32(6, y); v.setFloat32(10, z)
  v.setUint16(14, Math.round((((facing % TURN) + TURN) % TURN) / TURN * 65536) & 65535)
  v.setUint8(16, (part & 127) | (last ? 128 : 0))
  for (let b = 0; b < BONES; b++) { const o = b * 4, s = moment[o + 3] < 0 ? -127 : 127; for (let i = 0; i < 3; i++) v.setInt8(HEAD + b * 3 + i, Math.round(moment[o + i] * s)) }
  for (let i = 0; i < 9; i++) v.setInt16(HEAD + BONES * 3 + i * 2, Math.max(-32767, Math.min(32767, Math.round(moment[HIPS + i] * HIP))))
  return new Uint8Array(v.buffer)
}
export function unpackBody(bytes: unknown): Moving | null {
  if (!(bytes instanceof Uint8Array) || bytes.length !== BODY) return null
  const v = new DataView(bytes.buffer, bytes.byteOffset, BODY), x = v.getFloat32(2), y = v.getFloat32(6), z = v.getFloat32(10), moment = new Float32Array(MOMENT)
  if (!Number.isFinite(x + y + z)) return null
  for (let b = 0; b < BONES; b++) {
    let l = 0
    for (let i = 0; i < 3; i++) l += (moment[b * 4 + i] = v.getInt8(HEAD + b * 3 + i) / 127) ** 2
    moment[b * 4 + 3] = Math.sqrt(Math.max(0, 1 - l))
  }
  for (let i = 0; i < 9; i++) moment[HIPS + i] = v.getInt16(HEAD + BONES * 3 + i * 2) / HIP
  return { slot: v.getUint8(0), area: v.getUint8(1), x, y, z, facing: (v.getUint16(14) / 65536) * TURN, part: v.getUint8(16) & 127, last: v.getUint8(16) > 127, moment }
}

/** Where one loose thing is. `rests` when it has come to lie still, `held` while it is in the sender's hands, `big` if it is worth braking for. */
export type Piece = { id: number; x: number; y: number; z: number; q: Quat; rests: boolean; held: boolean; big: boolean }
const PIECE = 18
/** Most things in one message, the head of which says who sent it and where. The street itself has no slot. */
export const MANY = 12, NOBODY = 255
export function packPieces(slot: number, area: number, all: Piece[]) {
  const v = new DataView(new ArrayBuffer(2 + all.length * PIECE))
  v.setUint8(0, slot); v.setUint8(1, area)
  all.forEach(({ id, x, y, z, q, rests, held, big }, i) => {
    const at = 2 + i * PIECE
    v.setUint8(at, id)
    v.setFloat32(at + 1, x); v.setFloat32(at + 5, y); v.setFloat32(at + 9, z)
    for (let k = 0; k < 4; k++) v.setInt8(at + 13 + k, Math.round(q[k] * 127))
    v.setUint8(at + 17, (rests ? 1 : 0) | (held ? 2 : 0) | (big ? 4 : 0))
  })
  return new Uint8Array(v.buffer)
}
export function unpackPieces(bytes: unknown): { slot: number; area: number; all: Piece[] } | null {
  if (!(bytes instanceof Uint8Array) || bytes.length < 2 || (bytes.length - 2) % PIECE) return null
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), all: Piece[] = []
  for (let at = 2; at < bytes.length; at += PIECE) {
    const x = v.getFloat32(at + 1), y = v.getFloat32(at + 5), z = v.getFloat32(at + 9), q = [0, 1, 2, 3].map((k) => v.getInt8(at + 13 + k)), l = Math.hypot(...q), how = v.getUint8(at + 17)
    if (!Number.isFinite(x + y + z) || !l) return null
    all.push({ id: v.getUint8(at), x, y, z, q: q.map((n) => n / l) as Quat, rests: !!(how & 1), held: !!(how & 2), big: !!(how & 4) })
  }
  return { slot: v.getUint8(0), area: v.getUint8(1), all }
}
