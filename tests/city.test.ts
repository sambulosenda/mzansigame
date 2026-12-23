import { readFileSync, statSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createCollider } from '../src/city/collider'
import { createGround } from '../src/city/ground'
import { kioskRings } from '../src/city/kiosks'
import { unpackRing } from '../src/shared/format'
import type { CityFile, GroundFile, MountainFile, PropsFile, StreetsFile } from '../src/shared/format'
import { distance, inside, nearestOnSegment, signedArea } from '../src/shared/geometry'
import type { Pt } from '../src/shared/geometry'
import { toLonLat, toWorld } from '../src/shared/projection'
import { VIEWPOINTS } from '../src/viewpoints'
import { STREET_NAMES } from '../src/city/plates'
import points from './fixtures/map-points.json'

const read = <T,>(name: string): T => JSON.parse(readFileSync(`public/city/${name}.json`, 'utf8'))
const city = read<CityFile>('buildings'), streets = read<StreetsFile>('streets')
const near = city.near.map((b) => ({ ring: unpackRing(b.p), top: (b.g + b.h) / 10 }))
const route = unpackRing(streets.route)
const ground = createGround(read<GroundFile>('ground'))
const collider = createCollider(near)

describe('the city matches the map', () => {
  it('converts coordinates to metres and back', () => {
    const [lon, lat] = toLonLat(toWorld([18.4137, -33.9271]))
    expect(lon).toBeCloseTo(18.4137, 7)
    expect(lat).toBeCloseTo(-33.9271, 7)
    // 0.001 degrees of latitude is about 111 m here.
    expect(distance(toWorld([18.4187, -33.9228]), toWorld([18.4187, -33.9238]))).toBeCloseTo(110.9, 0)
  })

  it.each(Object.entries(points.buildings))('puts the corners of %s within 2 m', (_name, corners) => {
    for (const corner of corners) {
      const p = toWorld(corner)
      expect(Math.min(...near.flatMap((b) => b.ring.map((q) => distance(p, q))))).toBeLessThan(2)
    }
  })

  it('puts Long Street within 2 m, running uphill in one unbroken line', () => {
    for (const p of points.longStreet.map(toWorld)) {
      expect(Math.min(...route.slice(1).map((b, i) => distance(p, nearestOnSegment(p, route[i], b))))).toBeLessThan(2)
    }
    for (let i = 1; i < route.length; i++) expect(distance(route[i - 1], route[i])).toBeLessThan(120)
    expect(ground.heightAt(...route[route.length - 1])).toBeGreaterThan(ground.heightAt(...route[0]) + 10)
  })

  it('keeps the summits at their surveyed heights, in the right directions', () => {
    const { v } = read<MountainFile>('mountain')
    const top = (lonLat: number[], reach: number) => {
      const c = toWorld(lonLat)
      let best = 0
      for (let i = 0; i < v.length; i += 3) if (distance(c, [v[i], v[i + 2]]) < reach) best = Math.max(best, v[i + 1])
      return best
    }
    expect(Math.abs(top([18.3892, -33.9356], 150) - 669)).toBeLessThan(20)
    expect(Math.abs(top([18.4394, -33.9544], 150) - 1000)).toBeLessThan(25)
    expect(Math.abs(top([18.4256, -33.9669], 250) - 1086)).toBeLessThan(25)
  })

  it('winds every footprint the same way, so walls face outwards', () => {
    for (const b of near) expect(signedArea(b.ring)).toBeGreaterThan(0)
  })
})

