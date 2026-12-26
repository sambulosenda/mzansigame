/** Opening a street or joining a friend's, as the character made in this browser. */
import { useEffect, useState } from 'react'
import { nameOf, newCode } from '../friends/protocol'
import type { Nick } from '../friends/protocol'
import { comeBack, findLife } from '../friends/life'
import { invited, keepNick, useFriends } from '../friends/shared'
import { rand } from '../life/rules'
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
  const [nick, setNick] = useState(nickNow), error = useFriends((s) => s.error), life = useFriends((s) => s.life), keeping = useFriends((s) => s.keeping)
  const [coming, setComing] = useState(false), [code, setCode] = useState(''), [wrong, setWrong] = useState(''), [asking, setAsking] = useState(false)
  // Their name may have been changed on another phone.
  useEffect(() => { void findLife().then(() => setNick(nickNow())) }, [])
  const bring = async () => {
    setAsking(true)
    const wrong = await comeBack(code)
    setAsking(false)
    setWrong(wrong)
    if (!wrong) { setComing(false); setCode(''); setNick(nickNow()) }
  }
  const main = 'h-14 rounded-full bg-sun px-8 text-lg font-bold text-ink disabled:opacity-60', other = 'h-12 rounded-full bg-white/20 px-6 font-semibold text-white disabled:opacity-60'
  if (coming) return (
    <form className="mt-6 max-w-md" onSubmit={(e) => { e.preventDefault(); void bring() }}>
      <label className="font-semibold" htmlFor="back">Your come-back code</label>
      <input id="back" autoFocus autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={20} placeholder="abcd-efgh-jkmn" value={code} onChange={(e) => setCode(e.target.value)} className="mt-2 h-14 w-full rounded-xl bg-white px-4 text-xl font-bold text-ink select-text" />
      <p className="mt-2 text-sm text-white/85">To get one, open the menu while playing with friends on your other phone.{life && ` It replaces the life on this phone, which has ${rand(life.cash)}.`}</p>
      {wrong && <p role="alert" className="mt-2 font-semibold">{wrong}</p>}
      <div className="mt-4 flex flex-wrap gap-3">
        <button className={main} disabled={asking || !code.trim()}>{asking ? 'Looking…' : 'Come back'}</button>
        <button type="button" className={other} disabled={asking} onClick={() => { setComing(false); setWrong('') }}>Back</button>
      </div>
    </form>
  )
  return (
    <div className="mt-6">
      <p className="text-white/85">{link ? 'A friend is waiting on Long Street.' : 'Up to eight friends on one street, with a private link.'}{have && ' You’ll be:'}</p>
      {have && <p className="mt-1 text-3xl font-extrabold">{nameOf(nick)}{life && <span className="ml-3 text-xl tabular-nums">{rand(life.cash)}</span>}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button className={main} disabled={busy} onClick={() => (have ? void go(nick) : create())}>{busy ? 'Joining…' : !have ? 'Create your character' : link ? 'Join them' : 'Open a street'}</button>
        {have && <button className={other} disabled={busy} onClick={create}>Change your character</button>}
        <button className={other} disabled={busy} onClick={back}>Back</button>
      </div>
      {error && <p role="alert" className="mt-3 font-semibold">{error}</p>}
      <p className="mt-3 max-w-md text-sm text-white/85">{keeping === 'yes' ? 'What you earn with friends is kept for next time. The week you play alone has its own money.' : 'Your friends see the character you made. Your own week waits for you.'}</p>
      {keeping === 'yes' && <button className="mt-1 min-h-11 text-sm font-semibold underline underline-offset-4" disabled={busy} onClick={() => setComing(true)}>I have a come-back code</button>}
    </div>
  )
}
