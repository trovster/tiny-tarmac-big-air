import type { Ground, JumpDef, Kind, TrackDef } from './Tracks'

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** From the edge of the track to the bales (m), and from there down to the grass where the track is raised. */
export const VERGE = 1.7, SKIRT = 4
/** Half the width of the track at the start, where all six bikes line up behind the gate (m). */
export const START = 7.6
/** How high the outside of a corner is built up (m). */
export const BERM = 1.5
/**
 * The track at one point. `yaw` is the way it goes, as three.js turns things: forward is (sin, cos) in (x, z), and right of
 * that is (-cos, sin). Curvature is 1 / radius, and positive to the right, like every sideways distance. `half` is half its width,
 * and `bank` how much of a berm there is, from -1 on the left to 1 on the right.
 */
export interface Frame { x: number; z: number; yaw: number; curve: number; half: number; bank: number }
/** A corner as ridden: where it starts and ends (m), and its inside, 1 for right and -1 for left. */
export interface Bend { from: number; to: number; side: 1 | -1; radius: number }
/** Mud or water: its middle (m round, and m right), and how long and wide it is. */
export interface Puddle { kind: 'mud' | 'water'; s: number; d: number; length: number; width: number }
/** A jump as built: where it starts and ends, and where bikes leave the ground and are meant to meet it again (m round). */
export interface Mound { kind: Kind; from: number; to: number; high: number; lip: number; land: number; height: (u: number) => number }
interface Piece { s: number; length: number; x: number; z: number; yaw: number; curve: number }

/** The shapes of the jumps. Every way up gets steeper to the lip, and every way down gets shallower. */
const up = (t: number) => clamp(t, 0, 1) ** 1.5, down = (t: number) => (1 - clamp(t, 0, 1)) ** 1.15, ease = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) }
function shape([kind, , , high, gap]: JumpDef): { length: number; lip: number; land: number; height: (u: number) => number } {
  const climb = high * 4.2, fall = high * 5
  if (kind === 'whoops' || kind === 'rollers') { const wave = kind === 'whoops' ? 7 : 15; return { length: wave * gap, lip: wave / 2, land: wave * (gap - 0.5), height: u => high * Math.sin(Math.PI * u / wave) ** 2 } }
  if (kind === 'drop') { // a hill with a small kick at the top of it
    const slope = high * 6, top = slope + 9, kick = 0.4, drop = high * 3.6
    return { length: top + gap + drop, lip: top, land: top + gap + drop * 0.35, height: u => u <= top ? high * ease(u / slope) + kick * up((u - slope - 3) / 6) : high * down((u - top - gap) / drop) }
  }
  /** The peaks after the lip that have a hole in front of them, as distances from it. */
  const peaks = kind === 'double' ? [gap] : kind === 'triple' ? [gap / 2, gap] : [], back = high * 1.1, face = high * 2, low = 0.18
  const hole = (v: number) => { let from = 0; for (const p of peaks) { if (v <= p) return high * Math.max(1 - (1 - low) * ease((v - from) / back), low + (0.96 - low) * ease((v - p + face) / face)); from = p } return high }
  return { length: climb + gap + fall, lip: climb, land: climb + gap + fall * 0.35, height: u => u <= climb ? high * up(u / climb) : u <= climb + gap ? hole(u - climb) : high * (peaks.length ? 0.96 : 1) * down((u - climb - gap) / fall) }
}

/** The middle of the track, as exact straight lines and arcs, measured from the start line, with jumps on the straights and berms on the corners. */
export class Track {
  readonly def: TrackDef
  readonly length: number
  readonly bends: Bend[] = []
  /** Evenly spaced points round the lap, `step` apart. */
  readonly points: Frame[]
  readonly step: number
  readonly puddles: Puddle[] = []
  readonly mounds: Mound[]

