/** Picking a name, then opening a street or joining a friend's. */
import { useState } from 'react'
import { FIRST, LAST, nameOf, newCode } from '../friends/protocol'
import type { Nick } from '../friends/protocol'
import { invited, keepNick, readNick, useFriends } from '../friends/shared'

const any = (n: number) => Math.floor(Math.random() * n)
const another = (): Nick => [any(FIRST.length), any(LAST.length)]
const known = (n: Nick | null) => (n && FIRST[n[0]] && LAST[n[1]] ? n : another())

export function FriendsStart({ back }: { back: () => void }) {
  const [nick, setNick] = useState(() => known(readNick())), [link] = useState(invited)
  const [loading, setLoading] = useState(false)
  const { phase, error } = useFriends(), busy = loading || phase === 'joining'
  const other = 'h-12 rounded-full bg-white/20 px-6 font-semibold text-white disabled:opacity-60'
  const go = async () => {
    keepNick(nick)
    // Busy from the first tap, so nobody goes Back to their week and is then pulled onto the street.
    setLoading(true)
    try { await (await import('../friends/link')).join(link || newCode(), nick) } catch { useFriends.setState({ phase: 'off', error: 'The street didn’t load. Check your connection and try again.' }) }
    setLoading(false)
  }
  return (
    <div className="mt-6">
      <p className="text-white/85">{link ? 'A friend is waiting on Long Street. You’ll be:' : 'Up to eight friends on one street, with a private link. You’ll be:'}</p>
      <p className="mt-1 text-3xl font-extrabold" aria-live="polite">{nameOf(nick)}</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button className="h-14 rounded-full bg-sun px-8 text-lg font-bold text-ink disabled:opacity-60" disabled={busy} onClick={go}>{busy ? 'Joining…' : link ? 'Join them' : 'Open a street'}</button>
        <button className={other} disabled={busy} onClick={() => setNick(another())}>Another name</button>
        <button className={other} disabled={busy} onClick={back}>Back</button>
      </div>
      {error && <p role="alert" className="mt-3 font-semibold">{error}</p>}
      <p className="mt-3 max-w-md text-sm text-white/85">You wear what you wear in your own week. Your week waits for you and nothing in it changes.</p>
    </div>
  )
}
