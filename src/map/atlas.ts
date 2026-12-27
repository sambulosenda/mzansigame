/** What the maps show besides the streets: the places worth going to, the one picked, and the way there. */
import { create } from 'zustand'
import type { SpotId, Spot } from '../life/places'
import { momentAt } from '../life/moments'
import { openNow } from '../life/nights'
import type { Life } from '../life/rules'
import type { Pt } from '../shared/geometry'

const KEY = 'long-street-map'
const remembered = () => { try { return localStorage.getItem(KEY) !== 'off' } catch { return true } }

type State = {
  /** The small map in the corner. */
  mini: boolean
  /** The place picked on the big map, or null to follow whatever the game suggests. */
  to: SpotId | null
  /** Every place in this part of the city. */
  spots: Spot[]
}
export const useAtlas = create<State>(() => ({ mini: remembered(), to: null, spots: [] }))
export const pick = (to: SpotId | null) => useAtlas.setState({ to })
export function showMini(mini: boolean) {
  useAtlas.setState({ mini })
  try { localStorage.setItem(KEY, mini ? 'on' : 'off') } catch { /* The choice lasts until the page closes. */ }
}
export const picked = ({ spots, to } = useAtlas.getState()) => (to && spots.find((s) => s.id === to)) || null

/** Metres from a place that count as being there. */
export const THERE = 3.5

/** The way to walk, from the player to where they are going. Changes a few times a second, so it lives outside React. */
export const way: { line: Pt[]; goal: Pt | null } = { line: [], goal: null }

export type Sort = 'home' | 'work' | 'food' | 'shop' | 'taxi' | 'night' | 'person'
export function sortOf(id: SpotId): Sort {
  if (id === 'moment') return 'person'
  if (id === 'home' || id === 'dorm') return 'home'
  if (id === 'stall' || id === 'crew' || id === 'cart') return 'work'
  if (id.startsWith('food') || id === 'fruit' || id === 'eat' || id === 'braai') return 'food'
  if (id === 'clothes' || id === 'furniture' || id === 'mine' || id === 'shop' || id === 'hire') return 'shop'
  return id === 'bench' ? 'night' : id === 'band' || id.startsWith('gallery') ? 'night' : 'taxi'
}

/** Places that do something for whoever isn't living a week here, such as someone playing with friends. */
const ANYONE: SpotId[] = ['stall', 'crew', 'cart', 'eat', 'seapoint', 'town']
/** Whether a place belongs on the map now. */
export function onMap({ id }: Pick<Spot, 'id'>, life: Pick<Life, 'week' | 'day' | 'time' | 'lodging'> & { did?: string[]; path?: Pick<Life['path'], 'party' | 'shop'> & Partial<Pick<Life['path'], 'met'>> } | null) {
  if (/^(table|till|seat)/.test(id)) return false
  if (!life) return ANYONE.includes(id)
  if (id === 'dorm') return life.lodging === 'dorm'
  if (id === 'moment') return !!life.path?.met && !!momentAt({ ...life, did: life.did ?? [], path: { party: life.path.party, met: life.path.met } })
  // The shop is no use to someone without a stall.
  if (id === 'shop') return !!life.path?.shop
  return id === 'braai' || (sortOf(id) === 'night' && id !== 'bench') ? openNow(life) : true
}
