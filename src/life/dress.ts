import { useMemo } from 'react'
import { lookOf, useLife } from './store'
import { dressed } from './things'

/** What the player is wearing, trying on, or choosing before they start. */
export function useDressed() {
  const outfit = useLife((s) => lookOf(s).outfit), self = useLife((s) => lookOf(s).self), trying = useLife((s) => s.trying)
  return useMemo(() => dressed(outfit, self, trying), [outfit, self, trying])
}
