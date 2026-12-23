/**
 * Two terrains come out of the satellite surface model:
 * - the mountain, kept as measured, with summits corrected to their surveyed heights
 * - the city ground, with buildings filtered out so streets slope smoothly
 */
import { toLonLat, toWorld } from './area'
import type { Pt } from './area'
import { loadRaster } from './rasters'

/** Surveyed summit heights. A 30 m grid shaves the top off sharp peaks. */
const SUMMITS = [
  { name: "Lion's Head", lonLat: [18.3892, -33.9356], height: 669, radius: 110 },
  { name: "Devil's Peak", lonLat: [18.4394, -33.9544], height: 1000, radius: 90 },
  { name: "Maclear's Beacon", lonLat: [18.4256, -33.9669], height: 1086, radius: 150 },
]

/** Everything below this is city, where the model sees roofs instead of ground. */
const CITY_TOP = 110
const MOUNTAIN_FROM = 160

type Grid = { width: number; height: number; data: Float32Array }

/** Sliding minimum or maximum over a disc. */
function morph(g: Grid, radius: number, pick: (a: number, b: number) => number): Grid {
  const out = new Float32Array(g.data.length)
  for (let r = 0; r < g.height; r++)
    for (let c = 0; c < g.width; c++) {
      let best = g.data[r * g.width + c]
      for (let dr = -radius; dr <= radius; dr++)
        for (let dc = -radius; dc <= radius; dc++) {
          const rr = r + dr, cc = c + dc
          if (dr * dr + dc * dc > radius * radius || rr < 0 || cc < 0 || rr >= g.height || cc >= g.width) continue
          best = pick(best, g.data[rr * g.width + cc])
        }
      out[r * g.width + c] = best
    }
  return { ...g, data: out }
}

function blur(g: Grid, sigma: number): Grid {
  const reach = Math.ceil(sigma * 2.5)
  const pass = (src: Float32Array, dr: number, dc: number) => {
    const out = new Float32Array(src.length)
    for (let r = 0; r < g.height; r++)
      for (let c = 0; c < g.width; c++) {
        let sum = 0, weight = 0
        for (let k = -reach; k <= reach; k++) {
          const rr = r + k * dr, cc = c + k * dc
          if (rr < 0 || cc < 0 || rr >= g.height || cc >= g.width) continue
          const w = Math.exp(-(k * k) / (2 * sigma * sigma))
          sum += w * src[rr * g.width + cc]
          weight += w
        }
        out[r * g.width + c] = sum / weight
      }
    return out
  }
  return { ...g, data: pass(pass(g.data, 0, 1), 1, 0) }
}

export type HeightAt = (p: Pt) => number

export function buildTerrain() {
  const raw = loadRaster('terrain')
  const surface: Grid = { width: raw.width, height: raw.height, data: raw.data }
  const opened = blur(morph(morph(surface, 10, Math.min), 10, Math.max), 2.2)

  const merged = Float32Array.from(surface.data, (h, i) => {
    const ground = Math.min(opened.data[i], h + 4)
    const t = Math.min(1, Math.max(0, (h - CITY_TOP) / (MOUNTAIN_FROM - CITY_TOP)))
    return Math.max(0, ground + (h - ground) * t)
  })

  const peaks = SUMMITS.map((s) => ({ ...s, at: toWorld(s.lonLat), lift: 0 }))
  const sample = (p: Pt) => {
    const [lon, lat] = toLonLat(p)
    const x = Math.min(raw.width - 1.001, Math.max(0, (lon - raw.left) / raw.pixel[0] - 0.5))
    const y = Math.min(raw.height - 1.001, Math.max(0, (lat - raw.top) / raw.pixel[1] - 0.5))
    const c = Math.floor(x), r = Math.floor(y), u = x - c, v = y - r
    const at = (rr: number, cc: number) => merged[rr * raw.width + cc]
    return (at(r, c) * (1 - u) + at(r, c + 1) * u) * (1 - v) + (at(r + 1, c) * (1 - u) + at(r + 1, c + 1) * u) * v
  }
  for (const p of peaks) p.lift = p.height - sample(p.at)

  const heightAt: HeightAt = (p) => {
    let h = sample(p)
    for (const s of peaks) h += s.lift * Math.exp(-(((p[0] - s.at[0]) ** 2 + (p[1] - s.at[1]) ** 2) / s.radius ** 2))
    return h
  }
  return { heightAt }
}
