/** People sitting down. Their bones do the sitting, so this only sees to clothes. */
import { personGeometry } from './loft'
import type { PersonKind } from './loft'
import type { Dressed } from '../life/things'

/** Metres the hips drop from standing to sitting. The recorded clips sit this low. */
export const DROP = 0.4

export function seatedGeometry(kind: PersonKind, wear?: Dressed) {
  // A skirt can't fold into a chair, so it sits as if tucked round each leg.
  return personGeometry(kind, false, wear?.legs.style === 'skirt' ? { ...wear, legs: { ...wear.legs, style: 'shorts' as const } } : wear, false, true)
}
