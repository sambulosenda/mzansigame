/** Furnished shops and rooms behind the windows. Each is one picture and how far away every dot in it is, made by `pipeline/rooms.py`. */
import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three'
import { FINE } from './state'

const ACROSS = 4, SHOPS = 12, HOMES = 4
/** Metres in front of the glass the pictures were taken from. */
const BACK = 5

/** `SIZE` is how many dots across each room is kept at `from`. */
export async function loadRooms(from = './fine', SIZE = 512) {
  const [near, far] = await Promise.all(['rooms', 'rooms-far'].map(async (name) => {
    const res = await fetch(`${from}/${name}.webp`)
    if (!res.ok) throw new Error(`Could not load ${name} (${res.status})`)
    const image = await createImageBitmap(await res.blob()), canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }), c = canvas.getContext('2d', { willReadFrequently: true })!
    // Canvas rows start at the top, texture rows at the bottom.
    c.setTransform(1, 0, 0, -1, 0, SIZE)
    const rooms = Array.from({ length: SHOPS + HOMES }, (_, k) => {
      c.drawImage(image, (k % ACROSS) * SIZE, Math.floor(k / ACROSS) * SIZE, SIZE, SIZE, 0, 0, SIZE, SIZE)
      return c.getImageData(0, 0, SIZE, SIZE).data
    })
    image.close()
    return rooms
  }))
  const layer = SIZE * SIZE * 4, data = new Uint8Array(layer * near.length)
  near.forEach((dots, k) => {
    data.set(dots, k * layer)
    for (let i = 0; i < layer; i += 4) data[k * layer + i + 3] = far[k][i]
  })
  const t = new DataArrayTexture(data, SIZE, SIZE, near.length)
  t.colorSpace = SRGBColorSpace
  t.minFilter = LinearMipmapLinearFilter
  t.magFilter = LinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  FINE.rooms.value = t
  FINE.roomsOn.value = 1
}

/** Follows a line of sight into the room until it passes behind something in the picture. */
export const roomsFor = ({ steps, closer, thrifty }: { /** Places looked at along the line, and how often the last stretch is halved. */ steps: number; closer: number; /** Whether rooms across the street get half of that. */ thrifty?: boolean }) => /* glsl */ `
  uniform sampler2DArray rooms; uniform float roomsOn;
  vec3 inside(vec2 uv, vec3 ray, bool shop) {
    vec2 cell = floor(uv), p = fract(uv), gx = dFdx(uv), gy = dFdy(uv);
    vec3 size = shop ? vec3(4.2, 3.9, 6.0) : vec3(3.2, 3.4, 4.5);
    float r = hash(cell + 3.7), r2 = hash(cell + 19.1), kind = shop ? floor(hash(cell * 1.3 + 41.0) * ${SHOPS}.0) : ${SHOPS}.0 + floor(hash(cell * 1.7 + 11.0) * ${HOMES}.0);
    vec3 c = vec3(0.0);
    bool cloth = false;
    if (!shop) {
      // Curtains and half-drawn blinds hang just inside the glass.
      float open = 0.1 + 0.26 * r, side = min(p.x, 1.0 - p.x);
      if (r2 < 0.55 && side < 0.3 + open * 0.4) {
        float fold = sin(side * 95.0 + sin(p.y * 5.0 + r * 9.0) * 0.9 + r * 20.0);
        c = mix(vec3(0.46, 0.42, 0.35), r < 0.3 ? vec3(0.3, 0.36, 0.38) : vec3(0.52, 0.49, 0.44), r2 * 1.8) * (0.62 + 0.3 * fold + 0.12 * fold * fold);
        cloth = true;
      } else if (r2 > 0.72 && p.y > 0.42 + r * 0.4) { float slat = fract(p.y * 34.0); c = vec3(0.52, 0.5, 0.45) * (0.55 + 0.4 * slat) * step(0.08, slat); cloth = true; }
      if (cloth) return c * 0.4 * mix(vec3(1.0), hash(cell + 7.7) > mix(0.92, 0.5, mains) ? vec3(1.5, 1.05, 0.62) : vec3(0.05), lamps);
    }
    if (r > 0.5) { p.x = 1.0 - p.x; ray.x = -ray.x; }
    vec3 d = ray / size;
    d.z = max(d.z, 0.02);
    float end = min(min(d.x > 0.0 ? (1.0 - p.x) / d.x : -p.x / min(d.x, -1e-4), d.y > 0.0 ? (1.0 - p.y) / d.y : -p.y / min(d.y, -1e-4)), 1.0 / d.z);
    float a = 0.0, b = end, deep = size.z / ${BACK}.0;
    vec3 at = vec3(0.0);
    #define SEEN(t) at = vec3(p, 0.0) + d * (t); at.xy = clamp(0.5 + (at.xy - 0.5) / (1.0 + at.z * deep), 0.002, 0.998)
    ${thrifty ? `int most = dot(vViewPosition, vViewPosition) > 700.0 ? ${steps >> 1} : ${steps};` : `const int most = ${steps};`}
    for (int i = 1; i <= most; i++) {
      float t = end * float(i) / float(most);
      SEEN(t);
      if (at.z > textureLod(rooms, vec3(at.xy, kind), 0.0).a + 0.012) { b = t; break; }
      a = t;
    }
    for (int i = 0; i < ${closer}; i++) {
      float t = (a + b) * 0.5;
      SEEN(t);
      if (at.z > textureLod(rooms, vec3(at.xy, kind), 0.0).a + 0.012) b = t; else a = t;
    }
    SEEN(b);
    float less = 1.0 / (1.0 + at.z * deep);
    c = textureGrad(rooms, vec3(at.xy, kind), gx * less, gy * less).rgb;
    // Lamps are brighter than a picture can hold.
    c *= 1.0 + 1.2 * smoothstep(0.9, 1.0, min(c.r, c.g));
    // Without power only daylight reaches in.
    if (shop) return c * mix(1.15, 1.2, lamps) * mix(mix(0.3, 0.03, lamps) * (1.0 - 0.6 * at.z), 1.0, mains);
    return c * mix(0.45 - 0.25 * at.z, hash(cell + 7.7) > mix(0.92, 0.5, mains) ? 0.95 : 0.015, lamps);
  }`
export const ROOMS = roomsFor({ steps: 12, closer: 5 })
