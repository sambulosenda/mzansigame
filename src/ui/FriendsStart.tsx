/** Opening a street or joining a friend's, as the character made in this browser. */
import { useState } from 'react'
import { nameOf, newCode } from '../friends/protocol'
import type { Nick } from '../friends/protocol'
import { invited, keepNick, useFriends } from '../friends/shared'
import { nickNow } from './Creator'

export function useJoin() {
  const [link] = useState(invited), [loading, setLoading] = useState(false), phase = useFriends((s) => s.phase)
  const go = async (nick: Nick) => {
    keepNick(nick)
    // Busy from the first tap, so nobody goes Back to their week and is then pulled onto the street.
    setLoading(true)
    try { await (await import('../friends/link')).join(link || newCode(), nick) } catch { useFriends.setState({ phase: 'off', error: 'The street didn’t load. Check your connection and try again.' }) }
    setLoading(false)
  }
  return { link, go, busy: loading || phase === 'joining' }
}

export function FriendsStart({ joining: { link, go, busy }, have, create, back }: { joining: ReturnType<typeof useJoin>; /** They have a character already. */ have: boolean; create: () => void; back: () => void }) {
  const [nick] = useState(nickNow), error = useFriends((s) => s.error)
  const main = 'h-14 rounded-full bg-sun px-8 text-lg font-bold text-ink disabled:opacity-60', other = 'h-12 rounded-full bg-white/20 px-6 font-semibold text-white disabled:opacity-60'
  return (
    <div className="mt-6">
      <p className="text-white/85">{link ? 'A friend is waiting on Long Street.' : 'Up to eight friends on one street, with a private link.'}{have && ' You’ll be:'}</p>
      {have && <p className="mt-1 text-3xl font-extrabold">{nameOf(nick)}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button className={main} disabled={busy} onClick={() => (have ? void go(nick) : create())}>{busy ? 'Joining…' : !have ? 'Create your character' : link ? 'Join them' : 'Open a street'}</button>
        {have && <button className={other} disabled={busy} onClick={create}>Change your character</button>}
        <button className={other} disabled={busy} onClick={back}>Back</button>
      </div>
      {error && <p role="alert" className="mt-3 font-semibold">{error}</p>}
      <p className="mt-3 max-w-md text-sm text-white/85">Your friends see the character you made. Your own week waits for you.</p>
    </div>
  )
}