  constructor(def: TrackDef) {
    this.def = def
    const { corners, name } = def, n = corners.length, at = (i: number) => corners[(i + n) % n]
    const way = corners.map(([x, z], i) => { const [u, w] = at(i + 1); return { yaw: Math.atan2(u - x, w - z), length: Math.hypot(u - x, w - z) } })
    // How far each corner's arc starts before the corner itself.
    const cut = corners.map(([, , r], i) => r * Math.tan(Math.abs(wrap(way[i].yaw - way[(i + n - 1) % n].yaw)) / 2))
    const pieces: Piece[] = []
    let s = -(def.start - cut[0])
    for (let i = 0; i < n; i++) {
      const [x, z] = at(i), { yaw, length } = way[i], next = (i + 1) % n, straight = length - cut[i] - cut[next]
      if (straight < 0) throw new Error(`${name}: corners ${i} and ${next} overlap by ${(-straight).toFixed(1)} m`)
      const sx = Math.sin(yaw), cz = Math.cos(yaw)
      pieces.push({ s, length: straight, x: x + sx * cut[i], z: z + cz * cut[i], yaw, curve: 0 }); s += straight
      const turn = -wrap(way[next].yaw - yaw), r = at(next)[2], side = Math.sign(turn) as 1 | -1, arc = Math.abs(turn) * r
      pieces.push({ s, length: arc, x: x + sx * (length - cut[next]), z: z + cz * (length - cut[next]), yaw, curve: side / r })
      this.bends.push({ from: s, to: s + arc, side, radius: r }); s += arc
    }
    this.length = s - pieces[0].s
    const count = Math.round(this.length / 16) * 16 // the racing line is found at 1/16 of the detail, then 1/8, and so on
    this.step = this.length / count
    /** Where a straight starts, and how much of it there is. */
    const straight = (k: number) => { const from = k ? this.bends[k - 1].to : 0; return { from, room: this.bends[k].from - from } }
    this.mounds = def.jumps.map(j => {
      const [kind, k, along, high] = j, { from, room } = straight(k), { length, lip, land, height } = shape(j), start = from + along
      if (along + length > room - 6) throw new Error(`${name}: the ${kind} on straight ${k} needs ${(along + length + 6 - room).toFixed(1)} m more`)
      return { kind, from: start, to: start + length, high, lip: start + lip, land: start + land, height }
    })
    for (const [kind, k, along, d, length, width] of def.patches) this.puddles.push({ kind, s: straight(k).from + along, d, length, width })
    const first = this.bends[0].from
    this.points = Array.from({ length: count }, (_, i) => {
      const lap = i * this.step, before = lap - this.length, d = lap > s ? before : lap // before the line, as a negative distance
      const wide = Math.max(clamp((Math.min(50, first - 6) - lap) / 36, 0, 1), clamp((before + 42) / 24, 0, 1))
      let bank = 0
      for (const b of this.bends) { const far = Math.max(b.from - d, d - b.to), rise = ease((9 - far) / 11) * Math.min(1, (b.to - b.from) / b.radius); if (rise > Math.abs(bank)) bank = -b.side * rise }
      return { ...along(pieces.findLast(p => p.s <= d + 1e-9)!, d), half: def.half + (START - def.half) * ease(wide), bank }
    })
  }
  /** The nearest of `points`. */
  index(s: number) { const n = this.points.length; return ((Math.round(s / this.step) % n) + n) % n }
  /** Distance round the lap, from 0 up to its length. */
  lap(s: number) { return ((s % this.length) + this.length) % this.length }
  at(s: number): Frame {
    const u = this.lap(s) / this.step, n = this.points.length, i = Math.floor(u) % n, t = u - Math.floor(u), a = this.points[i], b = this.points[(i + 1) % n]
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: a.yaw + wrap(b.yaw - a.yaw) * t, curve: t < 0.5 ? a.curve : b.curve, half: a.half + (b.half - a.half) * t, bank: a.bank + (b.bank - a.bank) * t }
  }

  /** How high the jumps have the middle of the track (m). */
  height(s: number) { s = this.lap(s); for (const m of this.mounds) if (s > m.from && s < m.to) return m.height(s - m.from); return 0 }
  /** How much it climbs, for each metre along. */
  slope(s: number) { return (this.height(s + 0.15) - this.height(s - 0.15)) / 0.3 }
  /** How far up the berm a place is, 0 to 1. */
  up({ bank, half }: Frame, d: number) { return clamp((d * Math.sign(bank) - half * 0.3) / (half * 0.7 + VERGE), 0, 1) * Math.abs(bank) }
  /** How high the berm is there (m). */
  berm(f: Frame, d: number) { const t = clamp((d * Math.sign(f.bank) - f.half * 0.3) / (f.half * 0.7 + VERGE), 0, 1); return t * t * BERM * Math.abs(f.bank) }
  /** Height of the ground anywhere on the track or beside it, where its sides slope down to the grass. */
  land(s: number, d: number) {
    const f = this.at(s), out = Math.abs(d) - f.half - VERGE - 0.5
    return (this.height(s) + this.berm(f, d)) * (1 - ease(out / SKIRT))
  }
  surface(s: number, d: number): Ground {
    for (const p of this.puddles) if (((s - p.s) * 2 / p.length) ** 2 + ((d - p.d) * 2 / p.width) ** 2 < 1) return p.kind
    return this.def.ground
  }
  /** From the middle of the track to the bales (m). */
  edge(s: number) { return this.at(s).half + VERGE }
  /** A place beside the middle of the track: `d` to the right. */
  beside(s: number, d: number) { const f = this.at(s); return { x: f.x - Math.cos(f.yaw) * d, z: f.z + Math.sin(f.yaw) * d, yaw: f.yaw } }
  /** Where a point is on the track. It only looks near `hint`, so a bike can't jump to another part that passes close by. */
  locate(x: number, z: number, hint: number) {
    const n = this.points.length, from = this.index(hint)
    let best = Infinity, near = from
    for (let k = -10; k <= 10; k++) {
      const i = (from + k + n) % n, p = this.points[i], d = (p.x - x) ** 2 + (p.z - z) ** 2
      if (d < best) { best = d; near = i }
    }
    const p = this.points[near], s = near * this.step + clamp((x - p.x) * Math.sin(p.yaw) + (z - p.z) * Math.cos(p.yaw), -this.step, this.step), f = this.at(s)
    return { s: this.lap(s), d: -(x - f.x) * Math.cos(f.yaw) + (z - f.z) * Math.sin(f.yaw), frame: f }
  }
  /** How far outside the bales a point is (m): negative on the track. */
  outside(x: number, z: number) { let best = Infinity, half = 0; for (const p of this.points) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; half = p.half } } return Math.sqrt(best) - half - VERGE }
  /** Shortest way round from one distance to another: ahead is positive. */
  gap(from: number, to: number) { const g = this.lap(to - from); return g > this.length / 2 ? g - this.length : g }
}

