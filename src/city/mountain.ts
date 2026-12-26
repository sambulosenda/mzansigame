import { BufferAttribute, BufferGeometry, MeshStandardMaterial, Vector3 } from 'three'
import type { Texture } from 'three'
import type { MountainFile } from '../shared/format'
import { TERRAIN_BOX } from '../shared/terrain'
import { finish } from './finish'
import { LAYER } from './surfaces'
import type { Surfaces } from './surfaces'

/** Table Mountain, Devil's Peak, Lion's Head and Signal Hill, with the satellite picture laid over them. */
export function buildMountain({ v, f }: MountainFile) {
  const { x0, z0, x1, z1 } = TERRAIN_BOX
  const g = new BufferGeometry()
  const uv = new Float32Array((v.length / 3) * 2)
  for (let i = 0; i < v.length / 3; i++) uv.set([(v[i * 3] - x0) / (x1 - x0), 1 - (v[i * 3 + 2] - z0) / (z1 - z0)], i * 2)
  const index: number[] = []
  for (let i = 0; i < f.length; i += 3) {
    const [a, b, c] = [f[i] * 3, f[i + 1] * 3, f[i + 2] * 3]
    const up = (v[b + 2] - v[a + 2]) * (v[c] - v[a]) - (v[b] - v[a]) * (v[c + 2] - v[a + 2])
    index.push(f[i], up > 0 ? f[i + 1] : f[i + 2], up > 0 ? f[i + 2] : f[i + 1])
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3))
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** From the sea side the picture is seen from close by. Its pale suburbs become houses among trees, and the slopes turn from red to fynbos green. */
const SUBURBS = `
        float pale = smoothstep(0.2, 0.42, dot(land, vec3(0.33)));
        vec2 plot = vPlace.xz / 15.0 + noise(vPlace.xz * 0.02) * 2.0, lot = floor(plot);
        float pick = hash(lot);
        vec3 roofs = pick < 0.42 ? vec3(0.055, 0.085, 0.035) : pick < 0.62 ? vec3(0.3, 0.17, 0.11) : vec3(0.5, 0.48, 0.44) * (0.55 + pick * 0.5);
        roofs = mix(vec3(0.07, 0.1, 0.045), roofs, step(0.16, min(fract(plot.x), fract(plot.y))));
        land = mix(land * vec3(0.72, 0.92, 0.7), roofs, pale);`

/** From town the picture is smeared by the slope and too orange. The real slopes are grey-green fynbos with darker kloofs, tawny only where the ground is bare. */
const SLOPES = `
        float high = smoothstep(130.0, 210.0, vPlace.y), shine = dot(land, vec3(0.3, 0.6, 0.1));
        // Bushes and bare ground at two sizes, finer than the picture, running down the slope.
        vec2 fall = vec2(abs(up.x) > abs(up.z) ? vPlace.z : vPlace.x, vPlace.y);
        float scrub = layered(fall * vec2(0.05, 0.022)) * 0.6 + layered(vPlace.xz * 0.16) * 0.4;
        vec3 fynbos = mix(vec3(0.055, 0.072, 0.045), vec3(0.2, 0.185, 0.125), smoothstep(0.3, 0.72, scrub)) * (0.62 + 2.2 * shine);
        land = mix(land, mix(mix(vec3(shine), land, 0.6), fynbos, 0.8), high);`

/** Satellite colour from above; on cliffs, where a picture from space smears, scanned rock in level beds. */
export function mountainMaterial(aerial: Texture, surfaces: Surfaces, seaSide = false) {
  const material = new MeshStandardMaterial({ map: aerial, roughness: 0.95 })
  material.customProgramCacheKey = () => `mountain ${seaSide}`
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { surfaceColour: { value: surfaces.colour }, surfaceDetail: { value: surfaces.detail } })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlace, vUp;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvPlace = transformed; vUp = normal;')
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `
      precision highp sampler2DArray;
      uniform sampler2DArray surfaceColour, surfaceDetail;
      varying vec3 vPlace, vUp;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      float layered(vec2 p) { return noise(p) * 0.5 + noise(p * 2.1 + 7.0) * 0.3 + noise(p * 4.7 + 3.0) * 0.2; }
      void main() {`)
      .replace('#include <map_fragment>', `
        vec3 up = normalize(vUp);
        vec3 land = texture2D(map, vMapUv).rgb;
        land = pow(land, vec3(0.95)) * 1.15;
        ${seaSide ? SUBURBS : SLOPES}
        float flank = abs(up.x) > abs(up.z) ? vPlace.z : vPlace.x;
        vec2 face = vec2(flank, vPlace.y);
        float rough = layered(vPlace.xz * 0.011) - 0.5;
        float cliff = (1.0 - smoothstep(0.6, 0.86, up.y + rough * 0.22${seaSide ? '' : ' - 0.14 * smoothstep(380.0, 620.0, vPlace.y)'})) * smoothstep(140.0, 260.0, vPlace.y);
        vec3 scan = texture(surfaceColour, vec3(face / vec2(150.0, 90.0), ${LAYER.rock})).rgb * 2.0;
        // Sandstone lies in near-level beds, cut by steep gullies.
        float bed = layered(vec2(flank * 0.004, vPlace.y * 0.09)), gully = layered(vec2(flank * 0.035, vPlace.y * 0.006));
        vec3 stone = mix(vec3(0.1, 0.09, 0.08), vec3(0.25, 0.215, 0.175), smoothstep(0.25, 0.75, bed)) * mix(0.5, 1.15, smoothstep(0.25, 0.65, gully));
        stone *= mix(vec3(1.0), scan, 0.6);
        float bushes = layered(vPlace.xz * 0.06);
        land *= 0.7 + 0.6 * bushes;
        stone = mix(stone, vec3(0.1, 0.12, 0.055), smoothstep(0.55, 0.75, bushes) * smoothstep(0.35, 0.7, up.y) * 0.8);
        diffuseColor.rgb = mix(land, stone, cliff);`)
      .replace('#include <normal_fragment_maps>', `
        vec3 bump = vec3(layered(face * vec2(0.035, 0.006) + 11.0) - 0.5, (layered(vec2(flank * 0.004, vPlace.y * 0.09)) - 0.5) * 0.6, layered(vPlace.zy * vec2(0.035, 0.006) + 5.0) - 0.5);
        bump += (vec3(layered(vPlace.xz * 0.04), 0.5, layered(vPlace.zx * 0.04 + 9.0)) - 0.5) * 0.5 * (1.0 - cliff);
        normal = normalize(normal + (viewMatrix * vec4(bump * 1.5, 0.0)).xyz);`)
    if (!seaSide) finish.parts?.mountain(shader, LAYER.rock)
  }
  return material
}

/** Points along the front rim of the plateau, where the tablecloth cloud pours over. */
export function plateauRim({ v }: MountainFile) {
  const rim: Vector3[] = []
  for (let x = -2100; x <= 800; x += 90) {
    let best: Vector3 | null = null
    for (let i = 0; i < v.length; i += 3)
      if (Math.abs(v[i] - x) < 70 && v[i + 1] > 960 && v[i + 2] > 3000 && (!best || v[i + 2] < best.z)) best = new Vector3(v[i], v[i + 1], v[i + 2])
    if (best) rim.push(best)
  }
  return rim
}
