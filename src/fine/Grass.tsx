/** Blades of grass on the lawns round the player. Further out the lawn's own picture is enough. */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { BufferAttribute, BufferGeometry, DoubleSide, InstancedBufferAttribute, InstancedMesh, MeshStandardMaterial } from 'three'
import { seeded } from '../city/buildings'
import { WIND } from '../city/daylight'
import { LAYER } from '../city/surfaces'
import { player } from '../store'
import { lawnsOf } from './lawns'
import type { Tuft } from './lawns'
import { plain } from './shaders'
import { tier } from '../pace'
import type { Tones } from './voxels'

/** Metres grass is grown out to, tufts on each square metre, and metres walked before it is laid out again. */
const REACH = 15, THICK = 30, WALKED = 2
const MOST = Math.ceil(Math.PI * (REACH + 1.5) ** 2 * THICK)

/** Seven blades leaning every way, a hand's width across. */
function tuft() {
  const r = seeded(5, 3), pos: number[] = [], idx: number[] = []
  for (let k = 0; k < 7; k++) {
    const a = r() * 6.28, out = Math.sqrt(r()) * 0.11, x = Math.cos(a) * out, z = Math.sin(a) * out, turn = r() * 6.28, high = 0.05 + r() * 0.06, lean = 0.012 + r() * 0.03, wide = 0.005 + r() * 0.003
    const [c, s] = [Math.cos(turn), Math.sin(turn)], at = pos.length / 3
    for (const [side, up, bend] of [[-1, 0, 0], [1, 0, 0], [-0.8, 0.55, 0.35], [0.8, 0.55, 0.35], [0, 1, 1]]) pos.push(x + c * side * wide - s * lean * bend, up * high, z + s * side * wide + c * lean * bend)
    idx.push(at, at + 1, at + 2, at + 2, at + 1, at + 3, at + 2, at + 3, at + 4)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  // Lit like the ground it grows from, so it doesn't sparkle.
  g.setAttribute('normal', new BufferAttribute(new Float32Array(pos.map((_, i) => (i % 3 === 1 ? 1 : 0))), 3))
  g.setIndex(idx)
  return g
}

function blades() {
  const material = new MeshStandardMaterial({ roughness: 0.75, side: DoubleSide }), eye = { value: [0, 0] }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { eye, time: WIND.time, wind: WIND.strength })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec2 eye; uniform float time, wind; varying float vUpBlade;')
      .replace('#include <begin_vertex>', `vec3 transformed = position;
        vec2 root = instanceMatrix[3].xz;
        vUpBlade = clamp(position.y / 0.08, 0.0, 1.0);
        // Shorter towards the edge of the patch, so nobody sees where it ends.
        transformed *= 1.0 - smoothstep(${(REACH * 0.55).toFixed(1)}, ${REACH.toFixed(1)}, distance(root, eye));
        float gust = sin(time * 2.1 + root.x * 0.7 + root.y * 0.4) + 0.5 * sin(time * 5.3 + root.x * 2.3);
        transformed.x += gust * (0.25 + wind) * 0.012 * vUpBlade * vUpBlade;`)
    plain(shader)
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying float vUpBlade;\nvoid main() {')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.5, 1.35, vUpBlade);')
      // Both sides of a blade are lit from above.
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;')
  }
  return { material, eye }
}

export function Grass({ ground, tones }: { ground: BufferGeometry[]; tones: Tones }) {
  const kit = useMemo(() => {
    const { material, eye } = blades(), mesh = new InstancedMesh(tuft(), material, MOST)
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.count = 0
    mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(MOST * 3), 3)
    return { mesh, eye, lawns: lawnsOf(ground, LAYER.grass, tones(LAYER.grass), THICK) }
  }, [ground, tones])
  const last = useRef<[number, number]>([Infinity, 0])
  useEffect(() => () => { kit.mesh.geometry.dispose(); (kit.mesh.material as MeshStandardMaterial).dispose(); kit.mesh.dispose() }, [kit])
  useFrame(() => {
    const { mesh, eye, lawns } = kit
    eye.value[0] = player.x; eye.value[1] = player.z
    mesh.visible = tier.level > 1 && mesh.count > 0
    if (Math.hypot(player.x - last.current[0], player.z - last.current[1]) < WALKED) return
    last.current = [player.x, player.z]
    const place = mesh.instanceMatrix.array as Float32Array, colour = mesh.instanceColor!.array as Float32Array
    let n = 0
    for (let cz = Math.floor(player.z - REACH); cz <= player.z + REACH; cz++) for (let cx = Math.floor(player.x - REACH); cx <= player.x + REACH; cx++) {
      if (Math.hypot(cx + 0.5 - player.x, cz + 0.5 - player.z) > REACH + 0.7) continue
      for (const t of lawns(cx, cz)) {
        if (n >= MOST) break
        write(t, place, n * 16)
        colour.set(t.colour, n++ * 3)
      }
    }
    mesh.count = n
    mesh.visible = tier.level > 1 && n > 0
    mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true
  })
  return <primitive object={kit.mesh} />
}

/** A tuft's place, turn and size as a matrix. */
function write({ x, y, z, turn, size }: Tuft, to: Float32Array, o: number) {
  const c = Math.cos(turn) * size, s = Math.sin(turn) * size
  to[o] = c; to[o + 1] = 0; to[o + 2] = -s; to[o + 3] = 0
  to[o + 4] = 0; to[o + 5] = size; to[o + 6] = 0; to[o + 7] = 0
  to[o + 8] = s; to[o + 9] = 0; to[o + 10] = c; to[o + 11] = 0
  to[o + 12] = x; to[o + 13] = y; to[o + 14] = z; to[o + 15] = 1
}
