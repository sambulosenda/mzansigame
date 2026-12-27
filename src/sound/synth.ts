/**
 * Every sound in the game, worked out from maths when it is first needed. Nothing is downloaded, and nothing is
 * borrowed: the tunes are written here. Pure functions, so they can be tested without a browser.
 */
export const RATE = 24000
type Wave = Float32Array<ArrayBuffer>
const TAU = Math.PI * 2

const blank = (seconds: number): Wave => new Float32Array(Math.round(seconds * RATE))
function dice(seed: number) {
  let s = seed >>> 0
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/** A filter that rings at one pitch. Low `q` is broad, high `q` is narrow. */
function filter() {
  let low = 0, band = 0
  return (x: number, hz: number, q: number) => {
    const f = 2 * Math.sin((Math.PI * Math.min(hz, RATE / 6.5)) / RATE)
    low += f * band
    const high = x - low - band / q
    band += f * high
    return { low, band: band / q, high }
  }
}

/** Scales the loudest point to `peak`. */
function level(w: Wave, peak: number): Wave {
  let top = 1e-9
  for (const v of w) top = Math.max(top, Math.abs(v))
  for (let i = 0; i < w.length; i++) w[i] *= peak / top
  return w
}
/** Blends the last `seconds` into the start, so the sound repeats without a click. `steady` suits a tone that lines up with itself. */
function loop(w: Wave, seconds: number, steady = false): Wave {
  const n = Math.round(seconds * RATE), out = w.slice(0, w.length - n)
  for (let i = 0; i < n; i++) { const k = i / n; out[i] = w[i] * (steady ? k : Math.sqrt(k)) + w[out.length + i] * (steady ? 1 - k : Math.sqrt(1 - k)) }
  return out
}
/** Rises over `a` seconds, then fades with time constant `d`. */
const pluck = (t: number, a: number, d: number) => (t < 0 ? 0 : t < a ? t / a : Math.exp(-(t - a) / d))
const saw = (phase: number) => 2 * (phase - Math.floor(phase)) - 1

/** The city further off: tyres, engines and air, with slow swells. */
function hum(): Wave {
  const w = blank(11), r = dice(1), f = filter(), g = filter()
  for (let i = 0; i < w.length; i++) {
    const t = i / RATE, x = r() * 2 - 1
    w[i] = f(x, 170 + 60 * Math.sin(t * 0.9), 0.6).low * (1 + 0.35 * Math.sin(t * 0.57)) * 2.2 + g(x, 900, 0.5).band * 0.1 * (1 + 0.6 * Math.sin(t * 1.3 + 1))
  }
  return level(loop(w, 2), 0.7)
}

/** The south-easter. */
function wind(): Wave {
  const w = blank(13), r = dice(2), f = filter(), g = filter()
  for (let i = 0; i < w.length; i++) {
    const t = i / RATE, x = r() * 2 - 1, gust = 0.5 + 0.3 * Math.sin(t * 0.8) + 0.2 * Math.sin(t * 2.1 + 2)
    w[i] = f(x, 260 + 420 * gust, 2.2).band * gust * gust + g(x, 700 + 700 * gust, 7).band * 0.35 * gust ** 3
  }
  return level(loop(w, 2), 0.7)
}

/** A tired minibus at idle. Played faster as the taxi speeds up. */
function engine(): Wave {
  const w = blank(2.4), f = filter(), r = dice(3)
  for (let i = 0; i < w.length; i++) {
    const t = i / RATE
    let x = 0
    // Whole numbers of turns in two seconds, so it loops cleanly.
    for (const [hz, a] of [[27, 0.9], [54, 1], [81, 0.5], [108, 0.55], [162, 0.3], [216, 0.22], [13.5, 0.4]]) x += Math.sin(TAU * hz * t + a * 7) * a
    x = Math.tanh(x * 0.9)
    w[i] = f(x + (r() - 0.5) * 0.35, 520, 0.7).low
  }
  const out = loop(w, 0.4, true), middle = out.reduce((a, b) => a + b, 0) / out.length
  return level(out.map((v) => v - middle), 0.7)
}

/** `beats` lists when each press starts and how long it lasts. */
function hooter(low: number, beats: [number, number][]): Wave {
  const w = blank(beats[beats.length - 1][0] + beats[beats.length - 1][1] + 0.15), f = filter()
  for (let i = 0; i < w.length; i++) {
    const t = i / RATE
    let on = 0
    for (const [from, long] of beats) on = Math.max(on, Math.min(1, Math.max(0, (t - from) / 0.012), Math.max(0, (from + long - t) / 0.03)))
    const x = saw(t * low) + saw(t * low * 1.255 + 0.3) * 0.9 + Math.sin(TAU * low * 4.02 * t) * 0.5
    w[i] = f(Math.tanh(x * 1.4) * on, 1750, 1.3).low
  }
  return level(w, 0.8)
}

/** Two fingers in the mouth: how a taxi's guard calls for passengers. */
function whistle(): Wave {
  const w = blank(0.95), r = dice(5), f = filter()
  let phase = 0
  for (let i = 0; i < w.length; i++) {
    const t = i / RATE, second = t > 0.34
    const hz = second ? 1900 + 1050 * Math.min(1, (t - 0.34) / 0.13) - 1250 * Math.max(0, (t - 0.56) / 0.3) : 1850 + 1000 * Math.min(1, t / 0.16)
    const on = second ? Math.min(1, (t - 0.34) / 0.02) * Math.max(0, Math.min(1, (0.88 - t) / 0.12)) : Math.min(1, t / 0.02) * Math.max(0, Math.min(1, (0.28 - t) / 0.04))
    phase += hz / RATE
    w[i] = (Math.sin(TAU * phase) + f(r() * 2 - 1, hz, 9).band * 0.8) * on
  }
  return level(w, 0.6)
}

/** Tyres locking on tar: a dry shriek that drops as the car slows. */
function skid(): Wave {
  const w = blank(0.75), r = dice(51), f = filter(), g = filter()
  let phase = 0
  for (let i = 0; i < w.length; i++) {
    const t = i / RATE, x = r() * 2 - 1, on = Math.min(1, t / 0.03) * Math.max(0, 1 - t / 0.72) ** 0.6
    phase += (1150 - 420 * t + 35 * Math.sin(TAU * 38 * t)) / RATE
    w[i] = ((saw(phase) * 0.35 + saw(phase * 1.49) * 0.2) * 0.8 + f(x, 1500 - 500 * t, 2.2).band * 1.3 + g(x, 420, 1).low * 0.4) * on
  }
  return level(w, 0.7)
}

/** Tyres sliding for as long as they slide: the same shriek held, with its end folded into its start so it can go round. */
function squeal(): Wave {
  const long = blank(1.7), w = blank(1.4), r = dice(53), f = filter(), g = filter(), fold = long.length - w.length
  let phase = 0
  for (let i = 0; i < long.length; i++) {
    const t = i / RATE, x = r() * 2 - 1
    phase += (900 + 45 * Math.sin(TAU * 5.1 * t) + 30 * Math.sin(TAU * 31 * t) + x * 40) / RATE
    long[i] = (saw(phase) * 0.22 + saw(phase * 1.49) * 0.14) * (0.8 + 0.2 * Math.sin(TAU * 8.3 * t)) + f(x, 1250, 2).band * 1.2 + g(x, 420, 1).low * 0.35
  }
  for (let i = 0; i < w.length; i++) { const k = Math.min(1, i / fold); w[i] = long[i] * Math.sqrt(k) + (i < fold ? long[w.length + i] * Math.sqrt(1 - k) : 0) }
  return level(w, 0.6)
}

/** A dull bump against a bumper, kept soft on purpose. */
function thud(): Wave {
  const w = blank(0.4), r = dice(52), f = filter()
  for (let i = 0; i < w.length; i++) { const t = i / RATE; w[i] = Math.sin(TAU * (95 - 90 * t) * t) * pluck(t, 0.004, 0.09) + f(r() * 2 - 1, 500, 0.8).low * pluck(t, 0.002, 0.04) * 0.7 }
  return level(w, 0.8)
}

/** The sliding door: a rumble along the rail and a slam. */
function slide(): Wave {
  const w = blank(1.1), r = dice(6), f = filter(), g = filter()
  for (let i = 0; i < w.length; i++) {
    const t = i / RATE, x = r() * 2 - 1, run = t < 0.62 ? 0.3 + 0.4 * t + 0.12 * Math.sin(TAU * 31 * t) : 0
    w[i] = f(x, 950, 1).band * run * 0.6 + (g(x, 240, 1.4).low * 1.6 + Math.sin(TAU * 74 * t)) * pluck(t - 0.62, 0.003, 0.07)
  }
  return level(w, 0.7)
}

/** The noon gun on Signal Hill, with the mountain sending it back. */
function gun(): Wave {
  const w = blank(6), r = dice(7), f = filter(), g = filter()
  const back: [number, number][] = [[0, 1], [0.62, 0.3], [1.15, 0.22], [1.9, 0.15], [2.8, 0.09]]
  for (let i = 0; i < w.length; i++) {
    const t = i / RATE, x = r() * 2 - 1
    let boom = 0, crack = 0
    for (const [at, a] of back) {
      const s = t - at, soft = 1 + at * 0.6
      if (s < 0) continue
      boom += a * pluck(s, 0.006 * soft * soft, 0.38 * soft)
      if (!at) crack = pluck(s, 0.002, 0.05)
    }
    w[i] = f(x, 140, 0.9).low * boom * 3 + Math.sin(TAU * (46 * t + 2.4 * (1 - Math.exp(-t * 9)))) * pluck(t, 0.004, 0.3) + g(x, 1100, 0.7).band * crack * 1.4
  }
  return level(w, 0.95)
}

/** One cry: pitch and loudness follow the points given, through a throat that rings at `throat`. */
function cries(seconds: number, seed: number, throat: [number, number][], rough: number, calls: { at: number; long: number; hz: number[]; loud: number }[]): Wave {
  const w = blank(seconds), r = dice(seed), rings = throat.map(() => filter())
  for (const c of calls) {
    let phase = 0
    const from = Math.round(c.at * RATE), n = Math.round(c.long * RATE)
    for (let i = 0; i < n && from + i < w.length; i++) {
      const k = i / n, p = k * (c.hz.length - 1), j = Math.min(c.hz.length - 2, Math.floor(p))
      phase += (c.hz[j] + (c.hz[j + 1] - c.hz[j]) * (p - j)) * (1 + (r() - 0.5) * rough) / RATE
      const x = (saw(phase) * 0.8 + (r() - 0.5) * rough * 2) * c.loud * Math.min(1, k * 9, (1 - k) * 4)
      rings.forEach((ring, m) => { w[from + i] += ring(x, throat[m][0], throat[m][1]).band })
    }
  }
  return level(w, 0.75)
}
/** Hadeda ibis: everyone's alarm clock. */
const hadeda = () => cries(2.3, 8, [[1150, 4], [2100, 5], [3200, 5]], 0.35, [
  { at: 0, long: 0.3, hz: [430, 560, 470], loud: 0.8 }, { at: 0.38, long: 0.3, hz: [450, 600, 480], loud: 0.95 },
  { at: 0.76, long: 0.42, hz: [470, 660, 500], loud: 1 }, { at: 1.22, long: 0.16, hz: [560, 520], loud: 0.7 }, { at: 1.42, long: 0.62, hz: [520, 590, 400, 340], loud: 0.95 },
])
/** Kelp gull, from the harbour. */
const gull = () => cries(2.9, 9, [[1500, 3], [2700, 4]], 0.12, [
  { at: 0, long: 0.55, hz: [700, 1080, 960, 720], loud: 1 },
  ...[0.7, 1.02, 1.33, 1.63, 1.93, 2.24].map((at, i) => ({ at, long: 0.24, hz: [820, 1020, 700], loud: 0.9 - i * 0.1 })),
])

/** Many people talking at once, near enough to hear the voices but not the words. */
function chatter(): Wave {
  const w = blank(13), r = dice(10)
  const vowels = [[730, 1090], [530, 1840], [300, 2300], [570, 840], [440, 1020], [640, 1190], [390, 1990]]
  for (let v = 0; v < 11; v++) {
    const a = filter(), b = filter(), c = filter(), woman = v % 2, base = woman ? 185 + r() * 45 : 100 + r() * 35, loud = 0.35 + r() * 0.65
    let t = r() * 1.5, phase = 0
    while (t < 12.6) {
      // A phrase, then a pause for someone else.
      const words = 4 + Math.floor(r() * 9), lift = r() > 0.7 ? 0.35 : -0.2
      for (let s = 0; s < words && t < 12.6; s++) {
        const long = 0.09 + r() * 0.13, [f1, f2] = vowels[Math.floor(r() * vowels.length)], stress = 0.5 + r() * 0.5, hiss = r() > 0.72, k0 = s / words
        const from = Math.round(t * RATE), n = Math.round(long * RATE), high = woman ? 1.15 : 1
        for (let i = 0; i < n && from + i < w.length; i++) {
          const k = i / n
          phase += (base * (1 + lift * k0 + 0.14 * stress * Math.sin(Math.PI * k))) / RATE
          const x = saw(phase) * 0.5 * Math.sin(Math.PI * Math.min(1, k * 1.15)) * stress
          w[from + i] += (a(x, f1 * high, 5).band + b(x, f2 * high, 8).band * 0.6 + (hiss && k < 0.35 ? c(r() - 0.5, 3300, 1.5).band * 0.35 : 0)) * loud
        }
        t += long + (r() > 0.8 ? 0.07 : 0.015)
      }
      t += 0.35 + r() * 2.1
    }
  }
  return level(loop(w, 1.2), 0.75)
}

const step = (seed: number): Wave => {
  const w = blank(0.16), r = dice(20 + seed), f = filter(), g = filter(), pitch = 0.85 + r() * 0.3
  for (let i = 0; i < w.length; i++) {
    const t = i / RATE, x = r() * 2 - 1
    w[i] = f(x, 330 * pitch, 1.2).low * pluck(t, 0.002, 0.018) * 1.4 + g(x, 1900 * pitch, 0.8).band * (pluck(t, 0.002, 0.007) * 0.5 + pluck(t - 0.045, 0.012, 0.016) * 0.28)
  }
  return level(w, 0.6)
}

function coins(): Wave {
  const w = blank(0.8), r = dice(30)
  for (const at of [0, 0.075, 0.13, 0.24]) {
    const base = 3100 + r() * 1300
    for (let i = Math.round(at * RATE); i < w.length; i++) { const t = i / RATE - at; w[i] += (Math.sin(TAU * base * t) + 0.7 * Math.sin(TAU * base * 1.53 * t) + 0.4 * Math.sin(TAU * base * 2.21 * t)) * pluck(t, 0.001, 0.07) }
  }
  return level(w, 0.5)
}
/** A note leaving your hand. */
function pay(): Wave {
  const w = blank(0.34), r = dice(31), f = filter()
  for (let i = 0; i < w.length; i++) { const t = i / RATE; w[i] = f(r() * 2 - 1, 2600 + 1400 * Math.sin(t * 30), 1).band * (pluck(t, 0.02, 0.05) + pluck(t - 0.15, 0.02, 0.05) * 0.8) }
  return level(w, 0.4)
}
/** A plate set down on a table, and a fork beside it. */
function plate(): Wave {
  const w = blank(0.7), r = dice(33)
  for (const [at, base, loud] of [[0, 1850, 1], [0.05, 2350, 0.5], [0.21, 4100, 0.35]])
    for (let i = Math.round(at * RATE); i < w.length; i++) { const t = i / RATE - at; w[i] += loud * ((Math.sin(TAU * base * t) + 0.6 * Math.sin(TAU * base * 2.71 * t)) * pluck(t, 0.001, 0.05) + (r() * 2 - 1) * 0.5 * pluck(t, 0.001, 0.008)) }
  return level(w, 0.45)
}
function door(): Wave {
  const w = blank(0.6), r = dice(32), f = filter(), g = filter()
  for (let i = 0; i < w.length; i++) {
    const t = i / RATE, x = r() * 2 - 1
    w[i] = g(x, 2400, 3).band * (pluck(t, 0.001, 0.012) + pluck(t - 0.07, 0.001, 0.01)) * 0.7 + (f(x, 190, 1.5).low * 2 + Math.sin(TAU * 88 * t) * 0.6) * pluck(t - 0.22, 0.003, 0.06)
  }
  return level(w, 0.6)
}

const note = (n: number) => 440 * 2 ** ((n - 69) / 12)

/** Mixes a tune of `bars` bars. Notes past the end wrap to the start, so it repeats without a seam. */
function band(bpm: number, bars: number) {
  const beat = 60 / bpm, w = blank(beat * 4 * bars), r = dice(40)
  /** Adds a sound at `at` beats that lasts `long` seconds. */
  const add = (at: number, long: number, play: (t: number) => number) => {
    const from = Math.round(at * beat * RATE)
    for (let i = 0; i < long * RATE; i++) w[(from + i) % w.length] += play(i / RATE)
  }
  return {
    w, beat,
    kick: (at: number, a = 1) => add(at, 0.35, (t) => a * Math.sin(TAU * (48 * t + 3.2 * (1 - Math.exp(-t * 28)))) * pluck(t, 0.002, 0.11)),
    shaker: (at: number, a: number) => { const f = filter(); add(at, 0.08, (t) => a * f(r() * 2 - 1, 3600, 0.8).high * pluck(t, 0.012, 0.018)) },
    clap: (at: number, a: number) => { const f = filter(); add(at, 0.2, (t) => a * f(r() * 2 - 1, 1500, 1.4).band * (pluck(t, 0.001, 0.008) + pluck(t - 0.012, 0.001, 0.008) + pluck(t - 0.024, 0.001, 0.05))) },
    /** A hand drum: `open` rings, otherwise it is slapped. */
    drum: (at: number, hz: number, a: number, open: boolean) => { const f = filter(); add(at, 0.3, (t) => a * (Math.sin(TAU * hz * (t + 0.012 * (1 - Math.exp(-t * 40)))) * pluck(t, 0.001, open ? 0.09 : 0.03) + f(r() * 2 - 1, 1700, 1).band * pluck(t, 0.001, 0.012) * (open ? 0.3 : 0.9))) },
    /** Woody bass drum tuned to a note, the heart of amapiano. */
    log: (at: number, n: number, a: number, long = 0.28) => add(at, long * 3, (t) => { const h = note(n); return a * Math.tanh(2.2 * Math.sin(TAU * (h * t + 0.35 * (1 - Math.exp(-t * 45))))) * pluck(t, 0.003, long * 0.55) }),
    bass: (at: number, n: number, a: number, long = 0.3) => { const f = filter(); add(at, long * 2, (t) => a * f(saw(note(n) * t), 380, 0.9).low * pluck(t, 0.006, long * 0.5)) },
    mallet: (at: number, n: number, a: number) => add(at, 0.8, (t) => { const h = note(n); return a * (Math.sin(TAU * h * t) * pluck(t, 0.002, 0.16) + 0.35 * Math.sin(TAU * h * 3.93 * t) * pluck(t, 0.001, 0.035)) }),
    string: (at: number, n: number, a: number) => { const f = filter(); add(at, 0.5, (t) => a * f(saw(note(n) * t) + saw(note(n) * 1.003 * t), 700 + 2600 * Math.exp(-t * 16), 1.2).low * pluck(t, 0.001, 0.1)) },
    keys: (at: number, ns: number[], a: number, long: number) => add(at, long * 1.4, (t) => { let x = 0; for (const n of ns) x += Math.sin(TAU * note(n) * t + 0.7 * Math.sin(TAU * note(n) * 2 * t) * Math.exp(-t * 5)); return (a * x * pluck(t, 0.012, long * 0.6)) / ns.length }),
  }
}

/** Amapiano: shakers, soft chords and a log drum that leaves room. */
function piano(): Wave {
  const b = band(112, 4), chords = [[57, 60, 64, 67], [53, 57, 60, 64], [50, 57, 60, 65], [52, 56, 59, 62]], roots = [33, 29, 38, 28]
  for (let bar = 0; bar < 4; bar++) {
    const o = bar * 4, n = roots[bar] + (roots[bar] < 31 ? 12 : 0)
    for (let i = 0; i < 4; i++) b.kick(o + i, i % 2 ? 0.55 : 0.75)
    for (let i = 0; i < 16; i++) b.shaker(o + i / 4, i % 4 === 2 ? 0.24 : 0.11)
    b.clap(o + 1.75, 0.3); b.clap(o + 3, 0.4)
    b.keys(o + 0.5, chords[bar], 0.55, 0.5); b.keys(o + 2.25, chords[bar], 0.42, 0.6)
    for (const [at, up, a] of bar % 2 ? [[0.75, 0, 0.6], [1.5, 0, 0.5], [2.5, 7, 0.55], [2.75, 5, 0.5], [3.25, 0, 0.65], [3.75, 3, 0.45]] : [[0.75, 0, 0.6], [1.5, 0, 0.5], [2.75, 0, 0.65], [3.5, 7, 0.45]]) b.log(o + at, n + up, a)
  }
  return level(b.w, 0.8)
}
/** Goema: the carnival beat of the Cape, with a banjo on top. */
function goema(): Wave {
  const b = band(126, 4), chords = [[55, 59, 62], [60, 64, 67], [62, 66, 69], [55, 59, 62]], roots = [43, 48, 50, 43], tune = [[74, 71, 74, 76, 74], [76, 72, 76, 79, 76], [78, 74, 81, 78, 74], [74, 71, 67, 71, 67]]
  for (let bar = 0; bar < 4; bar++) {
    const o = bar * 4
    for (const h of [0, 2]) {
      b.drum(o + h, 92, 0.95, true); b.drum(o + h + 0.75, 150, 0.6, false); b.drum(o + h + 1, 150, 0.4, false); b.drum(o + h + 1.5, 118, 0.85, true)
      for (const s of [0.5, 1, 1.5]) for (const n of chords[bar]) b.string(o + h + s, n + 12, 0.1)
    }
    for (let i = 0; i < 8; i++) b.shaker(o + i / 2, i % 2 ? 0.22 : 0.12)
    b.bass(o, roots[bar], 0.7); b.bass(o + 1.5, roots[bar] + 7, 0.5); b.bass(o + 2, roots[bar], 0.6); b.bass(o + 3.5, roots[bar] - 5, 0.5)
    ;[0, 0.75, 1.5, 2.5, 3].forEach((at, i) => b.string(o + at, tune[bar][i], 0.36))
  }
  return level(b.w, 0.8)
}
/** Marimba over a slow, heavy kwaito beat. */
function marimba(): Wave {
  const b = band(102, 4), chords = [[60, 64, 67, 72], [65, 69, 72, 77], [67, 71, 74, 79], [60, 64, 67, 72]], roots = [36, 41, 43, 36], order = [0, 2, 1, 3, 2, 1, 3, 2]
  for (let bar = 0; bar < 4; bar++) {
    const o = bar * 4
    for (let i = 0; i < 4; i++) b.kick(o + i, 0.8)
    b.clap(o + 1, 0.4); b.clap(o + 3, 0.4)
    for (let i = 0; i < 8; i++) { b.shaker(o + i / 2 + 0.25, 0.15); b.mallet(o + i / 2, chords[bar][order[i]], i % 3 ? 0.34 : 0.5) }
    b.mallet(o + 1.75, chords[bar][3] + 7, 0.3); b.mallet(o + 3.75, chords[bar][2] + 12, 0.3)
    for (const [at, up] of [[0, 0], [0.75, 0], [1.5, 7], [2.5, 0], [3.25, 5]]) b.bass(o + at, roots[bar] + up, 0.75)
  }
  return level(b.w, 0.8)
}

/** The steam wand of a coffee machine. */
function steam(): Wave {
  const w = blank(3), r = dice(31), f = filter(), g = filter()
  for (let i = 0; i < w.length; i++) { const t = i / RATE, x = r() * 2 - 1; w[i] = f(x, 3400 + 300 * Math.sin(TAU * t * 3), 0.7).high * 0.7 + g(x, 1300 + 500 * Math.sin(TAU * 0.4 * t), 5).band * (0.5 + 0.2 * Math.sin(TAU * t * 17)) }
  return level(loop(w, 0.5), 0.7)
}

/** Waves: a low roar further out, and every few seconds one that breaks, rushes up and drains back through the stones. */
function surf(): Wave {
  const w = blank(17), r = dice(41), f = filter(), g = filter(), h = filter()
  const breaks: [number, number][] = [[1.2, 0.8], [6.1, 1], [10.4, 0.65], [14.2, 0.9]]
  for (let i = 0; i < w.length; i++) {
    const t = i / RATE, x = r() * 2 - 1
    let fall = 0, wash = 0
    for (const [at, loud] of breaks) { fall += pluck(t - at, 0.5, 1) * loud; wash += pluck(t - at - 0.7, 0.9, 1.5) * loud }
    w[i] = f(x, 240, 0.6).low * (0.7 + 0.3 * Math.sin(t * 0.7)) + g(x, 420 + 500 * fall, 0.7).band * fall * 0.9 + h(x, 2600 + 900 * Math.sin(t * 0.9), 0.6).band * wash * 0.3
  }
  return level(loop(w, 2), 0.8)
}

/** Something hollow knocked about: how it rings, how long for, and how much of it is a dull bump. */
function knock(tones: number[], ring: number, dull: number, seed: number, rattle = 0): Wave {
  const w = blank(0.45), r = dice(seed), f = filter()
  for (let i = 0; i < w.length; i++) {
    const t = i / RATE, x = r() * 2 - 1
    let v = f(x, 420, 0.9).low * pluck(t, 0.002, 0.035) * dull + x * pluck(t, 0.001, 0.006) * 0.4
    tones.forEach((hz, n) => { v += Math.sin(TAU * hz * t + n) * pluck(t, 0.001, ring / (1 + n * 0.6)) * (0.8 / (n + 1)) })
    for (let n = 1; n <= rattle; n++) v += x * pluck(t - n * 0.055 - n * n * 0.006, 0.001, 0.007) * (0.35 / n)
    w[i] = v
  }
  return level(w, 0.7)
}
/** Feet or a ball going into the sea. */
function splash(): Wave {
  const w = blank(0.9), r = dice(57), f = filter(), g = filter()
  for (let i = 0; i < w.length; i++) { const t = i / RATE, x = r() * 2 - 1; w[i] = f(x, 700 + 900 * Math.exp(-t * 7), 0.8).band * pluck(t, 0.012, 0.11) + g(x, 3200, 0.7).band * pluck(t - 0.05, 0.05, 0.2) * 0.45 }
  return level(w, 0.6)
}

export const SOUNDS = {
  crate: () => knock([310, 505, 790, 1240], 0.035, 1.1, 53, 3), carton: () => knock([140, 235], 0.03, 1.8, 54), bin: () => knock([92, 171, 263, 415], 0.1, 1.6, 55, 2),
  ball: () => knock([165, 330], 0.05, 1.3, 56), can: () => knock([1730, 2890, 4310], 0.045, 0.2, 58, 4), splash,
  surf,
  steam,
  /** Talk in a room rather than in the street. */
  diners: chatter,
  hum, wind, engine, whistle, slide, skid, squeal, thud, gun, hadeda, gull, chatter, coins, pay, plate, door, piano, goema, marimba,
  toot: () => hooter(392, [[0, 0.1], [0.19, 0.17]]), hoot: () => hooter(370, [[0, 0.55], [0.7, 0.9]]),
  /** One round of a parked car's alarm. */
  alarm: () => hooter(455, [[0, 0.3], [0.7, 0.3]]),
  step0: () => step(0), step1: () => step(1), step2: () => step(2), step3: () => step(3),
}
export type SoundName = keyof typeof SOUNDS
