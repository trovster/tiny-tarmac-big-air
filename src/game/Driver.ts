import { BIKE, GROUND } from './Bike.ts'
import type { Bike, Drive } from './Bike.ts'
import { clamp, wrap } from './Track.ts'
import type { RacingLine, Track } from './Track.ts'

const WIDE = BIKE.halfWidth * 2, LONG = BIKE.halfLength * 2
/** How the rivals ride: how far ahead they aim (m, and s), how sharply they steer, and how much of the grip and brakes they plan on. */
const STYLE = { reach: 3.8, look: 0.2, gain: 3.4, grip: 0.92, brakes: 0.6 }

/** Off the lip at `v`, where it comes down (m round) and how hard (m/s into the ground). */
export function flight(track: Track, lip: number, v: number) {
  const slope = (track.height(lip - 0.01) - track.height(lip - 0.31)) / 0.3
  let vy = v * slope, h = track.height(lip - 0.01), s = lip
  for (let t = 0; t < 5; t += 1 / 120) {
    vy -= BIKE.gravity / 120; h += vy / 120; s += v / 120
    if (t > 0.05 && h <= track.height(s)) break
  }
  const g = track.slope(s)
  return { to: s, hit: (v * g - vy) * Math.cos(Math.atan(g)) }
}

/** The way round, and the fastest a bike should go at each point of it, so that there's always room to brake, and jumps end where they're meant to. */
export class Route {
  readonly line: RacingLine
  readonly limits: Float32Array
  /** `pace` multiplies its speed in the corners. */
  constructor(bike: Bike, line: RacingLine, pace = 1) {
    const { track } = line, { step } = track, n = line.curve.length, on = Array.from({ length: n }, (_, i) => track.surface(i * step, line.offset[i])), air = new Uint8Array(n)
    this.line = line
    const limits = this.limits = line.curve.map((k, i) => Math.min(90, pace * Math.sqrt(bike.hold(on[i]) * STYLE.grip / Math.max(k, 1e-4))))
    const brake = () => { for (let i = 2 * n - 1; i >= 0; i--) limits[i % n] = Math.min(limits[i % n], Math.sqrt(limits[(i + 1) % n] ** 2 + (air[i % n] ? 0 : 2 * BIKE.braking * (0.35 + 0.65 * GROUND[on[i % n]].grip) * STYLE.brakes * step))) }
    brake()
    // Round it once at full power, to find how fast it can get to each jump, then take that jump as fast as lands well.
    for (const m of track.mounds) {
      if (m.kind === 'whoops' || m.kind === 'rollers') continue
      let v = 0
      for (let s = m.lip - track.length; s < m.lip; s += step) { const i = track.index(s); v = Math.min(limits[i], Math.sqrt(v * v + 2 * step * (bike.push(v, bike.top * GROUND[on[i]].top) - 9 * track.slope(s)))) }
      let best = 9, least = Infinity
      for (let u = 9; u <= Math.max(9, v); u += 0.25) { const { hit } = flight(track, m.lip, u); if (hit < 4 * bike.def.land || hit < least - 0.3) { least = Math.min(least, hit); best = u } }
      const { to } = flight(track, m.lip, best)
      for (let s = m.lip - 1.5; s < m.lip + 1; s += step) { const i = track.index(s); limits[i] = Math.min(limits[i], best - 0.4) }
      for (let s = m.lip; s < to + 2; s += step) air[track.index(s)] = 1 // there's no braking up there
      brake()
    }
  }
}

/** Rides one bike round the racing line: brakes for corners and jumps, pulls out to pass, points the wheels at the landing, and spends its boost on the straights. */
export class Driver {
  readonly bike: Bike
  private way: Route
  /** 0 keeps out of the way, 1 doesn't move over for anyone. */
  nerve = 0.5
  private aside = 0
  /** Whether this jump is one for showing off on. */
  private show = false
  private jumps = 0

