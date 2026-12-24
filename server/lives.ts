/**
 * Players' lives, kept in Postgres: who they are, how they are, their money, and a record of every rand that came or went.
 * A player is known by a secret key in their browser's cookie. Only the key's fingerprint is stored, so reading the database doesn't let anyone play as someone else.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import pg from 'pg'
import { newCode } from '../src/friends/protocol'
import type { Person } from '../src/friends/protocol'
import { START_CASH, newLife, readLife } from '../src/life/rules'
import type { Kind, Life } from '../src/life/rules'

export type Look = Pick<Person, 'nick' | 'outfit' | 'self'>
export type Kept = { id: string; cash: number; look: Look; /** They last played with another browser, so this one may show an old look. */ elsewhere: boolean }
/**
 * How a life has changed, and the payment that did it, if one did. `holder` is the visit it happened on.
 * A payment's `id` is made up once, when the money moves, so trying again never pays twice.
 */
export type Change = { life: string; holder: string; state: Life; payment?: { id: string; kind: Kind; amount: number } }

/** Browsers one life can be open to. The oldest is forgotten first. */
const KEYS = 10
/** New lives in an hour, so nobody can fill the database. Past that, people can still play, but nothing is kept. */
const NEW = 200, HOUR = 3_600_000

const TABLES = `
  create schema if not exists game;
  create table if not exists game.lives (
    id uuid primary key, cash integer not null check (cash >= 0), look jsonb not null, worn_by text not null,
    back text unique, made timestamptz not null default now(), seen timestamptz not null default now()
  );
  create table if not exists game.keys (hash text primary key, life uuid not null references game.lives on delete cascade, made timestamptz not null default clock_timestamp());
  alter table game.lives add column if not exists state jsonb, add column if not exists holder uuid;
  create index if not exists keys_life on game.keys (life);
  create table if not exists game.payments (id uuid primary key, life uuid not null references game.lives on delete cascade, kind text not null, amount integer not null, cash integer not null, at timestamptz not null default clock_timestamp());
  create index if not exists payments_life on game.payments (life);
`

const print = (secret: string) => createHash('sha256').update(secret).digest('hex')
/** What is kept of a life besides its money and looks, which have places of their own. */
const stateOf = ({ cash: _, outfit: _o, self: _s, shift: _w, trip: _t, bar: _b, ...state }: Life) => state
/** A come-back code as typed: capitals, spaces and dashes don't matter. */
const plain = (code: string) => code.toLowerCase().replace(/[^a-z0-9]/g, '')

