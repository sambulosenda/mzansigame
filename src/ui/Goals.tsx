/** What a player is working towards: the chapter, the goal of the week, promotions, the city book and the people they know. */
import { useState } from 'react'
import type { ReactNode } from 'react'
import { pick, useAtlas } from '../map/atlas'
import { CHAPTERS, FINALE, SPOTS, chapterOf, stepDone, titleOf } from '../life/chapters'
import { BOOK, JOBS, PARTS, RANKS, STORY, WEEKLY_PAY, bondOf, filled, isClose, rankOf, weeklyFor } from '../life/path'
import type { SpotId } from '../life/places'
import { DAYS, clock, rand } from '../life/rules'
import type { Life } from '../life/rules'
import { NIGHT } from '../life/nights'
import { PEOPLE, PERSON_IDS } from '../life/stories'
import { closePanel, readChapter, useLife } from '../life/store'
import { thing } from '../life/things'
import { BUTTON } from './LifeHud'
import { Sheet } from './Sheet'

const GREEN = '#2e7d4f'
export const Tick = ({ done }: { done: boolean }) => <svg viewBox="0 0 24 24" className="size-7 shrink-0" role="img" aria-label={done ? 'Done' : 'Not done yet'}><circle cx="12" cy="12" r="10" fill={done ? GREEN : 'none'} stroke={GREEN} strokeWidth="2" />{done && <path d="M7.5 12.5l3 3 6-6.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />}</svg>
export const Bar = ({ value, of }: { value: number; of: number }) => <span aria-hidden="true" className="mt-1.5 block h-1.5 w-full overflow-hidden rounded-full bg-slate-200"><span className="block h-full rounded-full" style={{ width: `${Math.min(100, (value / of) * 100)}%`, background: GREEN }} /></span>

/** Puts the arrow on a place and goes back to the street. Hidden where there is no such place, such as by the sea. */
export function Show({ spot }: { spot?: SpotId }) {
  const known = useAtlas((s) => s.spots.some((p) => p.id === spot))
  return spot && known && <button className="min-h-11 shrink-0 rounded-full bg-slate-200 px-3.5 text-sm font-bold" onClick={() => { pick(spot); closePanel() }}>Show me</button>
}

const TABS = ['Goals', 'City book', 'People'] as const
export function Goals() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Goals'), life = useLife((s) => s.life)!
  return (
    <Sheet title={titleOf(life)} close={closePanel}>
      <div className="mt-3 grid grid-cols-3 gap-1 rounded-full bg-slate-200 p-1">
        {TABS.map((t) => <button key={t} aria-pressed={t === tab} className={`min-h-10 rounded-full text-sm font-bold ${t === tab ? 'bg-white shadow' : ''}`} onClick={() => setTab(t)}>{t}</button>)}
      </div>
      {tab === 'Goals' ? <Chapter life={life} /> : tab === 'City book' ? <Book life={life} /> : <People life={life} />}
    </Sheet>
  )
}

function Row({ done, text, hint, right, children }: { done: boolean; text: string; hint: string; right?: ReactNode; children?: ReactNode }) {
  return (
    <li className="flex min-h-14 items-center gap-3 border-b border-slate-200 py-2 last:border-0">
      <Tick done={done} />
      <span className="min-w-0 flex-1"><span className={`block leading-tight font-bold ${done ? 'text-slate-500 line-through' : ''}`}>{text}</span>{!done && <span className="text-sm leading-tight text-slate-600">{hint}</span>}{children}</span>
      {right}
    </li>
  )
}

function Chapter({ life }: { life: Life }) {
  const now = chapterOf(life), { path } = life, goal = weeklyFor(life.week), got = Math.min(goal.need, Math.floor(path.week[goal.count] ?? 0))
  return (
    <>
      {now ? <>
        <p className="mt-4 text-sm font-bold text-slate-600">Chapter {path.chapter + 1} of {CHAPTERS.length}</p>
        <h3 className="text-lg leading-tight font-extrabold">{now.name}</h3>
        <ul>
          {now.steps.map((s) => {
            const done = stepDone(life, s), at = Math.min(s.need, s.got(life))
            return <Row key={s.text} done={done} text={s.text} hint={s.need > 1 ? `${at} of ${s.need}. ${s.hint}` : s.hint} right={!done && <Show spot={s.spot?.(life)} />}>{!done && s.need > 1 && <Bar value={at} of={s.need} />}</Row>
          })}
        </ul>
        <p className="mt-1 text-sm text-slate-700">Finish all four for {rand(now.pay)} and the next chapter. There’s no hurry.</p>
      </> : <p className="mt-4 leading-snug">You’ve lived the whole story: {CHAPTERS.length} chapters, from one bag to a home of your own. The week’s goal and your city book carry on, and you can throw another street party from your room.</p>}
      <h3 className="mt-4 text-sm font-bold text-slate-600">Goal of the week</h3>
      <ul><Row done={path.won} text={goal.text} hint={`${got} of ${goal.need}. ${goal.hint}`}>{!path.won && <Bar value={got} of={goal.need} />}</Row></ul>
      <p className="text-sm text-slate-700">{path.won ? `Reached! A new one on ${DAYS[0]}.` : `${rand(WEEKLY_PAY)} if you reach it by Sunday night.`}{path.goals ? ` Reached so far: ${path.goals}.` : ''}</p>
      <h3 className="mt-4 text-sm font-bold text-slate-600">Your jobs</h3>
      <ul>
        {JOBS.map((j) => {
          const n = path.work[j.id], rank = rankOf(n), next = RANKS[rank + 1]
          return (
            <li key={j.id} className="border-b border-slate-200 py-2 last:border-0">
              <p className="flex justify-between gap-3 leading-tight"><b>{j.name}</b><span className="font-semibold">{n ? RANKS[rank].name : 'Not tried yet'}{RANKS[rank].raise ? `, +${Math.round(RANKS[rank].raise * 100)}% pay` : ''}</span></p>
              {next && <><Bar value={n - RANKS[rank].from} of={next.from - RANKS[rank].from} /><p className="mt-1 text-sm text-slate-600">{next.from - n} more {next.from - n === 1 ? 'shift' : 'shifts'} to {next.name}, +{Math.round(next.raise * 100)}% pay</p></>}
            </li>
          )
        })}
      </ul>
    </>
  )
}