  constructor(bike: Bike, line: RacingLine, pace?: number) { this.bike = bike; this.way = new Route(bike, line, pace) }

  /** In the air: matches the bike to the ground it's going to meet, with a trick on the way if there's time. */
  private float(): Partial<Drive> {
    const { bike } = this, { track } = bike
    let t = 0, h = bike.h, vy = bike.vy
    while (t < 3 && h > track.height(bike.s + bike.v * t)) { t += 0.04; vy -= BIKE.gravity * 0.04; h += vy * 0.04 }
    const want = Math.atan(track.slope(bike.s + bike.v * t)), off = bike.pitch - want
    if (bike.air < 0.06) this.show = ++this.jumps % 3 === 0 && t > 1
    return { throttle: off < -0.08 ? 1 : 0, brake: off > 0.08 ? 1 : 0, boost: 0, hop: this.show && bike.air > 0.12 && t > 0.42 ? 1 : 0 }
  }

  drive(dt: number, others: readonly Bike[]): Drive {
    const { bike } = this, { track, offset } = this.way.line, { limits } = this.way, aim = bike.s + STYLE.reach + Math.max(0, bike.v) * STYLE.look, half = track.at(aim).half - 0.5, room = half - BIKE.halfWidth
    const want = clamp(offset[track.index(aim)], -half, half), here = limits[track.index(bike.s)]
    let limit = here, shift = 0
    const near = others.flatMap(o => o === bike || o.down ? [] : [{ v: o.v, d: o.d, gap: track.gap(bike.s, o.s) }])
    // Pull out to pass a slower bike ahead, or sit behind it if there's no room.
    for (const o of near) {
      if (o.gap <= 0 || o.gap > 9 + Math.max(0, bike.v - o.v) * 1.4 || o.v > bike.v + 2) continue
      if (Math.abs(o.d - (want + shift)) < WIDE + 0.35) {
        const side = o.d > 1 ? -1 : o.d < -1 ? 1 : bike.d >= o.d ? 1 : -1
        shift = clamp(o.d + side * (WIDE + 0.6), -room, room) - want
      }
      if (o.gap < LONG + 1.2 && Math.abs(o.d - bike.d) < WIDE - 0.2) limit = Math.min(limit, Math.max(4, o.v * (0.96 + this.nerve * 0.05)))
    }
    this.aside += clamp(shift - this.aside, -7 * dt, 7 * dt)
    let target = clamp(want + this.aside, -half, half)
    // Leave room for a bike alongside: a polite rider a lot, and a rude one a coat of paint.
    const space = WIDE + 0.6 - this.nerve * 0.5
    for (const o of near) if (Math.abs(o.gap) < LONG + 0.4) target = o.d > bike.d ? Math.min(target, o.d - space) : Math.max(target, o.d + space)
    target = clamp(target, -half, half)

    const p = track.beside(aim, target), slip = wrap(bike.yaw - bike.way)
    const turn = wrap(Math.atan2(p.x - bike.x, p.z - bike.z) - bike.yaw + slip * 0.5) // steer for where the bike is going, as well as where it points
    const over = bike.v - limit
    let slowest = 90
    for (let d = 0; d < 14 + bike.v * 0.9; d += 3) slowest = Math.min(slowest, limits[track.index(bike.s + d)])
    const boost = slowest > bike.v + 3 && over < -2 && Math.abs(turn) < 0.12 && bike.v > 12 && (bike.boosting ? bike.charge > 0 : bike.charge > 0.7 - this.nerve * 0.45) ? 1 : 0
    const ride: Drive = { steer: clamp(-turn * STYLE.gain, -1, 1), throttle: over < 0 ? clamp(0.35 - over * 0.5, 0, 1) : 0, brake: over > 1.2 ? clamp(over * 0.22, 0.15, 1) : 0, boost, hop: 0 }
    return bike.flying ? { ...ride, steer: 0, ...this.float() } : ride
  }
}