export function createLives(url: string) {
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url), address = new URL(url)
  // What the address says about encryption would win over the line below.
  address.searchParams.delete('sslmode')
  const pool = new pg.Pool({
    connectionString: address.href, max: 4, connectionTimeoutMillis: 5000, query_timeout: 8000, idleTimeoutMillis: 30_000,
    // Encrypted. The database's certificate is only checked when DATABASE_CA holds the one it is signed with.
    ssl: local ? false : process.env.DATABASE_CA ? { ca: process.env.DATABASE_CA } : { rejectUnauthorized: false },
  })
  // A connection that breaks while nobody uses it is replaced by the next question.
  pool.on('error', () => {})
  let up: Promise<unknown> | null = null, made: number[] = []
  const ready = () => (up ??= pool.query(TABLES).catch((e) => { up = null; throw e }))

  /** Does everything or nothing. */
  async function together<T>(work: (c: pg.PoolClient) => Promise<T>): Promise<T> {
    await ready()
    const c = await pool.connect()
    let broken: Error | undefined
    try {
      await c.query('begin')
      const out = await work(c)
      await c.query('commit')
      return out
    } catch (e) {
      await c.query('rollback').catch((e: Error) => { broken = e })
      throw e
    } finally { c.release(broken) }
  }
  const addKey = async (c: pg.PoolClient, life: string) => {
    const key = randomBytes(24).toString('base64url')
    await c.query('insert into game.keys (hash, life) values ($1, $2)', [print(key), life])
    await c.query('delete from game.keys where life = $1 and hash not in (select hash from game.keys where life = $1 order by made desc limit $2)', [life, KEYS])
    return key
  }

  return {
    async find(key: string): Promise<Kept | null> {
      await ready()
      const { rows: [r] } = await pool.query('select l.id, l.cash, l.look, l.worn_by <> k.hash as elsewhere from game.keys k join game.lives l on l.id = k.life where k.hash = $1', [print(key)])
      return r ?? null
    },
    /** Starts a new life, and gives the key to it. Null when too many have started lately. */
    async start(look: Look): Promise<{ key: string; life: Kept } | null> {
      made = made.filter((at) => Date.now() - at < HOUR)
      if (made.length >= NEW) return null
      made.push(Date.now())
      return together(async (c) => {
        const id = randomUUID()
        await c.query('insert into game.lives (id, cash, look, worn_by) values ($1, $2, $3, $4)', [id, START_CASH, look, ''])
        // What they arrive with is a payment too, so the record always adds up to what they have.
        await c.query('insert into game.payments (id, life, kind, amount, cash) values ($1, $2, $3, $4, $4)', [randomUUID(), id, 'start', START_CASH])
        const key = await addKey(c, id)
        await c.query('update game.lives set worn_by = $2 where id = $1', [id, print(key)])
        return { key, life: { id, cash: START_CASH, look, elsewhere: false } }
      })
    },
    /** Someone walks onto a street: keeps how they look, and gives them their life as they left it. From now on only this visit, `holder`, may say how they are. */
    async claim(life: string, key: string, look: Look, holder: string): Promise<Life> {
      await ready()
      const { rows: [r] } = await pool.query('update game.lives set look = $2, worn_by = $3, holder = $4, seen = now() where id = $1 returning cash, state', [life, look, print(key), holder])
      if (!r) throw new Error('No such life')
      const mine = { ...newLife(0), ...r.state, cash: r.cash, outfit: look.outfit, self: look.self }
      // Someone who has only ever earned starts their first week with it.
      return readLife(JSON.stringify(mine)) ?? { ...newLife(0), cash: r.cash, outfit: look.outfit, self: look.self }
    },
    /** Makes the code that brings this life to another phone. The one before stops working. */
    async code(life: string) {
      await ready()
      const code = newCode()
      await pool.query('update game.lives set back = $2 where id = $1', [life, print(code)])
      return code
    },
    /** A key for a new phone, in exchange for the code. */
    back: (code: string) => together(async (c) => {
      const { rows: [r] } = await c.query('select id from game.lives where back = $1', [print(plain(code))])
      return r ? addKey(c, r.id) : null
    }),
    /** Keeps how someone is and, together with it, the money and the record of it. Once, however often it is asked. */
    write: ({ life, holder, state, payment }: Change): Promise<void> => together(async (c) => {
      // Holds the life still until this is done, so two payments at once can't miss each other.
      const { rows: [had] } = await c.query('select cash from game.lives where id = $1 for update', [life])
      if (!had) throw new Error('No such life')
      if (payment) {
        // For a moment two servers may run, and both know the same life. What was spent twice then comes to no less than nothing.
        const cash = Math.max(0, had.cash + payment.amount)
        const { rowCount } = await c.query('insert into game.payments (id, life, kind, amount, cash) values ($1, $2, $3, $4, $5) on conflict (id) do nothing', [payment.id, life, payment.kind, cash - had.cash, cash])
        if (!rowCount) return
        await c.query('update game.lives set cash = $2 where id = $1', [life, cash])
      }
      await c.query('update game.lives set state = $2 where id = $1 and holder = $3', [life, stateOf(state), holder])
    }),
    close: () => pool.end(),
  }
}
export type Lives = ReturnType<typeof createLives>
