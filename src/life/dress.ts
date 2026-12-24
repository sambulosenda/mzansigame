import { useMemo } from 'react'
import { useLife } from './store'
import { FIRST_OUTFIT, FIRST_SELF, dressed } from './things'

/** What the player is wearing, or trying on. */
export function useDressed() {
  const outfit = useLife((s) => s.life?.outfit) ?? FIRST_OUTFIT, self = useLife((s) => s.life?.self) ?? FIRST_SELF, trying = useLife((s) => s.trying)
  return useMemo(() => dressed(outfit, self, trying), [outfit, self, trying])
}
