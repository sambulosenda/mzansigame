/** What "Test my phone" makes of the frames it timed, and the message a tester can choose to send. */

/** Frames longer than this, in milliseconds, are seen as a hitch. */
const HITCH = 50
export type Result = { fps: number; /** Share of the time spent waiting on frames that came too late. */ late: number; /** The longest wait, in milliseconds. */ longest: number; verdict: 'Smooth' | 'Okay' | 'Stutters' }

/** `frames` is how long each one took, in milliseconds. */
export function judge(frames: number[]): Result {
  const all = frames.reduce((a, b) => a + b, 0), fps = all ? (frames.length * 1000) / all : 0
  const late = all ? frames.reduce((a, b) => a + (b > HITCH ? b : 0), 0) / all : 1
  return { fps: Math.round(fps), late, longest: Math.round(frames.reduce((a, b) => Math.max(a, b), 0)), verdict: fps >= 45 && late < 0.04 ? 'Smooth' : fps >= 25 && late < 0.2 ? 'Okay' : 'Stutters' }
}

/** The browser and system in plain words. The order matters: most browsers also claim to be Chrome or Safari. */
export function browserOf(ua: string, touchMac = false) {
  const names: [RegExp, string][] = [
    [/(?:FBAN|FBAV)\/?/, 'Facebook app'], [/Instagram/, 'Instagram app'], [/SamsungBrowser\/(\d+)/, 'Samsung Internet'], [/(?:OPR|OPX|OPT)\/(\d+)/, 'Opera'], [/(?:Edg|EdgA|EdgiOS)\/(\d+)/, 'Edge'],
    [/(?:Firefox|FxiOS)\/(\d+)/, 'Firefox'], [/(?:Chrome|CriOS)\/(\d+)/, 'Chrome'], [/Version\/(\d+).*Safari/, 'Safari'],
  ]
  const [match, name] = names.map(([is, n]) => [is.exec(ua), n] as const).find(([m]) => m) ?? [null, 'Unknown browser']
  const system = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (touchMac && /Macintosh/.test(ua)) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : ''
  return `${name}${match?.[1] ? ` ${match[1]}` : ''}${system && ` on ${system}`}`
}

export type Device = { wide: number; high: number; /** Screen dots to each point, and how many of them the game draws. */ dots: number; drawn: number; browser: string }
export type Answers = { feels: string; broke: string; what: string; again: string }

export const seconds = (ms: number) => `${(ms / 1000).toFixed(ms < 1000 ? 2 : 1)} seconds`
const round = (n: number) => String(Math.round(n * 100) / 100)

/** Only what is on the screen: nothing else is measured, kept or sent. */
export function message(r: Result, d: Device, a: Answers) {
  const what = a.what.trim()
  return [
    'Cape Town game: phone test',
    `Result: ${r.verdict}, ${r.fps} frames a second`,
    `Longest pause: ${seconds(r.longest)}`,
    `Screen: ${d.wide} x ${d.high}, sharpness ${round(d.drawn)} of ${round(d.dots)}`,
    `Browser: ${d.browser}`,
    ...(a.feels ? [`Feels like Cape Town: ${a.feels}`] : []),
    ...(a.broke || what ? [`Something broke: ${a.broke === 'Yes' || !a.broke ? what || 'Yes' : a.broke}`] : []),
    ...(a.again ? [`Would play again tomorrow: ${a.again}`] : []),
  ].join('\n')
}
