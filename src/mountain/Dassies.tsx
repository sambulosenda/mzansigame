/** Dassies: brown, round and without a tail. They lie on warm rocks, run from anyone in a hurry, and let slow walkers come close. */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three'
import type { InstancedMesh } from 'three'
import type { City } from '../city/data'
import { seeded } from '../city/buildings'
import { loft } from '../city/loft'
import { Mesher, hex, shade } from '../city/mesher'
import type { Rgb, V3 } from '../city/mesher'
import { PAVEMENT } from '../city/streets'
import { did, say, useLife } from '../life/store'
import { boundsOf } from '../player/bounds'
import { distance } from '../shared/geometry'
import type { Pt } from '../shared/geometry'
import { STRIDE, daytime, player } from '../store'
import type { Way } from './load'
import { NOISE } from './stone'
import { gapTo } from './top'

/** Nose along +x, standing on nought. About half a metre long. */
function dassie() {
  const SIDES = 16, m = new Mesher(), FUR = hex(0x6b533c), BLACK = hex(0x120e0b)
  const ring = (x: number, y: number, w: number, h: number): V3[] => Array.from({ length: SIDES }, (_, i) => { const a = (-i / SIDES) * Math.PI * 2; return [x, y + Math.sin(a) * h, Math.cos(a) * w] })
  const body = [ring(-0.27, 0.13, 0.01, 0.01), ring(-0.26, 0.135, 0.07, 0.075), ring(-0.2, 0.145, 0.115, 0.118), ring(-0.09, 0.155, 0.13, 0.132), ring(0.03, 0.152, 0.117, 0.118), ring(0.11, 0.17, 0.092, 0.1), ring(0.155, 0.198, 0.078, 0.08), ring(0.2, 0.216, 0.077, 0.071), ring(0.24, 0.212, 0.069, 0.062), ring(0.275, 0.199, 0.049, 0.047), ring(0.308, 0.189, 0.036, 0.036), ring(0.326, 0.187, 0.026, 0.026), ring(0.335, 0.186, 0.004, 0.006)]
  loft(m, body, () => ({ colour: FUR }))
  const lump = (c: V3, s: V3, colour: Rgb) => loft(m, [-1, -0.6, 0, 0.6, 1].map((t) => { const k = Math.sqrt(Math.max(0.0004, 1 - t * t)); return Array.from({ length: 8 }, (_, i): V3 => { const a = (-i / 8) * Math.PI * 2; return [c[0] + t * s[0], c[1] + Math.sin(a) * k * s[1], c[2] + Math.cos(a) * k * s[2]] }) }), () => ({ colour }))
  for (const s of [-1, 1]) {
    lump([0.178, 0.279, 0.053 * s], [0.011, 0.024, 0.024], shade(FUR, 0.62)); lump([0.25, 0.224, 0.0565 * s], [0.0125, 0.0125, 0.009], BLACK)
    lump([0.1, 0.055, 0.066 * s], [0.036, 0.062, 0.032], shade(FUR, 0.85)); lump([0.115, 0.01, 0.068 * s], [0.036, 0.012, 0.022], BLACK)
    lump([-0.15, 0.06, 0.095 * s], [0.07, 0.065, 0.035], shade(FUR, 0.88)); lump([-0.12, 0.01, 0.1 * s], [0.05, 0.012, 0.023], BLACK)
  }
  lump([0.333, 0.192, 0], [0.01, 0.012, 0.016], BLACK)
  return m.build()
}

/**
 * Short coarse fur: flecked dark and sandy along the back, paler underneath, round the mouth and over the eyes, with the dark patch on the back that dassies have.
 * It is drawn as skins one over the other. `out` is how far out this one is, from nought to one: only the longest hairs reach the last.
 */
