/** The web addresses under /life, which give a browser the key to a life. The key is in a cookie that scripts on the page can't read. */
import express from 'express'
import type { LifeNow } from '../src/friends/protocol'
import type { Lives } from './lives'
import { readAsk } from './street'

const COOKIE = 'life', KEY = /^[\w-]{32}$/
/** The longest browsers allow, counted again from every visit. */
const LASTS = 400 * 86_400
/** Tries at a come-back code in a minute, for the whole server. Codes can't be guessed anyway; this keeps the database free. */
const TRIES = 60

export function keyFrom(cookies: string | null | undefined): string | null {
  const key = cookies?.split(';').map((c) => c.trim().split('=')).find(([name]) => name === COOKIE)?.[1]
  return key && KEY.test(key) ? key : null
}

/** `ours` says whether a page may change anything, by the address it came from. */
export function keeping(lives: Lives, ours: (origin: string | null) => boolean) {
  const app = express.Router()
  let tries: number[] = []
  const give = (req: express.Request, res: express.Response, key: string) => {
    const safe = req.get('x-forwarded-proto')?.startsWith('https') ? '; Secure' : ''
    res.append('Set-Cookie', `${COOKIE}=${key}; Path=/; Max-Age=${LASTS}; HttpOnly; SameSite=Lax${safe}`)
  }
  const now = async (key: string): Promise<LifeNow | null> => { const l = await lives.find(key); return l && { cash: l.cash, look: l.look, elsewhere: l.elsewhere } }
  // An answer about one person must never be kept for the next.
  app.use((req, res, next) => { res.set('Cache-Control', 'no-store'); if (req.method === 'POST' && !ours(req.get('origin') ?? null)) res.sendStatus(403); else next() })
  app.use(express.json({ limit: '2kb' }))

  /** The life this browser has, or null. */
  app.get('/', async (req, res) => {
    const key = keyFrom(req.get('cookie')), life = key && await now(key)
    if (life) give(req, res, key)
    res.json(life || null)
  })
  /** Starts one, unless there is one already. */
  app.post('/', async (req, res) => {
    const key = keyFrom(req.get('cookie')), had = key && await now(key)
    if (had) return void res.json(had)
    const made = await lives.start(readAsk(req.body))
    if (!made) return void res.sendStatus(429)
    give(req, res, made.key)
    res.json({ cash: made.life.cash, look: made.life.look, elsewhere: false } satisfies LifeNow)
  })
  app.post('/code', async (req, res) => {
    const key = keyFrom(req.get('cookie')), life = key && await lives.find(key)
    if (!life) return void res.sendStatus(404)
    res.json({ code: await lives.code(life.id) })
  })
  app.post('/back', async (req, res) => {
    const code: unknown = req.body?.code
    tries = tries.filter((at) => Date.now() - at < 60_000)
    if (tries.length >= TRIES) return void res.sendStatus(429)
    tries.push(Date.now())
    const key = typeof code === 'string' ? await lives.back(code) : null
    if (!key) return void res.sendStatus(404)
    give(req, res, key)
    res.json(await now(key))
  })
  // The database didn't answer, or what was sent made no sense.
  app.use((e: Error & { status?: number }, _: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (!e.status) console.error(`A life couldn't be reached: ${e.message}`)
    res.sendStatus(e.status ?? 503)
  })
  return app
}