describe('walking', () => {
  const box = createCollider([{ ring: [[0, 0], [10, 0], [10, 10], [0, 10]] as Pt[], top: 5 }])

  it('stops at a wall and slides along it', () => {
    const [x, z] = box.resolve(-0.1, 5, 0.4)
    expect(x).toBeCloseTo(-0.4, 1)
    expect(z).toBeCloseTo(5, 5)
  })
  it('leaves open ground alone', () => expect(box.resolve(-3, 5, 0.4)).toEqual([-3, 5]))
  it('knows when the camera is above a roof', () => {
    expect(box.solidAt(5, 3, 5)).toBe(true)
    expect(box.solidAt(5, 6, 5)).toBe(false)
  })
  it('lets the player walk the whole of Long Street', () => {
    for (let i = 1; i < route.length; i++)
      for (let t = 0; t < 1; t += 0.1) {
        const p: Pt = [route[i - 1][0] + (route[i][0] - route[i - 1][0]) * t, route[i - 1][1] + (route[i][1] - route[i - 1][1]) * t]
        expect(near.some((b) => inside(p, b.ring))).toBe(false)
      }
  })
  it('sends traffic up Long Street and down Loop Street', () => {
    const towardsMountain = (name: string) => streets.streets.filter((s) => s.n === name && s.k === 'road').map((s) => {
      const line = unpackRing(s.p)
      expect(s.oneway).toBe(1)
      return line[line.length - 1][1] - line[0][1]
    })
    for (const down of towardsMountain('Long Street')) expect(down).toBeGreaterThan(0)
    for (const down of towardsMountain('Loop Street')) expect(down).toBeLessThan(0)
  })

  it('has a name plate for every named road that meets Long Street', () => {
    const on = (p: Pt) => route.some((q) => distance(p, q) < 0.3)
    for (const s of streets.streets) if (s.n && s.k === 'road' && unpackRing(s.p).some(on)) expect(STREET_NAMES).toContain(s.n)
  })

  it.each(VIEWPOINTS.map((v) => [v.name, v] as const))('starts viewpoint "%s" in the open', (_n, v) => {
    const p = collider.resolve(...toWorld([v.lon, v.lat]), 0.4)
    expect(near.some((b) => inside(p, b.ring))).toBe(false)
    expect(streets.streets.some((s) => s.n === v.on)).toBe(true)
  })
})

it('keeps the map data small enough for prepaid bundles', () => {
  const bytes = readdirSync('public/city').reduce((sum, f) => sum + statSync(`public/city/${f}`).size, 0)
  expect(bytes).toBeLessThan(1.5 * 1024 * 1024)
})

describe('Adderley Street and St George’s Mall', () => {
  const props = read<PropsFile>('props')
  const mall = streets.streets.filter((s) => s.n === "Saint George's Mall" && s.k === 'foot').map((s) => unpackRing(s.p))
  const kiosks = kioskRings(props.kiosks)

  it('leaves a clear way to walk the whole Mall', () => {
    const solid = createCollider([...near, ...kiosks.map((ring) => ({ ring, top: 1e4 }))])
    for (const line of mall) for (let i = 1; i < line.length; i++) for (let t = 0; t < 1; t += 0.02) {
      const [a, b] = [line[i - 1], line[i]], len = distance(a, b), n: Pt = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len]
      // Somewhere across the paving there is room for two people side by side.
      const open = [-4.5, -3, -1.5, 0, 1.5, 3, 4.5].some((o) => [-0.7, 0, 0.7].every((w) => !solid.solidAt(a[0] + (b[0] - a[0]) * t + n[0] * (o + w), 0, a[1] + (b[1] - a[1]) * t + n[1] * (o + w))))
      expect(open).toBe(true)
    }
  })
  it('keeps kiosks, stalls and trees off the road', () => {
    const roads = streets.streets.filter((s) => s.k === 'road').map((s) => ({ half: s.w / 20, line: unpackRing(s.p) }))
    const off = (x: number, z: number, room: number) => roads.every(({ half, line }) => line.slice(1).every((b, i) => distance([x, z], nearestOnSegment([x, z], line[i], b)) > half + room))
    for (const ring of kiosks) for (const p of ring) expect(off(...p, 0)).toBe(true)
    for (const list of [props.flowers, props.lanterns, props.masts]) for (let i = 0; i < list.length; i += 3) expect(off(list[i] / 10, list[i + 1] / 10, 0.2)).toBe(true)
  })
  it('opens the flower sellers’ passage from Adderley Street', () => {
    const ring = unpackRing(props.flowerMarket), middle: Pt = [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length]
    expect(near.some((b) => inside(middle, b.ring))).toBe(false)
  })
})
