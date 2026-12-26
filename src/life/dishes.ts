/** Food on a table at the smaller places to eat, centred on the plate. */
import type { BufferGeometry } from 'three'
import { Mesher, hex, shade } from '../city/mesher'
import type { V3 } from '../city/mesher'
import { LAYER } from '../city/surfaces'
import { DISHES as OURS, buildDish as buildOurs } from './diner'
import type { Dish } from './rules'

export function buildFood(dish: Dish): BufferGeometry {
  if ((OURS as readonly string[]).includes(dish)) return buildOurs(dish as (typeof OURS)[number])
  const m = new Mesher(), up = (x: number, y: number, z: number): V3 => [x, y, z]
  const round = (x: number, y: number, z: number, low: number, top: number, high: number, c: number, layer: number = LAYER.plain, sides = 14) => m.column(up(x, y, z), low, top, high, hex(c), sides, true, layer)
  const blob = (x: number, z: number, r: number, h: number, c: number, y = 0.02) => { m.column(up(x, y, z), r, r * 0.72, h * 0.6, hex(c), 10, false); m.column(up(x, y + h * 0.6, z), r * 0.72, r * 0.2, h * 0.4, shade(hex(c), 1.1), 10, true) }
  const slab = (x: number, y: number, z: number, turn: number, w: number, h: number, d: number, c: number, layer: number = LAYER.plain) => m.box(up(x, y, z), [Math.cos(turn), Math.sin(turn)], [w, h, d], hex(c), 'fblrtu', layer)
  const plate = (r = 0.145, c = 0xf3efe6) => round(0, 0, 0, r * 0.62, r, 0.018, c, LAYER.gloss, 22)
  const basket = () => { slab(0, 0, 0, 0, 0.27, 0.025, 0.18, 0x8f2f24, LAYER.gloss); slab(0, 0.025, 0, 0, 0.25, 0.003, 0.165, 0xf0e8d6) }
  const chips = (x: number, z: number, n = 14, y = 0.028) => { for (let i = 0; i < n; i++) { const a = i * 1.9; slab(x + Math.cos(a) * 0.028, y + (i % 4) * 0.012, z + Math.sin(a) * 0.028, a, 0.07, 0.012, 0.012, i % 3 ? 0xe8bc58 : 0xd9a03f) } }
  const bowl = (c: number) => { round(0, 0, 0, 0.055, 0.105, 0.055, c, LAYER.gloss, 18) }
  if (dish === 'cup') {
    round(0, 0, 0, 0.055, 0.075, 0.01, 0xf3efe6, LAYER.gloss, 16)
    round(0, 0.01, 0, 0.026, 0.042, 0.06, 0xf3efe6, LAYER.gloss, 16)
    round(0, 0.07, 0, 0.038, 0.038, 0.002, 0x7a4a2a, LAYER.gloss, 16)
    round(0.004, 0.072, 0, 0.018, 0.012, 0.001, 0xe9d3b0, LAYER.gloss, 8)
  } else if (dish === 'glass') {
    round(0, 0, 0, 0.03, 0.038, 0.14, 0xb5562a, LAYER.gloss, 12)
    round(0, 0.14, 0, 0.038, 0.036, 0.012, 0xf3e6d0, LAYER.plain, 12)
    slab(0.012, 0.1, 0, 0.4, 0.006, 0.11, 0.006, 0xb3202a)
  } else if (dish === 'burger' || dish === 'steak' || dish === 'chicken') {
    if (dish === 'chicken') basket(); else plate(0.15)
    chips(-0.07, 0.02)
    if (dish === 'burger') {
      round(0.055, 0.02, 0, 0.05, 0.054, 0.022, 0xd9a45a); round(0.055, 0.042, 0, 0.058, 0.058, 0.018, 0x5a2d1a); slab(0.055, 0.06, 0, 0.5, 0.1, 0.005, 0.1, 0xf0b83a)
      round(0.055, 0.065, 0, 0.062, 0.058, 0.008, 0x6f9a3a); round(0.055, 0.073, 0, 0.056, 0.044, 0.024, 0xc98a3f); round(0.055, 0.097, 0, 0.044, 0.016, 0.014, 0xc98a3f)
    } else if (dish === 'steak') { slab(0.05, 0.02, 0, 0.5, 0.13, 0.024, 0.085, 0x5a2d1c, LAYER.stucco); blob(0.05, 0, 0.014, 0.01, 0xf2dc7a, 0.043); blob(0, 0.09, 0.028, 0.02, 0x5f8f3a) }
    else for (const [x, z, a] of [[0.045, -0.03, 0.3], [0.06, 0.04, 1.2]]) { slab(x, 0.028, z, a, 0.1, 0.04, 0.06, 0xc0702c, LAYER.stucco); slab(x + 0.05 * Math.cos(a), 0.035, z + 0.05 * Math.sin(a), a, 0.05, 0.022, 0.022, 0xb8642a) }
  } else if (dish === 'pizza') {
    round(0, 0, 0, 0.16, 0.16, 0.008, 0x9a6b43, LAYER.planks, 24); round(0, 0.008, 0, 0.15, 0.145, 0.013, 0xd9a45a, LAYER.stucco, 24); round(0, 0.0205, 0, 0.128, 0.128, 0.002, 0xc23a22, LAYER.plain, 24)
    for (let i = 0; i < 13; i++) { const a = i * 2.4, r = 0.028 * Math.sqrt(i + 0.6); round(Math.cos(a) * r, 0.022, Math.sin(a) * r, 0.022, 0.015, 0.005, i % 4 ? 0xf6ecd2 : 0x4a7a2f, LAYER.plain, 8) }
  } else if (dish === 'wrap' || dish === 'gatsby') {
    if (dish === 'wrap') plate(); else basket()
    const long = dish === 'wrap' ? 0.17 : 0.23
    slab(0, 0.022, 0, 0.3, long, 0.045, 0.062, dish === 'wrap' ? 0xe6cfa0 : 0xd09a50, LAYER.stucco); slab(0, 0.05, 0, 0.3, long * 0.97, 0.022, 0.035, 0x8a4a26); slab(0, 0.062, 0.012, 0.3, long * 0.92, 0.012, 0.018, 0x6f9a3a)
    if (dish === 'gatsby') chips(0, 0, 9, 0.06); else blob(0.04, 0.08, 0.026, 0.02, 0xf4efe2)
  } else if (dish === 'injera') {
    round(0, 0, 0, 0.19, 0.2, 0.012, 0xc9a679, LAYER.stucco, 26); round(0, 0.012, 0, 0.185, 0.18, 0.006, 0xd6c3a0, LAYER.stucco, 26)
    const heaps = [0x9b2a1a, 0xe0a83a, 0x5f7f34, 0xc9691f, 0xe9dcc0, 0x6a3a1e]
    heaps.forEach((c, i) => { const a = (i / 6) * 6.2832; blob(Math.cos(a) * 0.105, Math.sin(a) * 0.105, 0.042, 0.03, c, 0.018) }); blob(0, 0, 0.04, 0.036, 0x7a2416, 0.018)
  } else if (dish === 'sushi') {
    slab(0, 0, 0, 0, 0.26, 0.016, 0.13, 0x23211f, LAYER.gloss)
    for (let i = 0; i < 8; i++) { const x = -0.09 + (i % 4) * 0.055, z = i < 4 ? -0.028 : 0.028; round(x, 0.016, z, 0.021, 0.021, 0.026, 0xf4f0e6, LAYER.stucco, 10); round(x, 0.042, z, 0.017, 0.012, 0.01, 0xf0793f, LAYER.gloss, 8) }
    blob(0.108, 0.03, 0.014, 0.014, 0x9bbf5a, 0.016); blob(0.108, -0.025, 0.017, 0.014, 0xf2b9b0, 0.016)
  } else if (dish === 'curry' || dish === 'bowl') {
    if (dish === 'curry') { plate(0.155); round(0.05, 0.018, 0, 0.045, 0.062, 0.04, 0xb4703a, LAYER.metal, 16); round(0.05, 0.058, 0, 0.055, 0.052, 0.004, 0xd9691f, LAYER.gloss, 16); blob(-0.065, 0, 0.055, 0.05, 0xf6f0de); blob(0.055, 0.004, 0.012, 0.01, 0xfaf4ea, 0.06) }
    else { bowl(0x23405a); round(0, 0.05, 0, 0.092, 0.085, 0.012, 0xe0b86a, LAYER.stucco, 16); for (let i = 0; i < 9; i++) { const a = i * 2.4; slab(Math.cos(a) * 0.045, 0.06, Math.sin(a) * 0.045, a, 0.05, 0.012, 0.012, [0x6f9a3a, 0xc9793a, 0xd9453a][i % 3]) } }
  } else if (dish === 'bunny') {
    plate(); slab(0, 0.018, 0, 0.3, 0.12, 0.085, 0.11, 0xc98a45, LAYER.stucco); slab(0, 0.103, 0, 0.3, 0.095, 0.006, 0.085, 0xb0521c, LAYER.gloss); for (let i = 0; i < 7; i++) blob(Math.cos(i * 2.4) * 0.03, Math.sin(i * 2.4) * 0.026, 0.012, 0.012, 0xe9d3a4, 0.107)
  } else if (dish === 'samoosas') {
    plate(0.12)
    for (const [x, z, a] of [[-0.035, 0.01, 0.2], [0.04, 0.02, 2.2], [0, -0.045, 4.1]]) {
      const p = [0, 1, 2].map((k): V3 => [x + Math.cos(a + k * 2.094) * 0.05, 0.02, z + Math.sin(a + k * 2.094) * 0.05]), tip: V3 = [x, 0.055, z], c = hex(0xd0903c)
      for (let k = 0; k < 3; k++) { m.face(p[(k + 1) % 3], p[k], tip, c, LAYER.stucco); m.face(p[k], p[(k + 1) % 3], tip, c, LAYER.stucco) }
    }
  } else if (dish === 'vetkoek') { plate(0.13); round(0, 0.018, 0, 0.055, 0.07, 0.025, 0xb8742e, LAYER.stucco); round(0, 0.043, 0, 0.066, 0.064, 0.016, 0x5a2d1a, LAYER.stucco); round(0, 0.059, 0, 0.07, 0.045, 0.03, 0xc07f38, LAYER.stucco) }
  else if (dish === 'cone') {
    round(0, 0, 0, 0.032, 0.028, 0.05, 0xf3efe6, LAYER.gloss, 12); round(0, 0.01, 0, 0.006, 0.036, 0.12, 0xd9a45a, LAYER.stucco, 12)
    blob(0, 0, 0.044, 0.06, 0xf2a7b5, 0.125); blob(0.006, 0, 0.036, 0.055, 0x6a4028, 0.17)
  } else if (dish === 'salad') { bowl(0xf3efe6); for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.02 * Math.sqrt(i); blob(Math.cos(a) * r, Math.sin(a) * r, 0.022, 0.024, [0x6f9a3a, 0x8fb84a, 0xd2453a, 0xf4efe2, 0x7a3a66][i % 5], 0.048) } }
  else if (dish === 'sandwich') { plate(); for (const [x, a] of [[-0.035, 0.5], [0.045, 0.9]]) { slab(x, 0.018, 0, a, 0.085, 0.016, 0.085, 0xd9b27a, LAYER.stucco); slab(x, 0.034, 0, a, 0.086, 0.012, 0.086, 0x8fb84a); slab(x, 0.046, 0, a, 0.085, 0.016, 0.085, 0xcf9f60, LAYER.stucco) } }
  else if (dish === 'cake') { plate(0.1); slab(0, 0.018, 0, 0.4, 0.09, 0.012, 0.055, 0xc99a55, LAYER.stucco); slab(0, 0.03, 0, 0.4, 0.088, 0.028, 0.053, 0xf6e8c4); slab(0, 0.058, 0, 0.4, 0.07, 0.002, 0.03, 0x8a5226) }
  else if (dish === 'breakfast') {
    plate(0.155)
    for (const [x, z] of [[-0.04, -0.045], [0.035, -0.055]]) { round(x, 0.018, z, 0.036, 0.03, 0.005, 0xfaf6ec, LAYER.gloss, 12); blob(x, z, 0.014, 0.012, 0xf0a52a, 0.022) }
    for (let i = 0; i < 3; i++) slab(-0.05 + i * 0.022, 0.018, 0.04, 1.2, 0.1, 0.007, 0.018, i % 2 ? 0x9b3a26 : 0xb8543a)
    slab(0.07, 0.018, 0.03, 0.5, 0.075, 0.014, 0.075, 0xcf9f60, LAYER.stucco); blob(0.005, 0.085, 0.02, 0.018, 0xd2453a)
  } else if (dish === 'mezze') {
    plate(0.15); round(-0.05, 0.018, -0.02, 0.05, 0.055, 0.02, 0xead9ae, LAYER.stucco); round(-0.05, 0.038, -0.02, 0.016, 0.01, 0.003, 0xc9791f, LAYER.gloss, 8)
    for (let i = 0; i < 5; i++) blob(0.05 + (i % 2) * 0.025, -0.05 + i * 0.012, 0.011, 0.016, i % 2 ? 0x4a5c2a : 0x3a2436)
    for (const k of [0, 1, 2]) slab(0.045, 0.018 + k * 0.009, 0.06 - k * 0.012, 0.3 + k * 0.3, 0.09, 0.009, 0.05, 0xe0c28a, LAYER.stucco)
  } else {
    plate(0.155)
    blob(-0.055, -0.03, 0.055, 0.045, 0xf6f0de); blob(0.05, -0.04, 0.05, 0.036, 0x8a4a26); blob(0.055, 0.05, 0.042, 0.03, 0x5f8f3a); blob(-0.03, 0.065, 0.04, 0.03, 0xe0a83a)
  }
  return m.build()
}
