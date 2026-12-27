/**
 * The shared street's server. `npm run friends:server` starts it.
 * PORT (2567), STREETS (how many may be open at once, 20) and SITES (web addresses allowed to connect, separated by commas) come from the environment.
 * DATABASE_URL is the Postgres database that keeps players' lives. Without it, what people earn is gone when they leave.
 * If the game was built with `npm run online:build`, it is served from here too, so one web address does everything.
 */
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Server, matchMaker } from '@colyseus/core'
import { WebSocketTransport } from '@colyseus/ws-transport'
import express from 'express'
import { readCity } from '../src/city/data'
import { ROOM } from '../src/friends/protocol'
import { findPlaces } from '../src/life/places'
import { readSeaPoint } from '../src/seapoint/load'
import { rank } from '../src/seapoint/rank'
import { createBook } from './book'
import { keeping } from './keeping'
import { createLives } from './lives'
import { StreetRoom, host, tellPurse } from './room'
import { createStreet } from './street'
import type { Part } from './street'

const read = (name: string, from: string) => JSON.parse(readFileSync(fileURLToPath(new URL(`../public/${from}/${name}.json`, import.meta.url)), 'utf8'))
const files = (from: string) => ({ ground: read('ground', from), mountain: read('mountain', from), buildings: read('buildings', from), streets: read('streets', from), props: read('props', from) })
const city = readCity(files('city')), places = findPlaces(city), sea = readSeaPoint(files('seapoint'), read('shore', 'seapoint'))
// The same edge the player's own browser keeps to, and a little slack for rounding.
const part = ({ ground: g }: Pick<typeof city, 'ground'>, { at, face }: Part['rank']): Part => ({ x0: g.x0 + 44, x1: g.x1 - 44, z0: g.z0 + 44, z1: g.z1 - 44, rank: { at, face } })
const parts = [part(city, places.spot('seapoint')), part(sea.city, rank(sea))]
host.street = () => createStreet(places, parts)
host.most = Number(process.env.STREETS) || 20

if (process.env.DATABASE_URL) {
  try {
    const lives = createLives(process.env.DATABASE_URL)
    host.kept = { lives, book: createBook(lives.pay, tellPurse) }
  } catch { console.error('DATABASE_URL isn’t a web address, so nothing is kept. A password with symbols in it has to be written in URL form.') }
}

const sites = (process.env.SITES ?? process.env.RENDER_EXTERNAL_URL ?? '').split(',').map((s) => s.trim()).filter(Boolean)
const welcome = (origin: string | null) => !sites.length || (!!origin && sites.includes(origin))
matchMaker.controller.getCorsHeaders = (headers) => ({ 'Access-Control-Allow-Origin': welcome(headers.get('origin')) ? headers.get('origin') ?? '*' : sites[0], Vary: 'Origin' })
matchMaker.controller.exposedMethods = ['joinOrCreate', 'reconnect']

const game = fileURLToPath(new URL('../dist-online', import.meta.url))
function serveGame(app: express.Application) {
  app.disable('x-powered-by')
  // Look here before putting a new version online, because that ends every open street.
  app.get('/health', (_, res) => { res.set('Cache-Control', 'no-store').json({ ok: true, streets: host.open, players: matchMaker.stats.local.ccu }) })
  if (host.kept) app.use('/life', keeping(host.kept.lives, (origin) => !!origin && welcome(origin)))
  if (!existsSync(game)) return
  app.use((req, res, next) => {
    // For people with the link, not for search engines.
    res.set('X-Robots-Tag', 'noindex')
    // Text was squeezed when the game was built, so sending it costs the street no time.
    const path = req.path === '/' ? '/index.html' : req.path, type = /\.(html|js|css|json|bin)$/.exec(path)?.[1]
    if (type) {
      res.vary('Accept-Encoding')
      if (req.acceptsEncodings('gzip')) { req.url = `${path}.gz`; res.set('Content-Encoding', 'gzip').type(type) }
    }
    next()
  })
  app.use(express.static(game, {
    // Files in assets have a new name whenever they change. The rest are checked again after a day, and the page itself every time.
    setHeaders: (res, path) => { res.set('Cache-Control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : path.includes('index.html') ? 'no-cache' : 'public, max-age=86400') },
  }))
  app.use((_, res) => { res.removeHeader('Content-Encoding'); res.status(404).type('text').send('Nothing here') })
}

const server = new Server({
  greet: false,
  express: serveGame,
  transport: new WebSocketTransport({
    // Nothing a player sends is bigger than their clothes.
    maxPayload: 4096, pingInterval: 5000, pingMaxRetries: 2,
    beforeUpgrade: (request) => (welcome(request.headers.get('origin')) ? undefined : new Response(null, { status: 403 })),
  }),
})
server.define(ROOM, StreetRoom).filterBy(['code'])
// Everyone has left the streets by now, with what they made. Render waits thirty seconds before it stops a server for good.
server.onShutdown(async () => { if (host.kept) { if (!await host.kept.book.settle(20_000)) console.error('Stopped with payments unsaved'); await host.kept.lives.close() } })
const port = Number(process.env.PORT) || 2567
await server.listen(port)
console.log(`The street is open on port ${port}`)