function furMaterial(out: number) {
  const m = new MeshStandardMaterial({ roughness: 0.96, vertexColors: true })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.furOut = { value: out }
    // Hair lies back and down.
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float furOut; varying vec3 vFur, vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFur = position; vUp = normal; transformed += (normal * 0.011 + vec3(-0.012, -0.004, 0.0) * furOut) * furOut * smoothstep(0.34, 0.24, position.x) * smoothstep(0.0, 0.11, position.y);')
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `uniform float furOut; varying vec3 vFur, vUp;\n${NOISE}\nvoid main() {`)
      .replace('#include <color_fragment>', `
        float bare = step(vColor.g, 0.012), away = 1.0 - smoothstep(2.0, 12.0, length(vViewPosition)), round_ = atan(vFur.y - 0.14, vFur.z);
        if (furOut > 0.0) { vec2 cell = vFur.y < 0.08 ? vec2(vFur.x, vFur.y + vFur.z) * 200.0 : vec2(vFur.x * 210.0, round_ * 30.0); if (bare > 0.5 || hash(floor(cell)) < furOut * 0.94 || length(fract(cell) - 0.5) > 0.62 - 0.3 * furOut) discard; }
        // Strands lie from the nose to the tail.
        float leg = smoothstep(0.1, 0.07, vFur.y), strand = mix(noise(vec2(vFur.x * 46.0, round_ * 34.0)), noise(vec2(vFur.y * 60.0, vFur.x * 110.0)), leg), patchy = noise(vFur.xz * 24.0 + vFur.y * 9.0);
        vec3 fur = vColor.rgb * mix(1.0, 0.55 + 0.95 * strand, 0.8 * away) * (0.82 + 0.36 * patchy) * (0.58 + 0.42 * furOut);
        fur = mix(fur, fur * vec3(1.55, 1.5, 1.42), smoothstep(0.1, -0.75, vUp.y));
        float brow = smoothstep(0.022, 0.008, distance(vFur, vec3(0.243, 0.247, 0.05 * sign(vFur.z)))), mouth = smoothstep(0.285, 0.315, vFur.x) * smoothstep(0.205, 0.185, vFur.y);
        fur = mix(fur, vec3(0.42, 0.35, 0.26) * (0.7 + 0.5 * strand), max(brow, mouth) * 0.75);
        fur *= 1.0 - 0.72 * smoothstep(0.05, 0.02, length(vec2((vFur.x + 0.05) * 0.7, vFur.z))) * step(0.2, vFur.y);
        diffuseColor.rgb = mix(fur, vColor.rgb, bare);`)
  }
  return m
}

type One = { at: Pt; to: Pt; home: Pt; way: number; size: number; mood: 'rest' | 'walk' | 'flee'; wait: number; step: number; up: number }
/** Metres: how near someone in a hurry gets, someone strolling, and what counts as meeting one. */
const SCARED = 7.5, SHY = 1.15, MET = 2.6
const FACTS = ['A dassie! Its closest relatives are the elephant and the dugong.', 'A dassie! Look, but don’t feed them. Our food makes them ill.']

