/** Street trees made from real models by `pipeline/trees.py`. Until they arrive, or if they don't, the plain ones in `src/city/props.ts` stand there. */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useState } from 'react'
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedMesh, Matrix4, MeshDepthMaterial, MeshStandardMaterial, Quaternion, RGBADepthPacking, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector3 } from 'three'
import type { Texture, WebGLProgramParametersWithUniforms } from 'three'
import type { City } from '../city/data'
import { SKY, WIND } from '../city/daylight'
import { buildFixtures } from '../city/props'
import type { Tree } from '../city/props'
import { tier } from '../pace'
import { player } from '../store'
import { plain } from './shaders'

/** Metres one step of a stored position stands for in a tree one metre high, as in the pipeline. */
const STEP = 1 / 20000
/** Metres within which a tree has all its twigs, beyond which it isn't drawn, and how far to walk before looking again. */
const CLOSE = 42, REACH = 380, AGAIN = 5
/** Each kind, how much taller or shorter it stands than the plain tree it replaces, and its share of the trees. */
const KINDS = [{ name: 'broad', size: 1, share: 0.45 }, { name: 'slim', size: 1.12, share: 0.3 }, { name: 'gnarled', size: 0.82, share: 0.25 }]
/** The models are darker than leaves in the Cape's sun, and the slim one leans to blue. */
const TINT: Record<string, Color> = { broad: new Color(0.78, 1.2, 0.5), slim: new Color(1.0, 1.15, 0.42), gnarled: new Color(0.6, 1.02, 0.75) }

/** Whether the finer trees are standing. */
export const GROWN = { here: false }

type File = { items: Record<string, { count: number; corners: number; from: number }>; data: string }
type Kit = { shapes: Map<string, BufferGeometry>; twigs: Texture; bark: Texture }
let kit: Promise<Kit> | null = null

async function load(): Promise<Kit> {
  const pictures = new TextureLoader()
  const [{ items, data: text }, twigs, bark] = await Promise.all([
    fetch('./fine/trees.json').then((res) => { if (!res.ok) throw new Error(`Could not load the trees (${res.status})`); return res.json() as Promise<File> }),
    pictures.loadAsync('./fine/trees.webp'), pictures.loadAsync('./fine/bark.webp'),
  ])
  const data = Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer
  for (const t of [twigs, bark]) { t.colorSpace = SRGBColorSpace; t.flipY = false; t.anisotropy = 4 }
  bark.wrapS = bark.wrapT = RepeatWrapping
  const shapes = new Map(Object.entries(items).map(([name, { count, corners, from }]) => {
    const g = new BufferGeometry(), at = new Int16Array(data, from, count * 3), position = new Float32Array(count * 3), facing = new Int8Array(data, from + Math.ceil((count * 10 + corners * 2) / 4) * 4, count * 4)
    const normal = new Float32Array(count * 3), leaf = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) { position[i * 3 + k] = at[i * 3 + k] * STEP; normal[i * 3 + k] = facing[i * 4 + k] / 127 }
      leaf[i] = facing[i * 4 + 3] / 127
    }
    g.setAttribute('position', new BufferAttribute(position, 3))
    g.setAttribute('normal', new BufferAttribute(normal, 3))
    g.setAttribute('uv', new BufferAttribute(new Uint16Array(data, from + count * 6, count * 2), 2, true))
    g.setAttribute('leaf', new BufferAttribute(leaf, 1))
    g.setIndex(new BufferAttribute(new Uint16Array(data, from + count * 10, corners), 1))
    return [name, g] as const
  }))
  return { shapes, twigs, bark }
}

