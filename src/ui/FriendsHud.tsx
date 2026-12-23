/** Everything on screen while playing with friends: who is here, the link, the time, and things to say. */
import { useEffect, useState } from 'react'
import { PHRASES, WAVE, nameOf } from '../friends/protocol'
import { inviteLink, useFriends } from '../friends/shared'
import { DAYS, clock } from '../life/rules'
import { daytime, useGame } from '../store'

const say = (what: number) => import('../friends/link').then((l) => l.say(what))
const ROUND = 'pointer-events-auto min-h-12 rounded-full px-5 font-bold shadow-md'

export function FriendsHud({ touch }: { touch: boolean }) {
  const { people, slot, phase, code } = useFriends(), [listed, setListed] = useState(() => !touch), menu = useGame((s) => s.menu), street = useGame((s) => s.street)
  const [talking, setTalking] = useState(false), [copied, setCopied] = useState<'' | 'yes' | 'no'>(''), [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t) }, [])
  useEffect(() => { if (copied !== 'yes') return; const t = setTimeout(() => setCopied(''), 2500); return () => clearTimeout(t) }, [copied])
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.repeat || menu || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'KeyT') setTalking((t) => !t)
      else if (e.code === 'KeyG') void say(WAVE)
    }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [menu])
  // On a phone only the time and who is here stay up, and the invitation while nobody else is.
  const small = touch && !listed
  const link = inviteLink(code), day = DAYS[(daytime.day + 6) % 7]
  // Phones open their own share sheet, with WhatsApp in it. Closing it is not a failure.
  const sendable = touch && !!navigator.share
  const send = () => navigator.share({ text: 'Come walk down Long Street with me', url: link }).catch((e: Error) => { if (e.name !== 'AbortError') void copy() })
  const copy = () => navigator.clipboard?.writeText(link).then(() => setCopied('yes'), () => setCopied('no')) ?? setCopied('no')
  return (
    <>
      <div className={`pointer-events-none absolute inset-x-0 top-0 z-10 ${touch ? 'p-3 pr-28' : 'p-4 pr-24'}`}>
        <div className={`w-fit max-w-full rounded-xl text-white ${small ? 'bg-ink/70 px-3' : 'bg-ink/80 px-4 py-3 shadow-md'}`}>
          <p className="flex flex-wrap items-baseline gap-x-4 tabular-nums">
            <span className="font-extrabold">{day?.slice(0, 3)} {clock(daytime.minutes)}</span>
            <button className={`pointer-events-auto ${small ? 'min-h-11' : '-my-3 min-h-12'} text-sm font-semibold underline underline-offset-4`} aria-expanded={listed} onClick={(e) => { e.currentTarget.blur(); setListed(!listed) }}>{people.length} of 8 here</button>
          </p>
          {listed && <ul className="mt-1 text-sm">
            {people.map((p) => <li key={p.slot} className={p.away ? 'text-white/60' : ''}>{nameOf(p.nick)}{p.slot === slot ? ' (you)' : p.away ? ' (reconnecting)' : ''}</li>)}
          </ul>}
          {(!small || people.length < 2) && <button className={`pointer-events-auto w-full rounded-full bg-sun px-5 ${small ? 'mb-2 min-h-11 text-sm' : 'mt-2 min-h-12'} font-bold text-ink`} onClick={sendable ? send : copy}>{copied === 'yes' ? 'Link copied' : sendable ? 'Invite friends' : 'Copy link for friends'}</button>}
          {copied === 'no' && <input readOnly aria-label="Link for friends" value={link} className="pointer-events-auto mt-2 h-12 w-full rounded bg-white px-2 text-sm text-ink select-text" onFocus={(e) => e.target.select()} />}
        </div>
        {street && <p key={touch ? street : ''} style={touch ? { animationDuration: '3.5s' } : undefined} className={`${touch ? 'note' : ''} mt-2 w-fit rounded border border-white bg-[#0b5d3b] px-2.5 py-0.5 text-sm font-bold text-white shadow`}>{street}</p>}
      </div>
      {phase === 'lost' && <p role="status" className={`absolute inset-x-4 z-20 mx-auto w-fit rounded-lg bg-white font-semibold shadow-lg ${touch ? 'top-28 px-3 py-1.5 text-sm' : 'top-1/3 px-4 py-2.5'}`}>Connection lost. Trying to get you back…</p>}
      <div className={`pointer-events-none absolute right-5 bottom-[max(2rem,env(safe-area-inset-bottom))] z-10 flex flex-col items-end gap-3 ${touch ? 'max-w-[calc(100%-12.5rem)]' : 'max-w-sm'}`}>
        {talking && (
          <div role="group" aria-label="Things to say" className="pointer-events-auto flex max-h-[46vh] flex-wrap justify-end gap-2 overflow-y-auto">
            {PHRASES.map((text, i) => <button key={text} className="min-h-12 rounded-2xl bg-white px-3.5 text-left font-semibold text-ink shadow-md" onClick={() => { void say(i); setTalking(false) }}>{text}</button>)}
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <button className={`${ROUND} bg-white`} onClick={(e) => { e.currentTarget.blur(); void say(WAVE) }}>Wave{!touch && <Key name="G" />}</button>
          <button className={`${ROUND} bg-sun`} aria-expanded={talking} onClick={(e) => { e.currentTarget.blur(); setTalking(!talking) }}>{talking ? 'Close' : 'Say'}{!touch && <Key name="T" />}</button>
        </div>
      </div>
    </>
  )
}
const Key = ({ name }: { name: string }) => <kbd className="ml-3 rounded border border-ink/40 px-1.5 font-sans text-sm">{name}</kbd>
