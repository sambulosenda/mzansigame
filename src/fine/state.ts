/** What the shaders of the high-quality look share. */
import { DataArrayTexture, DataTexture, Matrix4, Vector3, Vector4 } from 'three'
import type { Texture } from 'three'

export const blank = new DataTexture(new Uint8Array(4), 1, 1)
blank.needsUpdate = true
const blanks = new DataArrayTexture(new Uint8Array(4), 1, 1, 1)
blanks.needsUpdate = true

export const FINE = {
  /** Light arriving from all around at each point of a grid: evenly from every side, and how much more from one side. */
  bounceR: { value: blank as Texture }, bounceG: { value: blank as Texture }, bounceB: { value: blank as Texture },
  bounceAt: { value: new Matrix4() },
  /** 0 until the first light has been worked out. */
  bounceOn: { value: 0 },
  /** The picture before this one, for things on screen to show up in glass and wet tar. */
  before: { value: blank as Texture }, beforeDepth: { value: blank as Texture }, beforeView: { value: new Matrix4() },
  beforeOn: { value: 0 },
  /** The walls round the last picture taken for reflections: how far they are ahead, behind, left and right of it, and where it was taken. */
  boxSize: { value: new Vector4(60, 60, 9, 9) }, boxAt: { value: new Vector3() }, boxWay: { value: new Vector3(1, 0, 0) },
  /** Height of the bare ground, to know how far up a wall something is. */
  groundMap: { value: blank as Texture }, groundAt: { value: new Vector4(0, 0, 1, 1) },
  /** Pictures of the rooms behind windows, and 1 once they have arrived. */
  rooms: { value: blanks }, roomsOn: { value: 0 },
  /** 0 is dry, 1 is just after rain. */
  wet: { value: 0 },
}
