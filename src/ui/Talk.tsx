/** Stopping to talk to someone: what they say, what they ask of you, and how well they know you. */
import { canGive, canHelp, favourOf } from '../life/grow'
import { GIFT, HEART, PARTS, STORY, bondOf, isClose } from '../life/path'
import { rand } from '../life/rules'
import { PEOPLE } from '../life/stories'
import { bringGift, closePanel, doFavour, useLife } from '../life/store'
import { Dots } from './Goals'
import { BUTTON } from './LifeHud'
import { Sheet } from './Sheet'

export function Talk() {
  const life = useLife((s) => s.life)!, talk = useLife((s) => s.talk)
  if (!talk) return null
  const { id, lines, ask, part } = talk, { name, who, perk, gift } = PEOPLE[id], { told, heart, gift: given } = bondOf(life.path, id), favour = favourOf(life, id), close = isClose(life.path, id), away = close ? 0 : Math.max(0, PARTS[told] - heart)
  return (
    <Sheet title={name} close={closePanel} closeLabel="Bye">
      <p className="flex items-center gap-3 text-sm text-slate-600">{who}<Dots told={told} /></p>
      {part && <p className="mt-3 text-sm font-bold text-slate-600">Part {part} of {STORY}</p>}
      <div role="status" className={part ? '' : 'mt-3'}>{lines.map((l) => <p key={l} className="mt-1.5 text-lg leading-snug">{l}</p>)}</div>
      {favour && <div className="mt-4 rounded-lg bg-[#fff3d6] p-3">
        <p className="leading-snug"><b>A favour: </b>{ask ?? favour.text}</p>
        <button className={`${BUTTON} mt-3 w-full`} disabled={!canHelp(life, favour)} onClick={doFavour}>{favour.button}{favour.price ? `, ${rand(favour.price)}` : ''}</button>
        {favour.mark && !life.did.includes(favour.mark) ? <p className="mt-2 text-sm text-slate-700">Do it and come back the same day.</p> : favour.price && life.cash < favour.price ? <p className="mt-2 text-sm text-slate-700">You have {rand(life.cash)}.</p> : null}
      </div>}
      {close ? <p className="mt-4 rounded-lg bg-[#e6f2ea] px-3 py-2 leading-snug">{perk}</p> : <>
        <button className="mt-4 min-h-12 w-full rounded-3xl bg-slate-200 px-4 py-2 leading-tight font-bold disabled:opacity-50" disabled={!canGive(life, id)} onClick={bringGift}>{given === life.week ? 'You brought something this week' : `${gift}, ${rand(GIFT)}`}</button>
        <p className="mt-2 text-sm text-slate-600">{favour ? 'There’s more to tell once you’ve helped.' : away ? `${Math.ceil(away / HEART.chat)} more ${Math.ceil(away / HEART.chat) === 1 ? 'chat' : 'chats'} until the next part of the story. A gift counts for more${id === 'nomvula' || id === 'adams' ? '' : ', and so does a shift'}.` : 'There’s more to tell. Come by tomorrow.'}</p>
      </>}
    </Sheet>
  )
}
