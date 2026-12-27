/** What sliding tyres and scraping metal leave behind: smoke, black marks on the tar, and sparks. */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, ShaderMaterial } from 'three'
import { SKY } from '../city/daylight'
import type { Unit } from '../city/vehicles'
import { NOISE } from '../mountain/stone'
import type { Drive } from './steering'
import type { Road } from './road'

/** Pieces of tyre mark kept for each wheel, and metres between them. */
const MARKS = 260, APART = 0.35
/** Metres from the middle of the car to its wheels, and half the width of a tyre. */
const OUT = 0.66, TYRE = 0.085
const puffs = (n: number) => {
  const g = new InstancedBufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3])
  // Where it is, and how old: 0 is new and 1 is gone. Then its size, whether it is a spark, and a number of its own.
  g.setAttribute('at', new InstancedBufferAttribute(new Float32Array(n * 4).fill(1), 4).setUsage(DynamicDrawUsage)); g.setAttribute('kind', new InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(DynamicDrawUsage))
  return g
}

export function Skids({ car, unit, road, phone, scraping }: { car: Drive; unit: Unit; road: Road; phone: boolean; scraping: () => number }) {
  const many = phone ? 36 : 80
  const kit = useMemo(() => {
    const marks = new BufferGeometry(), index: number[] = []
    marks.setAttribute('position', new BufferAttribute(new Float32Array(4 * MARKS * 4 * 3), 3).setUsage(DynamicDrawUsage)); marks.setAttribute('dark', new BufferAttribute(new Float32Array(4 * MARKS * 4), 1).setUsage(DynamicDrawUsage))
    for (let i = 0; i < 4 * MARKS; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3)
    marks.setIndex(index)
    return {
      marks, puffs: puffs(many), life: Array.from({ length: many }, () => ({ age: 9, last: 1, vx: 0, vy: 0, vz: 0, spark: false })), next: 0, due: 0,
      wheels: [0, 1, 2, 3].map(() => ({ slot: 0, x: NaN, z: 0, y: 0, dark: 0, lx: 0, lz: 0, rx: 0, rz: 0 })),
      ink: new ShaderMaterial({
        transparent: true, depthWrite: false, side: 2, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
        vertexShader: 'attribute float dark; varying float vDark; void main() { vDark = dark; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying float vDark; void main() { gl_FragColor = vec4(vec3(0.012), vDark * 0.62); }',
      }),
      smoke: new ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { tint: SKY.tint },
        vertexShader: `attribute vec4 at; attribute vec3 kind; varying vec2 vAt; varying float vAge; varying vec2 vKind;
          void main() { vAt = position.xy; vAge = at.w; vKind = kind.yz; vec4 c = modelViewMatrix * vec4(at.xyz + vec3(0.0, kind.x * 0.5 * (1.0 - kind.y), 0.0), 1.0); c.xy += position.xy * kind.x * step(at.w, 0.999); gl_Position = projectionMatrix * c; }`,
        fragmentShader: `uniform vec3 tint; varying vec2 vAt, vKind; varying float vAge; ${NOISE}
          void main() {
            float r = length(vAt);
            if (vKind.x > 0.5) { gl_FragColor = vec4(mix(vec3(1.0, 0.86, 0.5), vec3(1.0, 0.35, 0.06), vAge), (1.0 - smoothstep(0.2, 1.0, r)) * (1.0 - vAge)); return; }
            float n = layered(vAt * 1.6 + vKind.y * 40.0 + vAge * 0.8), a = (1.0 - smoothstep(0.25, 1.0, r + (n - 0.5) * 0.7)) * smoothstep(-0.55, 0.15, vAt.y) * smoothstep(0.0, 0.08, vAge) * (1.0 - vAge) * (1.0 - vAge);
            gl_FragColor = vec4(vec3(0.82) * max(tint, vec3(0.12)), a * 0.34);
          }`,
      }),
    }
  }, [many])
  useEffect(() => () => { kit.marks.dispose(); kit.puffs.dispose(); kit.ink.dispose(); kit.smoke.dispose() }, [kit])
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05), { front: f, back: b } = unit, long = Math.hypot(f.x - b.x, f.z - b.z) || 1, dx = (f.x - b.x) / long, dz = (f.z - b.z) / long, pos = kit.marks.attributes.position, dark = kit.marks.attributes.dark
    let drawn = false
    const puff = (x: number, y: number, z: number, spark: boolean) => {
      const i = kit.next, l = kit.life[i]; kit.next = (i + 1) % many
      const back = spark ? 0.5 : 0.22
      Object.assign(l, { age: 0, last: spark ? 0.25 + Math.random() * 0.25 : 0.9 + Math.random() * 0.8, vx: dx * car.v * back + (Math.random() - 0.5) * (spark ? 3 : 0.8), vz: dz * car.v * back + (Math.random() - 0.5) * (spark ? 3 : 0.8), vy: spark ? 1 + Math.random() * 2.4 : 0.5 + Math.random() * 0.5, spark })
      kit.puffs.attributes.at.setXYZW(i, x, y, z, 0); kit.puffs.attributes.kind.setXYZ(i, spark ? 0.025 : 0.25, spark ? 1 : 0, Math.random())
    }
    kit.due += dt
    const puffing = kit.due > (phone ? 0.07 : 0.035)
    if (puffing) kit.due = 0
    kit.wheels.forEach((w, k) => {
      const p = k < 2 ? f : b, side = k % 2 ? 1 : -1, x = p.x - dz * OUT * side, z = p.z + dx * OUT * side, much = k < 2 ? car.front : car.back
      if (puffing && much > 0.25 && Math.random() < much) puff(x, p.y + 0.12, z, false)
      const gone = Number.isNaN(w.x) ? Infinity : Math.hypot(x - w.x, z - w.z)
      if (gone < APART) return
      // Sideways on a hill, one wheel stands higher than the other: each mark lies on the tar under its own wheel.
      const by = k < 2 ? 1.25 : -1.25, o = car.o + by * Math.sin(car.a) + OUT * side * Math.cos(car.a), bed = road.at(car.d + by * Math.cos(car.a) - OUT * side * Math.sin(car.a))
      const ink = o > -bed.l && o < bed.r ? much : 0, y = bed.y + 0.05 * (1 - Math.min(1, Math.abs(o) / (o < 0 ? bed.l : bed.r))) + 0.016
      // Across the way it is going, not the way it points.
      const ux = gone < 3 ? (x - w.x) / gone : dx, uz = gone < 3 ? (z - w.z) / gone : dz, lx = x + uz * TYRE, lz = z - ux * TYRE, rx = x - uz * TYRE, rz = z + ux * TYRE
      if (gone < 3 && (ink > 0.05 || w.dark > 0.05)) {
        const at = (k * MARKS + w.slot) * 4
        w.slot = (w.slot + 1) % MARKS
        pos.setXYZ(at, w.lx, w.y, w.lz); pos.setXYZ(at + 1, w.rx, w.y, w.rz); pos.setXYZ(at + 2, lx, y, lz); pos.setXYZ(at + 3, rx, y, rz)
        dark.setX(at, w.dark); dark.setX(at + 1, w.dark); dark.setX(at + 2, ink); dark.setX(at + 3, ink)
        drawn = true
      }
      Object.assign(w, { x, z, y, dark: ink, lx, lz, rx, rz })
    })
    if (drawn) pos.needsUpdate = dark.needsUpdate = true
    // Sparks where metal runs along stone, on whichever side that is.
    if (scraping() > 0 && Math.abs(car.v) > 5 && Math.random() < dt * 60) { const side = (car.o > 0 ? 1 : -1) * Math.sign(Math.cos(car.a)), on = Math.random() * 3 - 1; puff(b.x + dx * (1.2 + on) - dz * 0.84 * side, b.y + 0.4 + Math.random() * 0.25, b.z + dz * (1.2 + on) + dx * 0.84 * side, true) }
    const { at, kind } = kit.puffs.attributes
    kit.life.forEach((l, i) => {
      if (l.age > l.last) { if (at.getW(i) < 1) at.setW(i, 1); return }
      l.age += dt
      const slow = Math.exp(-dt * (l.spark ? 0.6 : 2))
      l.vx *= slow; l.vz *= slow; if (l.spark) l.vy -= 9.8 * dt
      at.setXYZW(i, at.getX(i) + l.vx * dt, at.getY(i) + l.vy * dt, at.getZ(i) + l.vz * dt, Math.min(1, l.age / l.last))
      if (!l.spark) kind.setX(i, 0.25 + (l.age / l.last) * 1.1)
    })
    at.needsUpdate = kind.needsUpdate = true
  }, -1.3)
  return <><mesh geometry={kit.marks} material={kit.ink} frustumCulled={false} renderOrder={1} /><mesh geometry={kit.puffs} material={kit.smoke} frustumCulled={false} renderOrder={5} /></>
}
