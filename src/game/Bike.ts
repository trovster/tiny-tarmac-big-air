import { clamp, VERGE, wrap } from './Track.ts'
import type { Track } from './Track.ts'
import type { Ground } from './Tracks.ts'

/** `hop` crouches on the ground and jumps when it's let go. In the air it's for showing off. */
export interface Drive { steer: number; throttle: number; brake: number; boost: number; hop: number }
export const COAST: Drive = { steer: 0, throttle: 0, brake: 0, boost: 0, hop: 0 }

/** What every bike shares. Oversized for the track, like everything in Tiny Tarmac. Angles are in radians. */
export const BIKE = {
  halfWidth: 0.6, halfLength: 1.5,
  top: 31, // m/s
  accel: 17, // m/s² from rest, falling to nothing at top speed
  braking: 27, reverse: 6,
  corner: 19, // the most the tyres turn the bike (m/s²)
  berm: 0.45, // and how much more they do at the top of a berm, as a share of that
  steer: 3.1, // the most the nose turns (rad/s)
  gravity: 18,
  /** Boost: more push and more speed. A full gauge lasts `lasts` seconds. Good landings fill it by the second in the air, and tricks by the second they're held. */
  boost: { push: 13, top: 1.18, lasts: 2, air: 0.3, trick: 0.45 },
  /** Seconds to crouch right down, and how fast that jumps (m/s). */
  hop: { wind: 0.4, jump: 5 },
  /** In the air: where the nose goes with the power on, on the brakes, and with neither, as a share of the way it's falling. And how quickly (rad/s). */
  air: { drive: 0.3, brake: -0.62, coast: 0.7, turn: 2.5 },
  /** Landing: how hard is too hard (m/s into the ground), how far from level with it is neat, and how far is over the handlebars or off the back. */
  land: { soft: 7.2, clean: 0.27, nose: -0.78, tail: 1.2 },
  /** Seconds in the dirt after a crash. */
  down: 1.5,
}
/** What each surface does: the grip and top speed it leaves, how far out the tail can hang (rad), how keenly the nose turns, and how quickly it covers the bike in mud. */
export const GROUND: Record<Ground, { grip: number; top: number; drag: number; loose: number; turn: number; dirty: number }> = {
  dirt: { grip: 1, top: 1, drag: 9, loose: 0.55, turn: 1.6, dirty: 0.012 },
  sand: { grip: 0.92, top: 0.95, drag: 10, loose: 0.68, turn: 1.65, dirty: 0.006 },
  mud: { grip: 0.8, top: 0.7, drag: 15, loose: 0.7, turn: 1.7, dirty: 0.45 },
  water: { grip: 0.8, top: 0.62, drag: 20, loose: 0.55, turn: 1.5, dirty: -1.6 },
}
export type Model = 'pogo' | 'skylark' | 'biscuit' | 'walrus'
/** `land` is how hard it can come down. */
export interface BikeDef { id: Model; name: string; note: string; colour: number; number: number; top: number; accel: number; corner: number; land: number }
/** A little better at one thing each, as a share of the standard bike. */
export const BIKES: BikeDef[] = [
  { id: 'pogo', name: 'Pogo', note: 'Up, down, up, down. Loves it', colour: 0x3f7fd0, number: 22, top: 1, accel: 1, corner: 1, land: 1 },
  { id: 'skylark', name: 'Skylark', note: 'Older than some of the hills', colour: 0xd8352c, number: 7, top: 0.98, accel: 0.97, corner: 1.08, land: 0.94 },
  { id: 'biscuit', name: 'Biscuit', note: 'Far too small. Do not tell her', colour: 0xffc23d, number: 50, top: 0.975, accel: 1.14, corner: 1.04, land: 0.9 },
  { id: 'walrus', name: 'Walrus', note: 'Big, fast, and lands like one', colour: 0x37b78c, number: 45, top: 1.04, accel: 0.97, corner: 0.97, land: 1.25 },
]

/** What the garage has in stock. Each bike comes in one of these. */
export const PAINTS: [name: string, colour: number][] = [
  ['Big sky', 0x3f7fd0], ['Post box', 0xd8352c], ['Marmalade', 0xf08a2c], ['Custard', 0xffc23d],
  ['Pistachio', 0x37b78c], ['Lime', 0x9fd13f], ['Bubblegum', 0xf27fb2], ['Plum', 0x8d5bd1],
]
/** The ways of showing off, in the order they come round. */
export const TRICKS = ['Superman', 'No hands', 'Heel clicker', 'Can-can'] as const

/** What somebody did between leaving the ground and meeting it again: seconds, metres along and up, how hard it landed (m/s), and seconds of trick. */
export interface Jump { air: number; far: number; high: number; hit: number; off: number; trick: number; name: typeof TRICKS[number]; clean: boolean; crashed: boolean }

