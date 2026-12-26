/** The loose things on one shared street: who looks after each, and where they were left. Their weight and tumbling are worked out by the players' browsers. */
import { MANY, NOBODY, packPieces, unpackBody, unpackPieces } from '../src/friends/pieces'
import type { Piece } from '../src/friends/pieces'

/** Milliseconds after which someone has let go of a thing without saying so, and metres somebody else has to be nearer to take it over. */
const STALE = 400, NEARER = 0.3
/** Metres from a player to what they can move, to what they can hold, and to where their own body can lie. */
const REACH = 60, ARM = 3.5, LIES = 5
/** Once everybody is this far from something, it goes back to where it stood in the morning. Browsers do the same. */
const HOME = 75
type Someone = { slot: number; area: number; x: number; z: number }
type Left = Piece & { by: number; at: number }

export function createLeft(players: ReadonlyMap<number, Someone>) {
  const parts: Map<number, Left>[] = [new Map(), new Map()]
  const far = (p: Someone | undefined, t: { x: number; z: number }) => (p ? Math.hypot(p.x - t.x, p.z - t.z) : Infinity)
  /** When each player was last seen falling or getting up. */
  const fell = new Map<number, number>()
  return {
    /** Who is on the ground now, for drivers. */
    fallen: (ms: number) => [...fell].flatMap(([slot, at]): [number, number][] => { const p = players.get(slot); return p && !p.area && ms - at < STALE ? [[p.x, p.z]] : [] }),
    /** Takes in what a player says about things near them, and gives what the others should hear, or null. */
    tell(slot: number, bytes: unknown, ms: number): Uint8Array | null {
      const p = players.get(slot), said = unpackPieces(bytes)
      if (!p || !said || said.area !== p.area || !said.all.length || said.all.length > MANY) return null
      const left = parts[p.area], fresh = said.all.filter((t) => {
        const was = left.get(t.id), owner = was && was.by !== slot && !was.rests && ms - was.at < STALE ? players.get(was.by) : undefined
        if (far(p, t) > (t.held ? ARM : REACH) || Math.abs(t.y) > 500) return false
        // Two people at the same ball: whoever is nearer has it. Nobody takes a thing out of someone's hands.
        if (owner && owner.area === p.area && (was!.held || far(p, t) + NEARER > far(owner, t))) return false
        left.set(t.id, { ...t, by: slot, at: ms })
        return true
      })
      return fresh.length ? packPieces(slot, p.area, fresh) : null
    },
    /** Checks a moment of somebody's fall. Null if the others shouldn't see it. */
    body(slot: number, bytes: unknown, ms: number): Uint8Array | null {
      const p = players.get(slot), b = unpackBody(bytes)
      if (!p || !b || b.area !== p.area || far(p, b) > LIES) return null
      if (b.part > 1) fell.set(slot, b.last ? -Infinity : ms)
      const out = Uint8Array.from(bytes as Uint8Array)
      out[0] = slot
      return out
    },
    /** Everything that isn't where it stood in the morning, for someone who has just arrived. */
    all(area: number): Uint8Array[] {
      const list = [...parts[area].values()], out: Uint8Array[] = []
      for (let i = 0; i < list.length; i += MANY) out.push(packPieces(NOBODY, area, list.slice(i, i + MANY).map((t) => ({ ...t, held: false, rests: t.rests && !t.held }))))
      return out
    },
    /** What stands in the road, for drivers. */
    big: () => [...parts[0].values()].filter((t) => t.big && !t.held).map((t): [number, number] => [t.x, t.z]),
    tidy() { parts.forEach((left, area) => { const here = [...players.values()].filter((p) => p.area === area); for (const t of left.values()) if (here.every((p) => far(p, t) > HOME)) left.delete(t.id) }) },
  }
}