export function Dassies({ city, ways, rocks, count, fluff }: { /** Skins of fur over the first. */ fluff: number;  city: City; ways: Way[]; rocks: { at: Pt; size: number; high: number }[]; count: number }) {
  const ref = useRef<InstancedMesh>(null), coat = useRef<(InstancedMesh | null)[]>([]), kit = useMemo(() => ({ geometry: dassie(), skins: Array.from({ length: fluff + 1 }, (_, i) => furMaterial(i / fluff)), m: new Matrix4(), q: new Quaternion(), up: new Vector3(0, 1, 0), v: new Vector3(), s: new Vector3() }), [fluff]), met = useRef(-1)
  useEffect(() => () => { kit.geometry.dispose(); kit.skins.forEach((k) => k.dispose()) }, [kit])
  const herd = useMemo(() => {
    const r = seeded(9, 41), paths = ways.filter((w) => w.up && w.kind !== 'wild'), good = rocks.filter((k) => k.size > 0.7 && k.high < 0.95).map((k) => ({ ...k, gap: Math.min(...paths.map((w) => gapTo(k.at, w.line))) })).filter((k) => k.gap > 1.6 && k.gap < 8)
    // In small families, spread along the paths.
    const homes: Pt[] = []
    for (let i = 0; homes.length < Math.ceil(count / 3) && i < 400; i++) { const k = good[Math.floor(r() * good.length)]; if (k && homes.every((h) => distance(h, k.at) > 22)) homes.push(k.at) }
    return Array.from({ length: homes.length * 3 }, (_, i): One => { const h = homes[Math.floor(i / 3)], a = r() * 6.28, d = 0.7 + (i % 3) * 0.9, at: Pt = [h[0] + Math.cos(a) * d, h[1] + Math.sin(a) * d]; return { at, to: at, home: h, way: r() * 6.28, size: i % 3 === 2 ? 0.72 : 0.95 + r() * 0.2, mood: 'rest', wait: 2 + r() * 14, step: 0, up: 0 } })
  }, [ways, rocks, count])
  /** Onto the top of whatever stone is there. */
  const height = (p: Pt) => { let y = city.ground.heightAt(...p) + PAVEMENT; for (const k of rocks) { const d = distance(p, k.at) / (k.size * 0.86); if (d < 1) y = Math.max(y, city.ground.heightAt(...k.at) + PAVEMENT + k.high * (0.94 * Math.sqrt(1 - d * d * 0.62) - 0.15)) } return y }
  useFrame((_, raw) => {
    const mesh = ref.current, dt = Math.min(raw, 0.05), here: Pt = [player.x, player.z], { life, car } = useLife.getState(), fast = STRIDE.speed.value > 2.6
    if (!mesh) return
    // They go to bed when it gets dark.
    const day = daytime.minutes > 6 * 60 && daytime.minutes < 20.4 * 60
    mesh.visible = day && player.z > 3500
    for (const skin of coat.current) if (skin) { skin.visible = mesh.visible; skin.instanceMatrix = mesh.instanceMatrix }
    if (!mesh.visible) return
    herd.forEach((d, i) => {
      const gap = distance(d.at, here)
      if (!car && d.mood !== 'flee' && gap < (fast ? SCARED : SHY)) {
        const a = Math.atan2(d.at[1] - here[1], d.at[0] - here[0]) + Math.sin(i * 7) * 0.5
        d.mood = 'flee'
        d.to = [d.at[0] + Math.cos(a) * 7, d.at[1] + Math.sin(a) * 7]
        if (!boundsOf(city).clear(...d.to)) d.to = [d.at[0] + Math.cos(a) * 2.5, d.at[1] + Math.sin(a) * 2.5]
      } else if (!car && life && gap < MET && !fast && !life.did.includes('live:dassie') && met.current !== life.day) {
        met.current = life.day
        did('live:dassie')
        say(FACTS[life.day % FACTS.length])
      }
      if (d.mood === 'rest') {
        // It turns its head, or the rest of it, to see who is there.
        if (gap < 6) { const want = Math.atan2(here[1] - d.at[1], here[0] - d.at[0]); d.way += Math.atan2(Math.sin(want - d.way), Math.cos(want - d.way)) * Math.min(1, dt * 1.4) }
        if ((d.wait -= dt) < 0) { const a = (d.wait * 999 + i * 2.4) % 6.28; d.mood = 'walk'; d.to = [d.home[0] + Math.cos(a) * 1.9, d.home[1] + Math.sin(a) * 1.9] }
      } else {
        const left = distance(d.at, d.to), pace = d.mood === 'flee' ? 3.4 : 0.55, go = Math.min(left, pace * dt)
        if (left < 0.06) { d.wait = d.mood === 'flee' ? 9 : 6 + ((i * 13) % 17); d.mood = 'rest' }
        else { d.at = [d.at[0] + ((d.to[0] - d.at[0]) / left) * go, d.at[1] + ((d.to[1] - d.at[1]) / left) * go]; const want = Math.atan2(d.to[1] - d.at[1], d.to[0] - d.at[0]); d.way += Math.atan2(Math.sin(want - d.way), Math.cos(want - d.way)) * Math.min(1, dt * 9); d.step += pace * dt * 9 }
      }
      const y = height(d.at)
      d.up = d.up ? d.up + (y - d.up) * Math.min(1, dt * 14) : y
      const hop = d.mood === 'rest' ? 0 : Math.abs(Math.sin(d.step)) * (d.mood === 'flee' ? 0.07 : 0.018), low = d.mood === 'rest' ? 0.86 : 1
      mesh.setMatrixAt(i, kit.m.compose(kit.v.set(d.at[0], d.up + hop, d.at[1]), kit.q.setFromAxisAngle(kit.up, -d.way), kit.s.set(d.size, d.size * low, d.size)))
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <instancedMesh ref={ref} args={[kit.geometry, kit.skins[0], herd.length]} castShadow receiveShadow frustumCulled={false} />
      {kit.skins.slice(1).map((skin, i) => <instancedMesh key={i} ref={(r) => { coat.current[i] = r }} args={[kit.geometry, skin, herd.length]} receiveShadow frustumCulled={false} />)}
    </>
  )
}