/** Leaves sway, boughs hardly do and trunks stay put. `leaf` is 1 on wood, and how light the leaves are elsewhere. */
const sway = (shader: WebGLProgramParametersWithUniforms) => {
  Object.assign(shader.uniforms, { windTime: WIND.time, wind: WIND.strength })
  shader.vertexShader = 'attribute float leaf; varying float vLeaf; varying vec3 vWood, vGrain; uniform float windTime, wind;\n' + shader.vertexShader
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vLeaf = leaf; vec3 root = instanceMatrix[3].xyz; float tall = length(instanceMatrix[1].xyz);
      vWood = position * tall; vGrain = normal;`)
    .replace('#include <project_vertex>', `vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
      float loose = leaf > 0.995 ? 0.0 : 1.0, up = position.y * position.y;
      float slow = windTime * 1.7 + root.x * 0.31 + root.z * 0.23, fast = windTime * 5.7 + mvPosition.x * 2.3 + mvPosition.y * 1.9 + mvPosition.z * 1.7;
      float bend = wind * (0.3 + 0.16 * sin(slow)) * up + loose * (0.05 + 0.3 * wind) * 0.16 * sin(fast);
      mvPosition.xyz += vec3(0.69, -0.18 * wind, -0.724) * bend;
      vec4 swayed = mvPosition;
      mvPosition = modelViewMatrix * mvPosition;
      gl_Position = projectionMatrix * mvPosition;`)
}

function material({ twigs, bark }: Kit, tint: Color) {
  const m = new MeshStandardMaterial({ map: twigs, alphaTest: 0.4, alphaToCoverage: true, side: DoubleSide, roughness: 0.92, envMapIntensity: 0.35 })
  m.onBeforeCompile = (shader) => {
    plain(shader)
    // `plain` works out the spot from the bare shape. These trees are drawn many times over, so theirs comes from the swayed one.
    shader.vertexShader = shader.vertexShader.replace('vSpot = (modelMatrix * vec4(transformed, 1.0)).xyz;', 'vSpot = (modelMatrix * swayed).xyz;')
    sway(shader)
    Object.assign(shader.uniforms, { barkMap: { value: bark }, softLight: SKY.soft, tint: { value: tint } })
    shader.fragmentShader = 'varying float vLeaf; varying vec3 vWood, vGrain; uniform sampler2D barkMap; uniform float softLight; uniform vec3 tint;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        bool wood = vLeaf > 0.995;
        vec3 side = abs(vGrain);
        vec2 grain = (side.x > side.z ? vWood.zy : vWood.xy) * 0.9;
        vec3 rough_ = textureGrad(barkMap, grain, dFdx(vWood.xy) * 0.9, dFdy(vWood.xy) * 0.9).rgb;
        vec4 twig = texture2D(map, vMapUv);
        diffuseColor = wood ? vec4(rough_ * vec3(1.75, 1.8, 1.8), 1.0) : vec4(twig.rgb * tint * (vLeaf * 2.0) * clamp(dot(twig.rgb, vec3(0.3, 0.6, 0.1)) * 9.0, 0.35, 1.5), twig.a);`)
      // Both sides of a card share the crown's own rounded shading, and light glows through the leaves.
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); if (wood && !gl_FrontFacing) normal = -normal; vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nif (!wood) reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.13, 0.19, 0.03) * softLight;')
  }
  return m
}

function depth({ twigs }: Kit) {
  const m = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map: twigs, alphaTest: 0.4, side: DoubleSide })
  m.onBeforeCompile = (shader) => {
    sway(shader)
    shader.fragmentShader = 'varying float vLeaf;\n' + shader.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.a = vLeaf > 0.995 ? 1.0 : texture2D(map, vMapUv).a;')
  }
  return m
}

const kindOf = (t: Tree) => { let left = t.own; return KINDS.find((k) => (left -= k.share) < 0) ?? KINDS[0] }

export function Trees({ city }: { city: City }) {
  const [got, set] = useState<Kit | null>(null)
  useEffect(() => {
    let here = true
    ;(kit ??= load()).then((k) => here && set(k), () => { kit = null })
    return () => { here = false }
  }, [])
  const all = useMemo(() => {
    if (!got) return null
    const group = new Group(), trees = buildFixtures(city).flatMap((f) => f.trees), turn = new Quaternion(), up = new Vector3(0, 1, 0), shade = depth(got)
    const kinds = KINDS.flatMap((kind) => {
      const list = trees.filter((t) => kindOf(t) === kind).map((t) => {
        const high = t.high * kind.size, wide = high * (0.94 + ((t.own * 97) % 1) * 0.12)
        return { x: t.at[0], z: t.at[2], at: new Matrix4().compose(new Vector3(t.at[0], t.at[1] - 0.06, t.at[2]), turn.setFromAxisAngle(up, t.own * 971), new Vector3(wide, high, wide)) }
      })
      if (!list.length) return []
      const skin = material(got, TINT[kind.name])
      const lods = [0, 1].map((lod) => {
        const mesh = new InstancedMesh(got.shapes.get(`${kind.name}-${lod}`)!, skin, list.length)
        mesh.customDepthMaterial = shade
        mesh.castShadow = mesh.receiveShadow = true
        mesh.count = 0
        group.add(mesh)
        return mesh
      })
      return [{ list, lods }]
    })
    return { group, kinds, last: [Infinity, 0], level: 0 }
  }, [got, city])
  useEffect(() => {
    GROWN.here = !!all
    return () => { GROWN.here = false; all?.kinds.forEach(({ lods }) => { (lods[0].material as MeshStandardMaterial).dispose(); lods.forEach((m) => m.dispose()) }) }
  }, [all])
  useFrame(({ gl }) => {
    if (!all || (all.level === tier.level && Math.hypot(player.x - all.last[0], player.z - all.last[1]) < AGAIN)) return
    all.last = [player.x, player.z]; all.level = tier.level
    const close = tier.level > 1 ? CLOSE : CLOSE / 2
    for (const { list, lods } of all.kinds) {
      const n = [0, 0]
      for (const t of list) { const d = Math.hypot(t.x - player.x, t.z - player.z); if (d < REACH) { const k = d < close ? 0 : 1; lods[k].setMatrixAt(n[k]++, t.at) } }
      lods.forEach((mesh, k) => { mesh.count = n[k]; mesh.visible = n[k] > 0; mesh.instanceMatrix.needsUpdate = true; if (n[k]) mesh.computeBoundingSphere() })
    }
    gl.shadowMap.needsUpdate = true
  }, -0.6)
  return all && <primitive object={all.group} />
}