/**
 * An arcade motocross bike. On the ground it has a speed, a way it is going and a way it is pointing: the tyres pull the first of those
 * round to the second, but only so hard. In the air only the pitch is up to the rider, and the wheels should match the ground when it arrives.
 */
export class Bike {
  readonly track: Track
  readonly def: BikeDef
  x = 0; z = 0
  /** Where the nose points, and which way the bike is going. They differ in a slide. */
  yaw = 0; way = 0
  v = 0
  /** Height of the wheels (m), how fast that is changing, and how far off the ground that is. `y` has the berm in it as well. */
  h = 0; vy = 0; off = 0; y = 0
  /** Seconds since it left the ground, or 0. */
  air = 0
  /** Nose up, from level. */
  pitch = 0
  /** How far down the rider is crouching, and how far into a trick, 0 to 1. */
  crouch = 0; stunt = 0
  /** Which of TRICKS. */
  trick = 0
  /** Seconds left lying in the dirt, or 0. */
  down = 0
  /** On the track: how far round (m) and how far right of the middle (m). */
  s = 0; d = 0
  /** Angle from the track's direction. */
  angle = 0
  curve = 0
  /** Half the width of the track here (m), and how far up a berm the bike is, 0 to 1. */
  half = 0; berm = 0
  steer = 0; throttle = 0
  braking = false; boosting = false
  /** The boost, 0 to 1. */
  charge = 0
  /** How hard the tyres are sliding, 0 to 1. */
  slide = 0
  /** Between the track and the bales. */
  wide = false
  on: Ground = 'dirt'
  /** How covered in mud it is, 0 to 1. */
  mud = 0
  /** Hardest knock since the game last read it (m/s). */
  hit = 0
  /** The last jump, until the race reads it. */
  jump?: Jump
  /** Share of the standard power: how rivals are made slower. */
  power = 1
  private from = 0; private peak = 0; private held = 0
  /** Whether the hop button has been let go since it left the ground: holding it off the end of a ramp isn't asking for a trick. */
  private fresh = false

  constructor(track: Track, def: BikeDef) { this.track = track; this.def = def }

  reset(s: number, d: number) {
    const p = this.track.beside(s, d)
    Object.assign(this, { x: p.x, z: p.z, yaw: p.yaw, way: p.yaw, v: 0, vy: 0, off: 0, air: 0, crouch: 0, stunt: 0, down: 0, steer: 0, throttle: 0, slide: 0, hit: 0, wide: false, braking: false, boosting: false, jump: undefined, s: this.track.lap(s) })
    this.settle(); this.h = this.track.height(this.s); this.pitch = Math.atan(this.track.slope(this.s)); this.rise()
  }
  get flying() { return this.air > 0.04 }
  get top() { return BIKE.top * this.def.top * this.power }
  /** How hard the engine pushes at a speed (m/s²). */
  push(v: number, top: number) { return BIKE.accel * this.def.accel * (0.55 + 0.45 * this.power) * Math.max(0, 1 - (Math.max(0, v) / top) ** 2) * 1.3 }
  /** The most it can turn (m/s²) on a surface. */
  hold(on: Ground) { return BIKE.corner * this.def.corner * GROUND[on].grip * this.track.def.grip }
  /** How much of the bike reaches out sideways across the track (m). */
  private get reach() { return Math.abs(Math.cos(this.angle)) * BIKE.halfWidth + Math.abs(Math.sin(this.angle)) * BIKE.halfLength }

  step(dt: number, drive: Drive) {
    this.boosting = false; this.braking = false
    if (this.down) this.lie(dt); else if (this.flying) this.fly(dt, drive); else this.ride(dt, drive)
    const before = this.s
    this.x += Math.sin(this.way) * this.v * dt; this.z += Math.cos(this.way) * this.v * dt
    this.settle(); this.barrier(dt); this.follow(dt, before); this.rise()
    const speed = Math.abs(this.v)
    this.wide = Math.abs(this.d) + this.reach > this.half + 0.5
    if (!this.flying) this.mud = clamp(this.mud + GROUND[this.on].dirty * Math.min(1, speed / 12) * dt, 0, 1)
  }

