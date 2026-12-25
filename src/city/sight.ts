/** Which moving things are worth drawing: only what the camera can see, or whose shadow might fall where it can. */
import { Vector3 } from 'three'
import type { Camera, InstancedMesh } from 'three'

/** Metres beside and behind the picture that still count, for shadows and long vehicles. */
const SPARE = 12
/** Metres from the camera within which things that move throw a real shadow. src/fine/Suns.tsx covers no more than this. */
export const SHADED = 50

const gaze = new Vector3()
/** Works out once a picture what the camera takes in. Gives back a test for a place on the ground. */
export function sight(camera: Camera) {
  camera.getWorldDirection(gaze)
  const flat = Math.hypot(gaze.x, gaze.z), { elements: e } = camera.projectionMatrix, { x: cx, z: cz } = camera.position
  // Looking steeply down or up, everything round about can be in the picture.
  if (flat < 0.5) return () => true
  const gx = gaze.x / flat, gz = gaze.z / flat
  // Half the width of the picture a metre away, wider when the camera tilts, and with room for a picture that is moved aside for a panel.
  const wide = (1 + Math.abs(e[8])) / e[0] / flat
  return (x: number, z: number) => {
    const dx = x - cx, dz = z - cz, ahead = dx * gx + dz * gz
    return ahead > -SPARE && Math.abs(dx * gz - dz * gx) < Math.max(0, ahead) * wide + SPARE
  }
}

/** What src/fine/Suns.tsx draws a shadow from, when that is less than what is drawn: a lighter shape, or only the first few copies. */
export type Shading = { shape?: InstancedMesh['geometry']; most?: number }
export const shading = new WeakMap<InstancedMesh, Shading>()
