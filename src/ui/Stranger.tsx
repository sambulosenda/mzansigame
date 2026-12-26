/** Someone in the street has stopped you: what they say, what you can answer, and what comes of it. */
import { affords } from '../life/moments'
import type { Reply } from '../life/moments'
import { rand } from '../life/rules'
import { answerStranger, closePanel, talker, useLife } from '../life/store'
import { BUTTON } from './LifeHud'
import { Sheet } from './Sheet'

const did = ({ mood, food, energy }: Reply) => [['Mood', mood], ['Food', food], ['Energy', energy]].filter(([, v]) => v).map(([n, v]) => `${n} ${Number(v) > 0 ? '+' : '−'}${Math.abs(Number(v))}`).join(', ')

export function Stranger() {
  useLife((s) => (s.area === 'mountain' ? s.met : s.stranger))
  const stranger = talker(), cash = useLife((s) => s.life?.cash ?? 0)
  if (!stranger) return null
  const { said } = stranger, reply = stranger.replies[said]
  return (
    <Sheet title={stranger.who} close={closePanel} closeLabel={reply ? 'Bye' : 'Not now'}>
      <div key={said} role="status" className="mt-2">{(reply ? reply.then : stranger.lines).map((l) => <p key={l} className="mt-1.5 text-lg leading-snug">{l}</p>)}</div>
      {reply ? <>
        <p className="mt-3 text-sm font-semibold text-slate-600">{did(reply)}</p>
        <button className={`${BUTTON} mt-3 w-full`} onClick={closePanel}>Walk on</button>
      </> : <ul className="mt-4 grid gap-2">
        {stranger.replies.map((r, i) => <li key={r.text}>
          <button className="min-h-12 w-full rounded-2xl bg-slate-200 px-4 py-2.5 text-left leading-tight font-bold disabled:opacity-50" disabled={!affords(cash, r)} onClick={() => answerStranger(i)}>{r.text}{!affords(cash, r) && <span className="block text-sm font-normal">You have {rand(cash)}.</span>}</button>
        </li>)}
      </ul>}
    </Sheet>
  )
}