  /** Riding, with the wheels on the ground. */
  private ride(dt: number, { steer, throttle, brake, boost, hop }: Drive) {
    this.steer = steer; this.throttle = throttle
    this.boosting = boost > 0 && this.charge > 0 && this.v > 2
    if (this.boosting) this.charge = Math.max(0, this.charge - dt / BIKE.boost.lasts)
    this.braking = brake > 0 && this.v > 0.5
    const ground = GROUND[this.on], top = this.top * (this.boosting ? BIKE.boost.top : 1) * ground.top * (this.wide ? 0.8 : 1)
    if (brake > 0) this.v = this.v > 0.3 ? Math.max(0, this.v - BIKE.braking * (0.35 + 0.65 * ground.grip) * brake * dt) : Math.max(-BIKE.reverse, this.v - BIKE.accel * 0.5 * dt)
    else if (throttle > 0 || this.boosting) {
      const push = this.push(this.v, top) * throttle + (this.boosting ? BIKE.boost.push * Math.max(0, 1 - this.v / top) * 2 : 0)
      this.v += (this.v < 0 ? BIKE.braking : push * (1 - 0.3 * this.crouch)) * dt
    } else this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), 5 * dt)
    this.v -= Math.sin(Math.atan(this.track.slope(this.s))) * 9 * dt // hills
    if (this.v > top) this.v = Math.max(top, this.v - ground.drag * dt)

    // Steering turns the nose. The tyres then turn the bike, as hard as they can and no harder.
    const speed = Math.abs(this.v), grip = this.hold(this.on) * (1 + BIKE.berm * this.berm)
    const slip = wrap(this.yaw - this.way)
    let turn = -steer * Math.sign(this.v || 1) * Math.min(BIKE.steer * clamp(speed / 4, 0, 1), grip * ground.turn / Math.max(speed, 1))
    if (turn * slip > 0) turn *= Math.max(0, 1 - Math.abs(slip) / ground.loose) // the further out the tail, the less it turns
    if (Math.abs(steer) < 0.2) turn -= slip * 3 // let go, and the nose comes back into line
    this.yaw = wrap(this.yaw + turn * dt)
    const pull = Math.min(grip / Math.max(speed, 1), 9), off = wrap(this.yaw - this.way), fix = clamp(off, -pull * dt, pull * dt)
    this.way = speed < 3 ? this.yaw : wrap(this.way + fix)
    this.v -= this.v * Math.sin(off - fix) ** 2 * 0.9 * dt // tyres going sideways slow it down
    this.slide = speed < 5 ? 0 : clamp((Math.abs(slip) - 0.14) * 3.4, 0, 1)
    if (this.braking && speed > 14 && brake > 0.7) this.slide = Math.max(this.slide, 0.4)

    // Down on the springs, and up off them.
    if (hop) this.crouch = Math.min(1, this.crouch + dt / BIKE.hop.wind)
    else if (this.crouch) { if (this.crouch > 0.25) { this.vy += BIKE.hop.jump * this.crouch; this.leap = true } this.crouch = 0 }
  }
  private leap = false
  /** In the air. Drive lifts the nose, Brake drops it, and with neither it follows the way it's falling. */
  private fly(dt: number, { steer, throttle, brake, boost, hop }: Drive) {
    this.steer = steer; this.throttle = Math.max(throttle, boost)
    const { drive, brake: dive, coast, turn } = BIKE.air
    const want = brake ? dive : this.throttle ? drive : Math.atan2(this.vy, Math.max(this.v, 8)) * coast
    this.pitch += clamp(want - this.pitch, -turn * dt, turn * dt)
    this.way = wrap(this.way - steer * 0.16 * dt)
    this.yaw = wrap(this.yaw + clamp(wrap(this.way - steer * 0.42 - this.yaw), -3.4 * dt, 3.4 * dt)) // a bit of a whip
    this.slide = 0; this.crouch = 0
    if (!hop) this.fresh = true
    const show = hop > 0 && this.fresh
    if (show && !this.stunt) this.trick = (this.trick + 1) % TRICKS.length
    this.stunt = clamp(this.stunt + (show ? dt / 0.28 : -dt / 0.2), 0, 1)
    if (this.stunt === 1) this.held += dt
  }
  /** Follows the ground up and down, and leaves it where it drops away faster than the bike can fall. */
  private follow(dt: number, before: number) {
    const ground = this.track.height(this.s), climb = clamp((ground - this.track.height(before)) / dt, -20, 18)
    if (!this.flying && !this.leap) this.vy = Math.max(this.vy, climb)
    this.vy -= BIKE.gravity * dt
    const free = this.h + this.vy * dt
    if (free > ground + 0.004 && !this.down) {
      if (!this.air) { this.from = this.s; this.peak = 0; this.held = 0; this.fresh = false }
      this.air += dt; this.h = free; this.off = free - ground; this.peak = Math.max(this.peak, this.off); this.leap = false
      return
    }
    const { air } = this, fall = climb - this.vy
    this.h = ground; this.vy = climb; this.off = 0; this.air = 0; this.leap = false
    if (air > 0.04 && !this.down) this.touch(air, fall)
    this.pitch += (Math.atan(this.track.slope(this.s)) - this.pitch) * (1 - Math.exp(-14 * dt))
    this.stunt = Math.max(0, this.stunt - dt / 0.2)
  }
  /** Down again, one way or another. */
  private touch(air: number, fall: number) {
    const { soft, clean, nose, tail } = BIKE.land, slope = Math.atan(this.track.slope(this.s)), off = this.pitch - slope, hit = Math.max(0, fall * Math.cos(slope)), heavy = Math.max(0, hit - soft * this.def.land), big = air > 0.45
    const crashed = big && (this.stunt > 0.45 || off < nose || off > tail), neat = big && !crashed && !heavy && Math.abs(off) < clean
    if (big) this.jump = { air, far: Math.max(0, this.track.gap(this.from, this.s)), high: this.peak, hit, off, trick: this.held, name: TRICKS[this.trick], clean: neat, crashed }
    if (crashed) { this.crash(); return }
    this.hit = Math.max(this.hit, heavy)
    this.v *= 1 - Math.min(0.5, heavy * 0.04 + (big ? Math.max(0, Math.abs(off) - clean) * 0.3 : 0))
    if (neat) this.charge += Math.max(0, air - 0.6) * BIKE.boost.air
    if (big) this.charge += this.held * BIKE.boost.trick
    this.charge = Math.min(1, this.charge); this.held = 0
  }
  crash() { this.down = BIKE.down; this.hit = Math.max(this.hit, 14); this.stunt = 0; this.crouch = 0; this.slide = 0; this.steer = 0; this.throttle = 0 }
  /** Sliding along on its side, until somebody picks it up. */
  private lie(dt: number) {
    this.down = Math.max(0, this.down - dt)
    this.v -= this.v * 2.4 * dt
    if (!this.down) { const { s, d, mud, charge } = this; this.reset(s, clamp(d, -this.half + 1, this.half - 1)); this.v = 5; this.mud = Math.min(1, mud + 0.15); this.charge = charge }
  }
  /** Puts the berm under it. */
  private rise() { const f = this.track.at(this.s); this.berm = this.flying ? 0 : this.track.up(f, this.d); this.y = this.h + this.track.berm(f, this.d) }

  /** Works out where on the track the bike is. */
  settle() {
    const at = this.track.locate(this.x, this.z, this.s)
    this.s = at.s; this.d = at.d; this.curve = at.frame.curve; this.half = at.frame.half; this.angle = wrap(this.yaw - at.frame.yaw)
    this.on = this.track.surface(this.s, this.d)
  }
  /** Keeps the whole bike, not just its middle, inside the bales. A graze costs little, and head-on costs nearly everything. */
  private barrier(dt: number) {
    const limit = this.half + VERGE - this.reach
    if (Math.abs(this.d) <= limit) return
    const side = Math.sign(this.d), road = wrap(this.yaw - this.angle), rx = -Math.cos(road), rz = Math.sin(road), over = Math.abs(this.d) - limit
    this.x -= rx * side * over; this.z -= rz * side * over; this.d = side * limit
    let vx = Math.sin(this.way) * this.v, vz = Math.cos(this.way) * this.v
    const into = (vx * rx + vz * rz) * side
    if (into > 0) {
      this.hit = Math.max(this.hit, into)
      vx -= rx * side * into * 1.25; vz -= rz * side * into * 1.25
      this.head(vx, vz)
      this.v *= 1 - Math.min(0.35, into * 0.018)
    }
    this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), 12 * dt) // scraping along it
    // Swing the nose back towards the track.
    const along = Math.cos(this.angle) < 0 ? Math.PI : 0, turn = wrap(along - this.angle) * Math.min(1, 5 * dt)
    this.yaw = wrap(this.yaw + turn); this.angle = wrap(this.angle + turn)
  }
  /** Sets the speed and direction from a velocity, keeping reverse as reverse. */
  private head(vx: number, vz: number) {
    const back = vx * Math.sin(this.yaw) + vz * Math.cos(this.yaw) < 0 ? -1 : 1
    this.v = Math.hypot(vx, vz) * back
    if (Math.abs(this.v) > 0.5) this.way = Math.atan2(vx * back, vz * back)
  }
  get velocity(): [number, number] { return [Math.sin(this.way) * this.v, Math.cos(this.way) * this.v] }
  /** A bump from another bike: moved apart by (px, pz), and its velocity changed by (dx, dz). */
  knock(px: number, pz: number, dx: number, dz: number) {
    const [vx, vz] = this.velocity
    this.x += px; this.z += pz
    this.hit = Math.max(this.hit, Math.hypot(dx, dz))
    this.head(vx + dx, vz + dz)
    this.settle(); this.barrier(0)
  }
}