function Book({ life: { path } }: { life: Life }) {
  return (
    <>
      <p className="mt-3 text-sm text-slate-700">Everything you’ve seen, eaten and lived through. Each full page brings you something you can’t buy.</p>
      {BOOK.map((page) => {
        const n = filled(page, path.seen), full = path.pages.includes(page.id)
        return (
          <details key={page.id} className="border-b border-slate-200 py-1">
            <summary className="min-h-11 cursor-pointer py-2 font-bold">{page.name}<span className="float-right font-semibold tabular-nums">{n} of {page.entries.length}</span><Bar value={n} of={page.entries.length} /></summary>
            <p className="text-sm text-slate-700">{full ? 'Yours: ' : 'For a full page: '}<b>{thing(page.gift)!.name}</b></p>
            <ul>{page.entries.map((e) => { const done = path.seen.includes(e.id); return <Row key={e.id} done={done} text={e.name} hint={e.hint} right={!done && <Show spot={e.spot} />} /> })}</ul>
          </details>
        )
      })}
    </>
  )
}

/** Five dots, one for each part of someone's story that has been told. */
export const Dots = ({ told }: { told: number }) => <span role="img" aria-label={`${told} of ${STORY} parts of their story`} className="flex gap-1">{PARTS.map((_, i) => <span key={i} className="size-3 rounded-full border-2" style={{ borderColor: GREEN, background: i < told ? GREEN : 'none' }} />)}</span>

function People({ life: { path } }: { life: Life }) {
  return (
    <>
      <p className="mt-3 text-sm text-slate-700">Stop for a chat once a day. The better they know you, the more they tell you.</p>
      <ul>
        {PERSON_IDS.map((id) => {
          const { name, who, perk } = PEOPLE[id], { told } = bondOf(path, id), close = isClose(path, id)
          return (
            <li key={id} className="flex min-h-16 items-center gap-3 border-b border-slate-200 py-2.5 last:border-0">
              <span className="min-w-0 flex-1"><span className="flex items-center gap-3 font-bold">{name}<Dots told={told} /></span><span className="text-sm leading-tight text-slate-600">{close ? perk : who}</span></span>
              {!close && <Show spot={SPOTS[id]} />}
            </li>
          )
        })}
      </ul>
    </>
  )
}

/** The end of a chapter. The clock stands still while it is read. */
export function ChapterDone() {
  const life = useLife((s) => s.life)!, n = life.path.news, { name, closes, title, pay } = CHAPTERS[n], next = CHAPTERS[n + 1], day = life.path.party - (life.week - 1) * 7
  return (
    <Sheet title={n === FINALE ? 'You did it' : `Chapter ${n + 1} done`} close={undefined}>
      <p className="mt-3 text-sm font-bold text-slate-600">{name}</p>
      <p className="mt-1 text-lg leading-snug">{closes}</p>
      <p className="mt-3 rounded-lg bg-[#e6f2ea] px-3 py-2 leading-snug">People call you <b>{title}</b> now. {rand(pay)} is in your pocket.</p>
      {next ? <p className="mt-4 leading-snug"><b className="block">Next: {next.name}</b>{next.opens}</p>
        : <p className="mt-4 leading-snug"><b className="block">Your street party</b>{day === life.day ? 'Today' : day > life.day && day <= 7 ? `On ${DAYS[day - 1]}` : `On ${DAYS[(day - 1) % 7]} next week`} from {clock(NIGHT.opens)} on Church Street. Everyone’s coming.</p>}
      <button className={`${BUTTON} mt-4 w-full`} onClick={readChapter}>{next ? `Start chapter ${n + 2}` : 'Carry on'}</button>
    </Sheet>
  )
}
