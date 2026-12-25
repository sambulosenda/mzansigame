/**
 * Draws public/opening, the pictures shown while the game loads, from the running game, so they match the opening's first moment.
 * Needs `npm run dev` in another window, and Playwright: npx -p playwright node pipeline/opening.mjs
 */
import { createRequire } from 'node:module'
import sharp from 'sharp'

const { chromium } = createRequire(import.meta.url)('playwright')
const GAME = process.env.GAME ?? 'http://localhost:5173/'
const SHAPES = {
  wide: { viewport: { width: 1800, height: 900 } },
  // Phones get their own look, so the picture is taken as one.
  tall: { viewport: { width: 540, height: 900 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1.5 },
}

const browser = await chromium.launch({ args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
await Promise.all(Object.entries(SHAPES).map(async ([name, shape]) => {
  // With less motion asked for, the glide stays at its start.
  const page = await (await browser.newContext({ ...shape, reducedMotion: 'reduce' })).newPage()
  await page.goto(`${GAME}?frames=9`)
  await page.waitForFunction(() => document.title === 'still', null, { timeout: 300000 })
  await page.addStyleTag({ content: '#root .z-40 { display: none !important } * { transition: none !important }' })
  await page.waitForTimeout(300)
  await sharp(await page.screenshot({ timeout: 60000 })).webp({ quality: name === 'tall' ? 72 : 76, effort: 6 }).toFile(`public/opening/${name}.webp`)
}))
await browser.close()
