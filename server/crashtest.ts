/**
 * Checks that no rand is lost or paid twice when the server is killed while people are being paid.
 * `DATABASE_URL=postgres://… npx tsx server/crashtest.ts [how many] [kills]`, with an empty database, never the real one: it starts and kills the server itself.
 * Players sell one thing after another at the stall. Each remembers the last amount they were told was saved, and at the end the database must agree.
 */
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Client } from '@colyseus/sdk'
import pg from 'pg'
import { readCity } from '../src/city/data'
import { ROOM, VERSION, newCode, packMe } from '../src/friends/protocol'
import type { Purse, Sold, Welcome } from '../src/friends/protocol'
import { findPlaces } from '../src/life/places'
import { FIRST_OUTFIT, FIRST_SELF } from '../src/life/things'

const many = Number(process.argv[2] ?? 16), kills = Number(process.argv[3] ?? 10), url = process.env.DATABASE_URL
if (!url || !/@(localhost|127\.0\.0\.1)[:/]/.test(url)) throw new Error('Set DATABASE_URL to an empty database on this machine')
const PORT = '2599', HOME = `http://localhost:${PORT}`, wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const read = (name: string) => JSON.parse(readFileSync(fileURLToPath(new URL(`../public/city/${name}.json`, import.meta.url)), 'utf8'))
const [sx, sz] = findPlaces(readCity({ ground: read('ground'), mountain: read('mountain'), buildings: read('buildings'), streets: read('streets'), props: read('props') })).spot('stall').at

let server: ChildProcess, over = false
async function start() {
  server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT, SITES: '' }, stdio: ['ignore', 'ignore', 'inherit'] })
  while (!(await fetch(`${HOME}/health`).then((r) => r.ok, () => false))) await wait(100)
}
const stop = (how: NodeJS.Signals) => new Promise<void>((done) => { server.once('exit', () => done()); server.kill(how) })

const code = Array.from({ length: Math.ceil(many / 8) }, newCode)
type Seen = { cookie: string; /** The most they were told is safely saved. */ saved: number; /** Pay they heard about, saved or not. */ heard: number }
async function live(i: number, seen: Seen) {
  const look = { nick: [i % 12, 0] as [number, number], outfit: FIRST_OUTFIT, self: FIRST_SELF }
  while (!over) {
    try {
      if (!seen.cookie) {
        const r = await fetch(`${HOME}/life`, { method: 'POST', headers: { origin: HOME, 'content-type': 'application/json' }, body: JSON.stringify(look) })
        seen.cookie = r.headers.get('set-cookie')!.split(';')[0]
      }
      const client = new Client(HOME, { headers: { cookie: seen.cookie } }), room = await client.joinOrCreate(ROOM, { version: VERSION, code: code[i % code.length], ...look })
      room.reconnection.enabled = false
      let at: [number, number] | null = null, busy = false, here = true
      const note = (p: Purse) => { if (!p.saving) seen.saved = Math.max(seen.saved, p.cash) }
      room.onMessage('*', () => {})
      room.onMessage('welcome', (w: Welcome) => { at = w.at; if (!w.purse) throw new Error('Nothing is being kept'); note(w.purse) })
      room.onMessage('purse', note)
      room.onMessage('back', (to: [number, number]) => { at = to })
      room.onMessage('sold', (s: Sold) => {
        if (s.pay !== undefined) { seen.heard += s.pay; busy = false }
        else setTimeout(() => { if (here) room.send('stall', s.sold ? 'stop' : { say: 'take' }) }, 420)
      })
      room.onLeave(() => { here = false })
      room.send('ready')
      while (here && !over) {
        await wait(100)
        if (!at || !here) continue
        const gap = Math.hypot(sx - at[0], sz - at[1]), step = Math.min(gap, 0.6)
        if (gap > 2) at = [at[0] + ((sx - at[0]) / gap) * step, at[1] + ((sz - at[1]) / gap) * step]
        else if (!busy) { busy = true; room.send('stall', 'start') }
        room.sendBytes('me', packMe(0, at[0], at[1], 0, 5))
      }
      if (here) await room.leave()
    } catch { await wait(300) }
  }
}

await start()
const all: Seen[] = Array.from({ length: many }, () => ({ cookie: '', saved: 0, heard: 0 })), lives = all.map((s, i) => live(i, s))
for (let i = 0; i < kills; i++) {
  await wait(9000 + Math.random() * 3000)
  // Every other time it is asked to stop, as when a new version goes live. Otherwise it dies on the spot.
  const how = i % 2 ? 'SIGTERM' : 'SIGKILL'
  await stop(how)
  console.log(`${how} ${i + 1} of ${kills}`)
  await start()
}
await wait(9000)
over = true
await Promise.all(lives)
await wait(1000)
await stop('SIGTERM')

const db = new pg.Client(url)
await db.connect()
const { rows } = await db.query(`select l.cash, sum(p.amount)::int as paid, count(*)::int as n, bool_and(p.right) as right from game.lives l
  join (select life, amount, cash = sum(amount) over (partition by life order by at) as right from game.payments) p on p.life = l.id group by l.id order by l.id`)
const { createHash } = await import('node:crypto')
let wrong = 0, unsaved = 0
for (const r of rows) if (r.cash !== r.paid || !r.right) { wrong++; console.log('Balance and record disagree', r) }
for (const s of all) {
  const { rows: [r] } = await db.query('select l.cash from game.lives l join game.keys k on k.life = l.id where k.hash = $1', [createHash('sha256').update(s.cookie.split('=')[1]).digest('hex')])
  if (r.cash < s.saved) { wrong++; console.log(`Told ${s.saved} was saved, but there is ${r.cash}`) }
  // Killed on the spot, a server can take a payment with it that it had only just announced, and had not called saved.
  unsaved += s.heard - (r.cash - 150)
}
await db.end()
console.log(JSON.stringify({ lives: rows.length, payments: rows.reduce((a, r) => a + r.n - 1, 0), wrong, randAnnouncedButNotSaved: unsaved }))
process.exit(wrong ? 1 : 0)
