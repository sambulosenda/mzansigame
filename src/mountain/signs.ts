/** Painted boards, so people can find the cable car, the café and the way down. */
import { BufferGeometry, CanvasTexture, Float32BufferAttribute, MeshStandardMaterial, SRGBColorSpace } from 'three'
import type { Pt } from '../shared/geometry'

const ROWS = ['CABLE CAR', 'TICKETS', 'CAFÉ', 'SHOP', 'TOILETS', 'MACLEAR’S BEACON  45 min', 'CLOSED TODAY: STRONG WIND', 'OPEN  07:30 to 21:00'] as const
export type Words = (typeof ROWS)[number]
/** Six times wider than high. */
export const SHAPE = 6
export function signMaterial() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, w = 1024, h = w / SHAPE
  c.width = w; c.height = h * ROWS.length
  ROWS.forEach((words, i) => {
    g.fillStyle = i === 6 ? '#9c1f1b' : i === 7 ? '#1f6b3f' : '#2b2f30'; g.fillRect(0, i * h, w, h)
    g.strokeStyle = g.fillStyle = '#f3efe4'; g.lineWidth = 5; g.strokeRect(12, i * h + 12, w - 24, h - 24)
    g.textAlign = 'center'; g.textBaseline = 'middle'
    let px = h * 0.62
    do g.font = `700 ${px--}px "Trebuchet MS", "Gill Sans", Arial, sans-serif`
    while (g.measureText(words).width > w * 0.88)
    g.fillText(words, w / 2, (i + 0.54) * h)
  })
  const map = new CanvasTexture(c)
  map.colorSpace = SRGBColorSpace; map.anisotropy = 8
  return new MeshStandardMaterial({ map, roughness: 0.6 })
}
/** `face` is the side it is read from. `y` is its lower edge. */
export function signGeometry(list: { words: Words; at: Pt; y: number; face: Pt; wide: number }[]) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], nor: number[] = []
  for (const { words, at, y, face, wide } of list) {
    const n = pos.length / 3, i = ROWS.indexOf(words), u: Pt = [face[1], -face[0]], h = wide / SHAPE
    for (const [s, t] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { pos.push(at[0] + u[0] * s * wide, y + t * h, at[1] + u[1] * s * wide); uv.push(s + 0.5, 1 - (i + 1 - t) / ROWS.length); nor.push(face[0], 0, face[1]) }
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setIndex(idx)
  return g
}
