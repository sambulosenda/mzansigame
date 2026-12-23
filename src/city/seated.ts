/** People sitting down: the walking body, folded once into a chair with the forearms on the table. */
import { personGeometry } from './loft'
import type { PersonKind } from './loft'
import { PART } from './gait'
import type { Dressed } from '../life/things'

/** Metres the hips drop from standing to sitting. */
export const DROP = 0.4
const HIP = 0.92 - DROP, THIGH = 0.43, KNEE = 0.49, SHOULDER = 1.42, ELBOW = 1.11
const turn = (x: number, y: number, a: number): [number, number] => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]
const ease = (v: number) => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k) }

export function seatedGeometry(kind: PersonKind, wear?: Dressed) {
  // A skirt can't fold into a chair, so it sits as if tucked round each leg.
  const sat = wear?.legs.style === 'skirt' ? { ...wear, legs: { ...wear.legs, style: 'shorts' as const } } : wear
  const g = personGeometry(kind, false, sat), p = g.attributes.position, n = g.attributes.normal, limb = g.attributes.limb
  const LEG = 1.48, LIFT = 0.62, BEND = 0.98
  for (let i = 0; i < p.count; i++) {
    const part = Math.abs(limb.getX(i)), firm = part === PART.body ? 0 : limb.getY(i)
    const x0 = p.getX(i), y0 = p.getY(i), nx0 = n.getX(i), ny0 = n.getY(i)
    let x = x0, y = y0 - DROP, nx = nx0, ny = ny0
    if (part === PART.leg) {
      const [ux, uy] = turn(x0, y0 - 0.92, LEG), [kx, ky] = turn(0, -THIGH, LEG), below = ease((KNEE + 0.07 - y0) / 0.14)
      ;[nx, ny] = turn(nx0, ny0, LEG * (1 - below))
      x = ux * (1 - below) + (kx + x0) * below
      y = (HIP + uy) * (1 - below) + (HIP + ky + y0 - KNEE) * below
    } else if (part === PART.arm) {
      const [ux, uy] = turn(x0, y0 - SHOULDER, LIFT), [ex, ey] = turn(0, ELBOW - SHOULDER, LIFT), [lx, ly] = turn(x0, y0 - ELBOW, LIFT + BEND), below = ease((ELBOW + 0.06 - y0) / 0.12)
      ;[nx, ny] = turn(nx0, ny0, LIFT + BEND * below)
      x = ux * (1 - below) + (ex + lx) * below
      y = SHOULDER - DROP + uy * (1 - below) + (ey + ly) * below
    }
    p.setXY(i, x0 + (x - x0) * firm, y0 - DROP + (y - y0 + DROP) * firm)
    n.setXY(i, nx0 + (nx - nx0) * firm, ny0 + (ny - ny0) * firm)
    // On the body and head this holds how far out a layer of hair is, which stays.
    limb.setXY(i, PART.body, part === PART.body ? limb.getY(i) : 0)
  }
  g.computeBoundingSphere()
  return g
}
