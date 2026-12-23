export type Pt = [number, number]
export type Ring = Pt[]

export function signedArea(r: Ring) {
  let a = 0
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]
  return a / 2
}

export function inside(p: Pt, r: Ring) {
  let hit = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j]
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit
  }
  return hit
}

/** Nearest point on segment ab to p. */
export function nearestOnSegment(p: Pt, a: Pt, b: Pt): Pt {
  const dx = b[0] - a[0], dz = b[1] - a[1]
  const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)))
  return [a[0] + dx * t, a[1] + dz * t]
}

export const distance = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Drops points that bend the outline by less than `tolerance` metres. */
export function simplify(ring: Ring, tolerance: number): Ring {
  const out = [...ring]
  for (let i = 0; out.length > 3 && i < out.length; ) {
    const prev = out[(i + out.length - 1) % out.length], next = out[(i + 1) % out.length]
    if (distance(out[i], nearestOnSegment(out[i], prev, next)) < tolerance) out.splice(i, 1)
    else i++
  }
  return out
}

/** Smallest rectangle around a ring: centre, unit long axis, half length, half width. */
export function orientedBox(ring: Ring) {
  let best = { area: Infinity, centre: [0, 0] as Pt, axis: [1, 0] as Pt, half: [0, 0] as Pt }
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length]
    const len = distance(a, b)
    if (len < 0.01) continue
    const ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity
    for (const [x, z] of ring) {
      const u = x * ux + z * uz, v = -x * uz + z * ux
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v)
    }
    const area = (u1 - u0) * (v1 - v0)
    if (area >= best.area) continue
    const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2
    const centre: Pt = [cu * ux - cv * uz, cu * uz + cv * ux]
    best = u1 - u0 >= v1 - v0
      ? { area, centre, axis: [ux, uz], half: [(u1 - u0) / 2, (v1 - v0) / 2] }
      : { area, centre, axis: [-uz, ux], half: [(v1 - v0) / 2, (u1 - u0) / 2] }
  }
  return best
}
