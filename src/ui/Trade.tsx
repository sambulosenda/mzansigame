/** The player's own business: taking the pitch, buying goods, making it better, and the shop on Long Street. */
import { shelfOf } from '../life/grow'
import { BOXES, FIRST_BOX, KIT, NAMES, PAINTS, PITCH, SHELF, SHOP_PRICE, STALL_PRICE, WAGE, bondOf, footfall, pieceFor } from '../life/path'
import type { Shop } from '../life/path'
import { rand } from '../life/rules'
import type { Life } from '../life/rules'
import { closePanel, hireHelp, improve, openShop, openStall, paint, restock, sellOwn, useLife } from '../life/store'
import { Bar } from './Goals'
import { BUTTON } from './LifeHud'
import { Sheet } from './Sheet'

const ROW = 'flex min-h-14 w-full items-center justify-between gap-4 border-b border-slate-200 py-2 text-left last:border-0 disabled:opacity-45'

export function Trade({ at }: { at: 'mine' | 'shop' }) {
  const life = useLife((s) => s.life)!, { shop } = life.path
  if (!shop) return <Offer title="Pitch to let" price={STALL_PRICE} life={life} act={openStall} button="Take the pitch" lines={['The corner pitch on Greenmarket Square is empty. The table and the awning come with it.', `For ${rand(STALL_PRICE)} you get the pitch and a first box of ${FIRST_BOX} pieces. What you sell is all yours.`, 'Later you can hire someone to sell while you do other things.']} />
  if (at === 'shop' && !shop.shop) return <Offer title="Shop to let" price={SHOP_PRICE} life={life} act={openShop} button="Take the shop" lines={['A real shop on Long Street, with a door, a window and a stock room.', `${rand(SHOP_PRICE)} covers the first month, the paint and 60 pieces. Someone minds it six days a week, and about twice as many people come in as at the stall.`, `It holds ${SHELF.shop} pieces instead of ${SHELF.stall}. You keep the stall.`]} />
  return <Manage life={life} shop={shop} />
}

function Offer({ title, lines, price, button, act, life }: { title: string; lines: string[]; price: number; button: string; act: () => void; life: Life }) {
  const short = price - life.cash
  return (
    <Sheet title={title} close={closePanel} closeLabel="Leave">
      {lines.map((l) => <p key={l} className="mt-3 leading-snug">{l}</p>)}
      <button className={`${BUTTON} mt-4 w-full`} disabled={short > 0} onClick={act}>{button}, {rand(price)}</button>
      <p className="mt-2 text-sm text-slate-600">{short > 0 ? `You have ${rand(life.cash)}. ${rand(short)} to go.` : `You’d have ${rand(-short)} left.${life.rentPaid ? '' : ' Your rent isn’t paid yet this week.'}`}</p>
    </Sheet>
  )
}

function Manage({ life, shop }: { life: Life; shop: Shop }) {
  const { last } = shop, shelf = shelfOf(shop), where = shop.shop ? 'shop' : 'stall', piece = pieceFor(shop, bondOf(life.path, 'joy').told)
  const swatch = (c: number) => `#${c.toString(16).padStart(6, '0')}`
  return (
    <Sheet title={NAMES[shop.name]} close={closePanel} closeLabel="Leave">
      <p className="mt-2 flex justify-between font-bold"><span>Goods to sell</span><span className="tabular-nums">{shop.stock} of {shelf}</span></p>
      <Bar value={shop.stock} of={shelf} />
      <p className="mt-2 text-sm text-slate-700">{last ? `Yesterday: ${last.sold} sold for ${rand(last.takings)}. After wages and rent, ${rand(last.takings - last.wages - last.pitch)} for you.` : shop.helper ? (shop.stock ? 'Nothing was sold yesterday. Nobody works on a Sunday.' : 'The shelves are empty, so nobody can sell anything.') : 'Nobody sells here when you’re away.'} Sold since you started: {shop.sold}.</p>
      <button className={`${BUTTON} mt-3 w-full`} disabled={!shop.stock} onClick={sellOwn}>Sell here yourself</button>
      <p className="mt-1.5 text-center text-sm text-slate-600">A shift like Auntie Joy’s, but the whole price is yours.</p>

      <h3 className="mt-4 text-sm font-bold text-slate-600">Buy goods</h3>
      <ul>{BOXES.map((b, i) => <li key={b.pieces}><button className={ROW} disabled={life.cash < b.price || shop.stock + b.pieces > shelf} onClick={() => restock(i)}><span><span className="block font-bold">{b.pieces} pieces</span><span className="text-sm text-slate-600">{shop.stock + b.pieces > shelf ? `Too many: the ${where} holds ${shelf}` : `${rand(b.price / b.pieces)} each. They sell for about ${rand(piece)}`}</span></span><span className="text-lg font-bold">{rand(b.price)}</span></button></li>)}</ul>

      <h3 className="mt-4 text-sm font-bold text-slate-600">Someone to help</h3>
      <button role="switch" aria-checked={shop.helper} className={ROW} onClick={() => hireHelp(!shop.helper)}><span><span className="block font-bold">{shop.helper ? 'Someone sells for you' : 'Hire someone'}</span><span className="text-sm text-slate-600">About {footfall(shop)} customers a day, Monday to Saturday. {rand(WAGE[where])} a day in wages and {rand(PITCH[where])} for the {shop.shop ? 'shop' : 'pitch'}, out of what they sell</span></span><span aria-hidden="true" className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 ${shop.helper ? 'justify-end bg-[#2e7d4f]' : 'bg-slate-300'}`}><span className="size-5 rounded-full bg-white" /></span></button>

      <h3 className="mt-4 text-sm font-bold text-slate-600">Make it better</h3>
      <ul>{KIT.filter((k) => !k.shop || shop.shop).map((k) => { const mine = shop.kit.includes(k.id); return <li key={k.id}><button className={ROW} disabled={mine || life.cash < k.price} onClick={() => improve(k.id)}><span><span className="block font-bold">{k.name}</span><span className="text-sm text-slate-600">{k.does}</span></span><span className="font-bold">{mine ? 'Done' : rand(k.price)}</span></button></li> })}</ul>

      <h3 className="mt-4 text-sm font-bold text-slate-600">Name and colour</h3>
      <div className="mt-2 flex flex-wrap gap-2">{NAMES.map((n, i) => <button key={n} aria-pressed={i === shop.name} className={`min-h-11 rounded-full px-4 text-sm font-bold ${i === shop.name ? 'bg-ink text-white' : 'bg-slate-200'}`} onClick={() => paint({ name: i })}>{n}</button>)}</div>
      <div className="mt-3 flex gap-3">{PAINTS.map((c, i) => <button key={c} aria-label={`Colour ${i + 1}`} aria-pressed={i === shop.paint} className={`size-11 rounded-full ${i === shop.paint ? 'ring-4 ring-sun' : ''}`} style={{ background: swatch(c) }} onClick={() => paint({ paint: i })} />)}</div>
    </Sheet>
  )
}
