/** The life the server keeps for whoever has the key in this browser: asking for it, starting it, and bringing it over from another phone. */
import { known, made } from '../life/store'
import type { JoinAsk, LifeNow } from './protocol'
import { SERVER, keepNick, useFriends } from './shared'

const set = useFriends.setState
type Look = Pick<JoinAsk, 'nick' | 'outfit' | 'self'>

async function ask(path = '', body?: object): Promise<Response> {
  return fetch(`${SERVER}/life${path}`, {
    credentials: 'include', signal: AbortSignal.timeout(8000),
    ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })
}
/** Shows a life that was found. The server knows best how they look if another phone was the last to play it, or if this browser has forgotten. */
function take(life: LifeNow | null) {
  if (life && (life.elsewhere || !known())) { const { nick, ...look } = life.look; keepNick(nick); made(look, false) }
  set({ keeping: 'yes', life })
}
/** Reads an answer about a life. A server without a database knows nothing of them, and then nothing is said about it either. */
async function read(asked: Promise<Response>) {
  try {
    const r = await asked
    if (r.ok) take(await r.json())
    else set({ keeping: r.status === 404 ? 'no' : 'down' })
  } catch { set({ keeping: SERVER === location.origin ? 'down' : 'no' }) }
}

export const findLife = () => read(ask())
/** Makes sure there is a life to pay into before walking onto a street. */
export async function startLife(look: Look) { if (useFriends.getState().keeping !== 'no') await read(ask('', look)) }

const FAILED = 'That didn’t get through. Check your connection and try again.'
/** Brings a life to this browser. Gives what went wrong, or nothing. */
export async function comeBack(code: string): Promise<string> {
  try {
    const r = await ask('/back', { code })
    if (r.ok) { take(await r.json()); return '' }
    return r.status === 404 ? 'No life has that code. Check it, or make a new one on your other phone.' : r.status === 429 ? 'Too many tries. Wait a minute, then try again.' : FAILED
  } catch { return FAILED }
}
/** A new code to come back with, in three groups of four, or null. */
export async function newBackCode(): Promise<string | null> {
  try { const r = await ask('/code', {}); return r.ok ? ((await r.json()).code as string).match(/.{4}/g)!.join('-') : null } catch { return null }
}
