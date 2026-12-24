import { describe, expect, it } from 'vitest'
import { strideLength } from '../src/city/gait'
import { POSED, REST, WALKS, moved, pose } from '../src/city/skeleton'
import type { Doing } from '../src/city/skeleton'
import './people'

const standing: Doing = { rest: 'wait0', time: 0, walk: 0, phase: 0, swing: 0, speed: 1.4 }
const posed = (patch: Partial<Doing>) => { const out = new Float32Array(POSED); pose(out, { ...standing, ...patch }); return out }
const joint = (body: Float32Array, b: number) => moved(body, b, REST[b])
const RESTS = ['wait0', 'wait1', 'wait2', 'wait3', 'wait4', 'talk0', 'talk1', 'talk2', 'pay', 'serve', 'stir', 'drum']

describe('people move like the people who were recorded', () => {
  it('keeps a foot still on the ground while it carries weight, at every pace', () => {
    for (let walk = 0; walk < WALKS; walk++) for (const speed of [0.8, 1.2, 1.5, 1.7]) {
      // The middle of the left foot's time on the ground, when it is flat.
      const whole = strideLength(speed), at = Array.from({ length: 9 }, (_, i) => { const u = 0.16 + i * 0.02; return joint(posed({ walk, speed, swing: 1, phase: u * Math.PI * 2 }), 12)[0] + u * whole })
      expect(Math.max(...at) - Math.min(...at), `walk ${walk} at ${speed}`).toBeLessThan(0.07)
    }
  })

  it('never puts a foot through the ground or floats off it', () => {
    for (const rest of RESTS) for (let time = 0; time < 12; time += 0.5) {
      const body = posed({ rest, time }), low = Math.min(joint(body, 12)[1], joint(body, 15)[1])
      expect(low, rest).toBeGreaterThan(0.06)
      expect(low, rest).toBeLessThan(0.16)
    }
    for (let walk = 0; walk < WALKS; walk++) for (let i = 0; i < 40; i++) {
      const body = posed({ walk, swing: 1, phase: i * 0.157 }), low = Math.min(joint(body, 12)[1], joint(body, 15)[1])
      expect(low, `walk ${walk}`).toBeGreaterThan(0.07)
      expect(low, `walk ${walk}`).toBeLessThan(0.21)
    }
  })

  it('goes round without a jump, and changes from one thing to another without one', () => {
    const hop = (a: Float32Array, b: Float32Array) => Math.max(...REST.map((_, i) => { const p = joint(a, i), q = joint(b, i); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) }))
    for (const rest of [...RESTS, 'sit', 'ride', 'eat', 'chat']) for (let time = 0; time < 20; time += 1 / 30) expect(hop(posed({ rest, time }), posed({ rest, time: time + 1 / 30 })), `${rest} at ${time.toFixed(1)}`).toBeLessThan(0.2)
    for (let walk = 0; walk < WALKS; walk++) expect(hop(posed({ walk, swing: 1, phase: Math.PI * 2 - 0.02 }), posed({ walk, swing: 1, phase: 0.02 }))).toBeLessThan(0.05)
    expect(hop(posed({ was: 'talk0', fade: 0 }), posed({ rest: 'talk0' }))).toBeLessThan(0.001)
  })

  it('stands people upright, facing forwards, and sits them on the chair', () => {
    for (const rest of RESTS) {
      let ahead = 0
      for (let time = 0; time < 12; time += 0.5) {
        const body = posed({ rest, time }), head = moved(body, 3, [0, 1.6, 0])
        expect(head[1], rest).toBeGreaterThan(1.4)
        ahead += (moved(body, 3, [0.2, 1.6, 0])[0] - head[0]) / 24
      }
      // They look about, but on the whole forwards.
      expect(ahead, rest).toBeGreaterThan(0.1)
    }
    for (const rest of ['sit', 'eat', 'chat', 'ride']) for (let time = 0; time < 12; time++) expect(Math.abs(joint(posed({ rest, time }), 0)[1] - 0.52)).toBeLessThan(0.07)
  })

  it('keeps hands and elbows out of the table', () => {
    for (const rest of ['eat', 'chat']) for (let time = 0; time < 17; time += 0.25) for (const b of [5, 6, 8, 9]) {
      const [x, y] = joint(posed({ rest, time }), b)
      if (x > 0.38) expect(y, `${rest} at ${time}`).toBeGreaterThan(0.72)
    }
  })
})