function along(p: Piece, s: number) {
  const t = s - p.s, yaw = p.yaw - p.curve * t
  if (!p.curve) return { x: p.x + Math.sin(yaw) * t, z: p.z + Math.cos(yaw) * t, yaw, curve: 0 }
  const r = 1 / p.curve, cx = p.x - Math.cos(p.yaw) * r, cz = p.z + Math.sin(p.yaw) * r
  return { x: cx + Math.cos(yaw) * r, z: cz - Math.sin(yaw) * r, yaw, curve: p.curve }
}

/** The way round that bends least, as metres right of the middle at each point, and how tight it is there. All the rivals share it. */
export interface RacingLine { track: Track; offset: Float32Array; curve: Float32Array }
const lines = new WeakMap<Track, RacingLine>()
/** Runs work that comes in slices all the way to the end. */
export function finish<T>(work: Generator<void, T>) { for (;;) { const r = work.next(); if (r.done) return r.value } }
export const racingLine = (track: Track) => finish(plot(track))
/** Finds a track's racing line, in slices of a millisecond or so, and remembers it. */
export function* plot(track: Track): Generator<void, RacingLine> {
  const known = lines.get(track)
  if (known) return known
  const { points } = track, n = points.length
  const right = points.map(p => [-Math.cos(p.yaw), Math.sin(p.yaw)]), limit = (i: number) => points[i].half - 0.9
  let d = new Float64Array(n), every = 16
  for (; every >= 2; every /= 2) {
    const m = n / every, x = new Float64Array(m), z = new Float64Array(m)
    const place = (j: number) => { const i = j * every; x[j] = points[i].x + right[i][0] * d[i]; z[j] = points[i].z + right[i][1] * d[i] }
    // The middle of every real corner is on its inside edge. The rest of the line swings out to suit.
    const pins = new Set<number>()
    for (const b of track.bends) if ((b.to - b.from) / b.radius > 0.6) { const j = Math.round(track.index((b.from + b.to) / 2) / every) % m; pins.add(j); d[j * every] = b.side * limit(j * every) }
    for (let j = 0; j < m; j++) place(j)
    for (let pass = 0; pass < 1500; pass++) { if (pass % 50 === 0) yield; for (let j = 0; j < m; j++) if (!pins.has(j)) { // slide each point sideways to where the bending round it is least
      const a = (j + m - 2) % m, b = (j + m - 1) % m, c = (j + 1) % m, e = (j + 2) % m, i = j * every
      const gx = x[a] - 4 * x[b] + 6 * x[j] - 4 * x[c] + x[e], gz = z[a] - 4 * z[b] + 6 * z[j] - 4 * z[c] + z[e]
      d[i] = clamp(d[i] - (gx * right[i][0] + gz * right[i][1]) / 6, -limit(i), limit(i)); place(j)
    } }
    const fine = new Float64Array(n) // fill in between for the next pass
    for (let i = 0; i < n; i++) { const j = Math.floor(i / every) * every, t = (i - j) / every; fine[i] = d[j] * (1 - t) + d[(j + every) % n] * t }
    d = fine
  }
  const spot = (i: number) => { const k = (i + n) % n; return [points[k].x + right[k][0] * d[k], points[k].z + right[k][1] * d[k]] }
  const line = { track, offset: Float32Array.from(d), curve: Float32Array.from({ length: n }, (_, i) => { // how far the line turns over 8 m
    const [ax, az] = spot(i - 4), [bx, bz] = spot(i), [cx, cz] = spot(i + 4)
    return Math.abs(wrap(Math.atan2(cx - bx, cz - bz) - Math.atan2(bx - ax, bz - az))) / (Math.hypot(cx - ax, cz - az) / 2)
  }) }
  lines.set(track, line)
  return line
}
