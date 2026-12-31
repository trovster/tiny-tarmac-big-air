import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, ExtrudeGeometry, Group, LatheGeometry, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshPhongMaterial, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ELBOW, facing, FOOT, HAND, HEAD, HIP, joints, KNEE, Ragdoll, SHOULDER } from './Ragdoll'
import { roundel } from './roundel'
import { Batch, shade } from './Shapes'
import type { Colour, Place } from './Shapes'
import { BIKE } from './game/Bike'
import { VERGE } from './game/Track'
import type { Bike, BikeDef, Model } from './game/Bike'

const DARK = 0x26272d, BLACK = 0x17181c, CHROME = 0xd3d8dd, STEEL = 0x8f959d, CREAM = 0xf3ead6, YELLOW = 0xffbe3d, GOLD = 0xc9a24a, RED = 0xd8352c, LEATHER = 0x6d452c
const BODY = 0xffffff // white with this much shine is whatever colour the bike is; anything else white is written as 0xfefefe
const WHITE = 0xfefefe

type V = [x: number, y: number, z: number]
/** Part of a shape swept along the bike: where its middle is, half its width and half its thickness, and how far its edges droop. */
type Rib = [z: number, y: number, wide: number, thick: number, droop?: number]
type Paint = Colour | ((along: number, across: number, top: boolean) => Colour)
const pair = (f: (side: number) => void) => { f(-1); f(1) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const solid = (p: number[]) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); return g }

/** One moving part of a bike or its rider: shapes with a shine, and the numbers stuck on it. */
class Part {
  b = new Batch()
  private badges: { p: number[]; uv: number[] } = { p: [], uv: [] }
  /** Sets how shiny what comes next is: chrome is 1, paint 0.5 and rubber 0. */
  as(gloss: number) { this.b.gloss = gloss; return this }
  /** A box with soft edges. Its `y` is the middle, unlike Batch's boxes. */
  soft(colour: Colour, w: number, h: number, d: number, place: Place = {}, r = Math.min(w, h, d) * 0.32) { this.b.add(new RoundedBoxGeometry(w, h, d, 2, r), colour, place); return this }
  ring(colour: Colour, r: number, thick: number, place: Place = {}) { this.b.add(new TorusGeometry(r, thick, 8, 24), colour, place); return this }
  ball(colour: Colour, r: number, place: Place = {}) { this.b.add(new SphereGeometry(r, 16, 12), colour, place); return this }
  /** Turned on a lathe round the y axis, from [radius, height] points going up. */
  /** Goggles: a rounded lens that stands a little out of a frame of this radius, going round it as far as `wide` (radians) and `high` (m) from the middle. */
  lens(colour: Colour, radius: number, wide: number, high: number, place: Place = {}) {
    const n = 24, tris: number[] = [], at = (j: number, side: number, out: number): V => { const u = Math.sin((j / n - 0.5) * Math.PI), y = side * high * (1 - u ** 4) ** 0.25; return [Math.sin(u * wide) * (radius + out), y, Math.cos(u * wide) * (radius + out)] }
    for (let j = 0; j < n; j++) for (const [p, q] of [[[-1, -0.004], [-1, 0.005]], [[-1, 0.005], [1, 0.005]], [[1, 0.005], [1, -0.004]]]) tris.push(...at(j, p[0], p[1]), ...at(j + 1, p[0], p[1]), ...at(j + 1, q[0], q[1]), ...at(j, p[0], p[1]), ...at(j + 1, q[0], q[1]), ...at(j, q[0], q[1]))
    this.b.add(solid(tris), colour, place); return this
  }
  turned(colour: Colour, points: [number, number][], place: Place = {}, sides = 14) { this.b.add(new LatheGeometry(points.map(([r, y]) => new Vector2(r, y)), sides), colour, place); return this }
  rod(colour: Colour, a: V, b: V, r: number, end = r) {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], flat = Math.hypot(x, z), l = Math.hypot(flat, y)
    this.b.add(new CylinderGeometry(end, r, l, 10).translate(0, l / 2, 0), colour, { x: a[0], y: a[1], z: a[2], ry: Math.atan2(x, z), rx: Math.atan2(flat, y) }); return this
  }
  /** A bent tube. */
  tube(colour: Colour, path: V[], r: number) { this.b.add(new TubeGeometry(new CatmullRomCurve3(path.map(p => new Vector3(...p)), false, 'catmullrom', 0.5), path.length * 6, r, 9), colour); return this }
  /** A smooth shape along the middle of the bike, from back to front: a tank, a seat or a mudguard. `square` is how boxy it is, from 2. */
  sweep(paint: Paint, ribs: Rib[], square = 2.6) {
    const fine: number[][] = [], n = ribs.length, SUB = 5, AROUND = 20, at = (i: number) => ribs[Math.max(0, Math.min(n - 1, i))]
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < SUB + (i === n - 2 ? 1 : 0); k++) {
      const t = k / SUB, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
      fine.push([0, 1, 2, 3, 4].map(j => { const [p, q, r, s] = [a[j] ?? 0, b[j] ?? 0, c[j] ?? 0, d[j] ?? 0]; return q + 0.5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p))) }))
    }
    const curl = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / square)
    const rings = fine.map(([z, y, w, h, droop], k) => {
      const [z0, y0] = fine[Math.max(0, k - 1)], [z1, y1] = fine[Math.min(fine.length - 1, k + 1)], l = Math.hypot(z1 - z0, y1 - y0) || 1, ny = (z1 - z0) / l, nz = -(y1 - y0) / l
      return Array.from({ length: AROUND + 1 }, (_, j): V => { const a = j / AROUND * Math.PI * 2, u = curl(Math.cos(a)), up = curl(Math.sin(a)) * Math.max(h, 0.001) - droop * u * u; return [u * Math.max(w, 0.001), y + ny * up, z + nz * up] })
    })
    const lots = new Map<Colour, number[]>()
    const tri = (colour: Colour, ...p: V[]) => { let lot = lots.get(colour); if (!lot) lots.set(colour, lot = []); lot.push(...p.flat()) }
    const m = rings.length - 1, tint = (k: number, j: number) => typeof paint === 'function' ? paint((k + 0.5) / m, Math.cos((j + 0.5) / AROUND * Math.PI * 2), j < AROUND / 2) : paint
    for (let k = 0; k < m; k++) for (let j = 0; j < AROUND; j++) { const a = rings[k][j], b = rings[k][j + 1], c = rings[k + 1][j + 1], d = rings[k + 1][j], p = tint(k, j); tri(p, a, b, c); tri(p, a, c, d) }
    for (const [k, way] of [[0, -1], [m, 1]]) { const [z, y] = fine[k], mid: V = [0, y, z]; for (let j = 0; j < AROUND; j++) { const p = tint(Math.min(k, m - 1), j); if (way > 0) tri(p, mid, rings[k][j], rings[k][j + 1]); else tri(p, mid, rings[k][j + 1], rings[k][j]) } }
    for (const [colour, p] of lots) this.b.add(solid(p), colour)
    return this
  }
  /** A flat panel on both sides of the bike, from a [z, y] outline. `out` says how far from the middle each bit of it is. */
  panel(colour: Colour, outline: [number, number][], out: (z: number, y: number) => number, thick = 0.02, sides = [-1, 1]) {
    const shape = new Shape(outline.map(([z, y]) => new Vector2(z, y))), g = new ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, steps: 1 }).translate(0, 0, -thick / 2).rotateY(-Math.PI / 2)
    for (const s of sides) {
      const one = g.clone(), p = one.attributes.position
      for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + s * out(p.getZ(i), p.getY(i)))
      this.b.add(one, colour)
    }
    return this
  }
  /** A number, `u` to the right of it and `v` up it, as seen by whoever is reading. */
  badge(at: V, u: V, v: V, r: number) {
    const { p, uv } = this.badges
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const i = (a * 2 - 1) * r, j = (b * 2 - 1) * r; p.push(at[0] + u[0] * i + v[0] * j, at[1] + u[1] * i + v[1] * j, at[2] + u[2] * i + v[2] * j); uv.push(a, b) }
    return this
  }
  finish(): Shapes {
    const g = solid(this.badges.p); g.setAttribute('uv', new BufferAttribute(new Float32Array(this.badges.uv), 2)); if (this.badges.p.length) g.computeVertexNormals()
    return { body: toCreasedNormals(this.b.geometry(), 0.7), badge: this.badges.p.length ? g : undefined }
  }
}
interface Shapes { body: BufferGeometry; badge?: BufferGeometry }

/** Where the parts of a bike are, in metres: forwards is +z. Everything else is hung on these. */
interface Frame {
  /** The wheels: how big, and where. */
  back: { r: number; z: number }; front: { r: number; z: number }
  /** The top of the steering, the grips, the pegs, and the top of the seat where the rider sits. */
  head: [z: number, y: number]; grips: V; pegs: V; seat: [z: number, y: number]
  /** Where the swinging arm at the back is hinged. */
  pivot: [z: number, y: number]
  wheel: { rim: Colour; hub: Colour; hubs: number; spokes: number; knobs: number }
  /** The chassis, and what turns with the bars. */
  chassis(p: Part): void
  front2(p: Part, along: (t: number, off?: number) => [z: number, y: number]): void
  forks: { colour: Colour; legs: Colour; r: number; wide: number }
  arm: Colour
  helmet: Colour
}

/** An engine: cases, a finned barrel, a clutch cover and a chain guard, about `size` of a real one. */
function engine(p: Part, z: number, y: number, size: number, cover: Colour, fins = 7, barrel: Colour = 0x4a4d55) {
  const S = size
  p.as(0.25).soft(0x5b5e66, 0.24 * S, 0.24 * S, 0.42 * S, { y, z }, 0.05 * S).soft(0x4b4e56, 0.2 * S, 0.2 * S, 0.24 * S, { y: y + 0.08 * S, z: z + 0.1 * S }, 0.04 * S)
  for (let i = 0; i < fins; i++) p.soft(i % 2 ? barrel : shade(barrel, 1.25), 0.25 * S, 0.016 * S, 0.24 * S, { y: y + (0.17 + i * 0.034) * S, z: z + (0.1 + i * 0.006) * S, rx: 0.12 }, 0.005 * S)
  p.soft(barrel, 0.19 * S, 0.26 * S, 0.18 * S, { y: y + 0.27 * S, z: z + 0.115 * S, rx: 0.12 }, 0.02 * S).as(0.6)
  p.turned(cover, [[0, 0.055], [0.06, 0.053], [0.085, 0.04], [0.098, 0.02], [0.1, 0]].map(([r, h]) => [r * S, h * S] as [number, number]).reverse(), { x: -0.12 * S, y: y - 0.005, z: z - 0.05 * S, rz: Math.PI / 2 }, 20)
  p.turned(cover, [[0.075, 0], [0.072, 0.03], [0.05, 0.045], [0, 0.048]].map(([r, h]) => [r * S, h * S] as [number, number]), { x: 0.12 * S, y: y - 0.01, z: z + 0.04 * S, rz: -Math.PI / 2 }, 20)
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; p.ball(CHROME, 0.011 * S, { x: -0.135 * S, y: y - 0.005 + Math.cos(a) * 0.086 * S, z: z - 0.05 * S + Math.sin(a) * 0.086 * S }) }
  p.rod(CHROME, [0.17 * S, y - 0.03, z + 0.13 * S], [0.19 * S, y - 0.02, z + 0.27 * S], 0.011).rod(CHROME, [0.15 * S, y - 0.03, z + 0.13 * S], [0.2 * S, y - 0.03, z + 0.13 * S], 0.013) // the gear lever
  p.rod(CHROME, [-0.15 * S, y + 0.02, z - 0.14 * S], [-0.17 * S, y + 0.2 * S, z - 0.2 * S], 0.013) // and the kick starter
}
/** Pegs, a bash plate, and a chain down the left. */
function bits(p: Part, f: Omit<Frame, 'chassis' | 'front2'>, plate: Colour = STEEL) {
  const [px, py, pz] = f.pegs, [vz, vy] = f.pivot
  pair(s => { p.as(0.3).soft(0x3a3d45, 0.13, 0.025, 0.06, { x: s * (px - 0.02), y: py, z: pz }, 0.01); for (let i = 0; i < 4; i++) p.b.box(STEEL, 0.012, 0.022, 0.06, { x: s * (px - 0.065 + i * 0.03), y: py + 0.008, z: pz }) })
  p.as(0.5).sweep(plate, [[vz - 0.02, vy - 0.17, 0.08, 0.012], [vz + 0.22, vy - 0.2, 0.12, 0.012, -0.02], [vz + 0.46, vy - 0.16, 0.12, 0.012, -0.03], [vz + 0.58, vy - 0.02, 0.09, 0.012, -0.02]])
}
/** Tubes from the steering head down in front of the engine, under it and up to the back of the seat. */
function cradle(p: Part, f: Omit<Frame, 'chassis' | 'front2'>, colour: Colour, gloss: number, r = 0.024) {
  const [hz, hy] = f.head, [vz, vy] = f.pivot, [sz, sy] = f.seat
  p.as(gloss).rod(colour, [0, hy - 0.16, hz + 0.045], [0, hy + 0.03, hz - 0.03], 0.045)
  pair(s => {
    p.tube(colour, [[s * 0.025, hy - 0.12, hz + 0.02], [s * 0.1, hy - 0.4, hz - 0.02], [s * 0.115, vy - 0.1, vz + 0.5], [s * 0.115, vy - 0.15, vz + 0.32], [s * 0.12, vy - 0.12, vz + 0.04], [s * 0.12, vy + 0.05, vz]], r)
    p.tube(colour, [[s * 0.025, hy - 0.05, hz], [s * 0.13, hy - 0.14, hz - 0.2], [s * 0.13, sy - 0.3, vz + 0.12], [s * 0.12, vy + 0.05, vz]], r * 1.25)
    p.tube(colour, [[s * 0.12, sy - 0.2, vz + 0.1], [s * 0.1, sy - 0.13, sz - 0.2], [s * 0.085, sy - 0.06, f.back.z + 0.12]], r * 0.8)
    p.rod(colour, [s * 0.12, vy + 0.08, vz + 0.01], [s * 0.09, sy - 0.12, sz - 0.3], r * 0.75)
  })
}
/** Bars with a pad across them, grips and levers. They're in line with the grips. */
function bars(p: Part, f: Omit<Frame, 'chassis' | 'front2'>, colour: Colour, pad: Colour) {
  const [gx, gy, gz] = f.grips, [hz, hy] = f.head
  p.as(0.9)
  p.tube(colour, [[-gx - 0.09, gy, gz - 0.03], [-gx + 0.06, gy, gz], [-0.2, gy - 0.02, gz + 0.03], [-0.1, hy + 0.09, hz - 0.01], [0.1, hy + 0.09, hz - 0.01], [0.2, gy - 0.02, gz + 0.03], [gx - 0.06, gy, gz], [gx + 0.09, gy, gz - 0.03]], 0.015)
  p.as(0.3).soft(pad, 0.27, 0.07, 0.07, { y: gy - 0.005, z: gz + 0.025 }, 0.03).soft(DARK, 0.26, 0.05, 0.11, { y: hy + 0.05, z: hz - 0.02 }, 0.015).soft(DARK, 0.25, 0.05, 0.1, { y: hy - 0.16, z: hz + 0.07 }, 0.015)
  pair(s => {
    p.as(0).rod(0x2b2c33, [s * (gx - 0.05), gy, gz], [s * (gx + 0.09), gy, gz - 0.03], 0.024).soft(0x2b2c33, 0.012, 0.075, 0.075, { x: s * (gx - 0.05), y: gy, z: gz }, 0.005)
    p.as(1).rod(CHROME, [s * (gx - 0.1), gy, gz + 0.03], [s * (gx + 0.07), gy - 0.015, gz + 0.075], 0.008).as(0.3).soft(DARK, 0.05, 0.05, 0.06, { x: s * (gx - 0.11), y: gy, z: gz + 0.02 }, 0.015)
  })
}
/** A front number board with the number on it, tilted back like the forks. */
function board(p: Part, z: number, y: number, w: number, h: number, colour: Colour, lean = 0.35) {
  const c = Math.cos(lean), s = Math.sin(lean)
  p.as(0.4).soft(colour, w, h, 0.03, { y, z, rx: -lean }, 0.014).badge([0, y + s * 0.02, z + c * 0.02], [1, 0, 0], [0, c, -s], Math.min(w, h) * 0.44)
}
/** Numbers on both sides, on boards that stick out `x` from the middle. */
const sides = (p: Part, x: number, y: number, z: number, r: number) => pair(s => p.badge([s * x, y, z], [0, 0, -s], [0, 1, 0], r))

const FRAMES: Record<Model, Frame> = {
  /** This year's: all points and angles, on an alloy frame, with a seat you could lay a table on. */
  pogo: {
    back: { r: 0.42, z: -0.94 }, front: { r: 0.44, z: 1.0 }, head: [0.5, 1.12], grips: [0.4, 1.32, 0.4], pegs: [0.27, 0.47, -0.12], seat: [-0.35, 1.06], pivot: [-0.22, 0.52],
    wheel: { rim: 0x26272d, hub: 0x9aa0a8, hubs: 0.05, spokes: 32, knobs: 26 }, forks: { colour: 0xc9ccd2, legs: GOLD, r: 0.032, wide: 0.115 }, arm: 0xb4b9c0, helmet: BODY,
    chassis(p) {
      cradle(p, this, 0xb4b9c0, 0.7, 0.03); engine(p, 0.06, 0.52, 1, 0x3a3d45); bits(p, this, 0x33353d)
      p.as(0.55).sweep((_, x, top) => top && Math.abs(x) < 0.35 ? WHITE : BODY, [[-0.02, 1.02, 0.09, 0.06], [0.14, 1.03, 0.13, 0.09], [0.3, 1.05, 0.14, 0.09], [0.42, 1.07, 0.1, 0.06]], 3) // the tank
      p.as(0.9).ball(CHROME, 0.035, { y: 1.13, z: 0.22, sy: 0.6 })
      p.as(0.05).sweep((_, x, top) => top && Math.abs(x) < 0.75 ? 0x2f3038 : 0x3b3d47, [[-0.92, 1.05, 0.08, 0.035], [-0.7, 1.03, 0.105, 0.05], [-0.3, 1.01, 0.115, 0.055], [0, 1.05, 0.1, 0.05], [0.2, 1.12, 0.07, 0.03]], 3.2)
      for (let i = 0; i < 6; i++) p.sweep(0x4b4d58, [[-0.72 + i * 0.12, 1.075, 0.09, 0.012, 0.012], [-0.705 + i * 0.12, 1.076, 0.09, 0.012, 0.012]]) // gripper ribs
      p.as(0.55).panel(BODY, [[-0.02, 0.94], [0.1, 1.08], [0.44, 1.1], [0.62, 0.99], [0.5, 0.86], [0.34, 0.66], [0.2, 0.62], [0.22, 0.82]], (z, y) => 0.13 + Math.max(0, z) * 0.2 - Math.abs(y - 0.9) * 0.05) // shrouds
      p.panel(WHITE, [[0.06, 0.98], [0.42, 1.04], [0.53, 0.98], [0.3, 0.9]], (z, y) => 0.146 + Math.max(0, z) * 0.2 - Math.abs(y - 0.9) * 0.05, 0.014).panel(BLACK, [[0.22, 0.86], [0.38, 0.88], [0.31, 0.72], [0.24, 0.68]], (z, y) => 0.146 + Math.max(0, z) * 0.2 - Math.abs(y - 0.9) * 0.05, 0.014)
      pair(s => p.as(0.2).soft(0x33353d, 0.1, 0.34, 0.05, { x: s * 0.12, y: 0.84, z: 0.4, rx: -0.1 }, 0.015)); for (let i = 0; i < 9; i++) pair(s => p.b.box(0x6a6d76, 0.09, 0.008, 0.055, { x: s * 0.12, y: 0.69 + i * 0.036, z: 0.4 })) // radiators
      p.as(0.4).panel(WHITE, [[-0.86, 1.02], [-0.3, 0.98], [-0.2, 0.86], [-0.34, 0.68], [-0.52, 0.7], [-0.84, 0.92]], (z, y) => 0.13 - Math.max(0, -z - 0.6) * 0.12 + (0.9 - y) * 0.05); sides(p, 0.162, 0.85, -0.44, 0.115)
      p.as(0.55).sweep(BODY, [[-1.42, 1.13, 0.05, 0.012, 0.01], [-1.2, 1.11, 0.095, 0.014, 0.03], [-0.92, 1.04, 0.1, 0.014, 0.03], [-0.72, 0.98, 0.1, 0.014, 0.02]])
      p.as(0.9).tube(0x9aa0a8, [[-0.05, 0.76, 0.24], [-0.12, 0.62, 0.34], [-0.19, 0.6, 0.2], [-0.2, 0.7, -0.05], [-0.18, 0.8, -0.3]], 0.03).as(0.7).rod(0xb9bec5, [-0.18, 0.8, -0.32], [-0.17, 0.96, -0.98], 0.062, 0.068).rod(BLACK, [-0.17, 0.955, -0.96], [-0.17, 0.972, -1.03], 0.06, 0.035)
      p.as(0.4).rod(RED, [0, 0.62, -0.32], [0, 0.94, -0.42], 0.055).as(0.9).rod(CHROME, [0, 0.55, -0.3], [0, 0.66, -0.33], 0.022)
    },
    front2(p, at) {
      bars(p, this, 0xc9ccd2, BODY); board(p, 0.66, 1.17, 0.26, 0.26, WHITE)
      const [z, y] = at(0.52, 0.14); p.as(0.55).sweep(BODY, [[z - 0.42, y - 0.14, 0.05, 0.012, 0.01], [z - 0.16, y - 0.02, 0.09, 0.014, 0.03], [z + 0.12, y + 0.03, 0.1, 0.014, 0.035], [z + 0.4, y + 0.0, 0.09, 0.014, 0.03], [z + 0.62, y - 0.06, 0.035, 0.012, 0.01]])
    },
  },
  /** From about 1972: a round tank with chrome sides, two shiny shocks and a seat like a settee. */
  skylark: {
    back: { r: 0.41, z: -0.9 }, front: { r: 0.44, z: 1.02 }, head: [0.48, 1.08], grips: [0.42, 1.27, 0.34], pegs: [0.27, 0.45, -0.1], seat: [-0.38, 0.98], pivot: [-0.24, 0.48],
    wheel: { rim: CHROME, hub: 0xb9bec5, hubs: 0.105, spokes: 36, knobs: 24 }, forks: { colour: CHROME, legs: 0xb9bec5, r: 0.026, wide: 0.1 }, arm: 0x26272d, helmet: CREAM,
    chassis(p) {
      cradle(p, this, 0x26272d, 0.5, 0.022); engine(p, 0.08, 0.48, 1.05, 0xb9bec5, 9, 0x9aa0a8); bits(p, this, 0xb4b9c0)
      const line = (_: number, x: number, top: boolean): Colour => !top || Math.abs(x) > 0.93 ? CHROME : Math.abs(x) > 0.86 ? GOLD : BODY
      p.as(0.8).sweep(line, [[-0.1, 0.98, 0.06, 0.05], [0.02, 0.99, 0.115, 0.09], [0.2, 1.0, 0.15, 0.115], [0.36, 1.02, 0.14, 0.105], [0.48, 1.04, 0.075, 0.06]], 2.3)
      p.as(1).turned(CHROME, [[0.045, 0], [0.045, 0.02], [0, 0.028]], { y: 1.105, z: 0.2 }, 16)
      p.as(0.15).sweep(0x2a2422, [[-1.02, 1.02, 0.1, 0.05], [-0.84, 0.985, 0.125, 0.06], [-0.4, 0.94, 0.135, 0.06], [-0.08, 0.95, 0.12, 0.05]], 3.4).as(1).sweep(CHROME, [[-1.0, 0.97, 0.105, 0.01], [-0.8, 0.925, 0.132, 0.01], [-0.4, 0.885, 0.142, 0.01], [-0.1, 0.9, 0.125, 0.01]], 3.4)
      for (let i = 0; i < 8; i++) p.as(0.1).sweep(0x3d3532, [[-0.9 + i * 0.1, 1.05 - Math.min(i, 5) * 0.009, 0.1, 0.012, 0.01], [-0.88 + i * 0.1, 1.05 - Math.min(i, 5) * 0.009, 0.1, 0.012, 0.01]])
      pair(s => { // oval boards for the numbers, on two little brackets
        p.as(0.4).turned(CREAM, [[0, 0.02], [0.14, 0.016], [0.15, 0], [0.14, -0.016], [0, -0.02]].reverse() as [number, number][], { x: s * 0.185, y: 0.76, z: -0.46, rz: Math.PI / 2, sx: 1.05 }, 26)
        // Two shocks, with springs.
        const a: V = [s * 0.155, 0.92, -0.62], b: V = [s * 0.165, 0.5, -0.8]
        p.as(1).rod(CHROME, a, b, 0.018).rod(0x26272d, [s * 0.165, 0.5, -0.8], [s * 0.161, 0.64, -0.74], 0.03)
        for (let i = 0; i < 9; i++) { const t = 0.06 + i * 0.075; p.ring(CHROME, 0.036, 0.009, { x: mix(a[0], b[0], t), y: mix(a[1], b[1], t), z: mix(a[2], b[2], t), rx: Math.PI / 2 - 0.4 }) }
      }); sides(p, 0.208, 0.76, -0.46, 0.13)
      p.as(0.9).sweep(CHROME, [[-1.36, 0.83, 0.075, 0.008, 0.03], [-1.2, 0.93, 0.085, 0.008, 0.035], [-0.98, 0.94, 0.09, 0.008, 0.035], [-0.7, 0.86, 0.085, 0.008, 0.03]])
      p.as(1).tube(CHROME, [[-0.04, 0.8, 0.28], [-0.1, 0.76, 0.4], [-0.18, 0.68, 0.34], [-0.215, 0.66, 0.1], [-0.22, 0.68, -0.24]], 0.032).rod(CHROME, [-0.22, 0.68, -0.22], [-0.24, 0.74, -0.98], 0.04, 0.056).rod(BLACK, [-0.2395, 0.739, -0.96], [-0.24, 0.741, -0.99], 0.046)
      p.as(0.5).soft(0x33353d, 0.012, 0.08, 0.36, { x: -0.262, y: 0.69, z: -0.28, rx: 0.07 }, 0.005); for (let i = 0; i < 5; i++) p.soft(BLACK, 0.016, 0.05, 0.022, { x: -0.264, y: 0.685, z: -0.42 + i * 0.07 }, 0.005)
    },
    front2(p, at) {
      bars(p, this, CHROME, LEATHER); p.as(0.4).turned(CREAM, [[0, 0.018], [0.15, 0.014], [0.16, 0], [0.15, -0.014], [0, -0.018]].reverse() as [number, number][], { y: 1.17, z: 0.62, rx: Math.PI / 2 - 0.3 }, 26).badge([0, 1.178, 0.642], [1, 0, 0], [0, Math.cos(0.3), -Math.sin(0.3)], 0.135)
      const [z, y] = at(0.3, 0.06); p.as(0.9).sweep(CHROME, [[z - 0.5, y - 0.1, 0.065, 0.008, 0.03], [z - 0.24, y + 0.1, 0.075, 0.008, 0.035], [z + 0.04, y + 0.16, 0.08, 0.008, 0.035], [z + 0.34, y + 0.08, 0.075, 0.008, 0.03], [z + 0.5, y - 0.04, 0.05, 0.008, 0.02]])
      pair(s => { for (let i = 0; i < 5; i++) { const [u, v] = at(0.42 + i * 0.035); p.as(0).turned(0x1d1e23, [[0.03, 0], [0.042, 0.012], [0.03, 0.024]], { x: s * 0.1, y: v, z: u, rx: -0.5 }, 12) } }) // rubber gaiters
    },
  },
  /** Built for somebody's little brother. Everything on it is too small except the number. */
  biscuit: {
    back: { r: 0.32, z: -0.68 }, front: { r: 0.34, z: 0.78 }, head: [0.4, 0.92], grips: [0.38, 1.2, 0.27], pegs: [0.27, 0.38, -0.08], seat: [-0.3, 0.84], pivot: [-0.2, 0.42],
    wheel: { rim: RED, hub: 0xb9bec5, hubs: 0.06, spokes: 20, knobs: 18 }, forks: { colour: 0x26272d, legs: 0x26272d, r: 0.028, wide: 0.1 }, arm: RED, helmet: RED,
    chassis(p) {
      cradle(p, this, RED, 0.6, 0.024); engine(p, 0.07, 0.42, 0.84, 0xb9bec5, 6); bits(p, this, 0xb4b9c0)
      p.as(0.6).sweep((_, x, top) => top && Math.abs(x) < 0.3 ? BLACK : BODY, [[-0.04, 0.82, 0.07, 0.05], [0.06, 0.84, 0.12, 0.09], [0.2, 0.86, 0.135, 0.1], [0.34, 0.89, 0.08, 0.06]], 2.5).as(0.9).ball(CHROME, 0.032, { y: 0.965, z: 0.18, sy: 0.6 })
      p.as(0.05).sweep((_, x, top) => top && Math.abs(x) < 0.8 ? 0x2f3038 : RED, [[-0.76, 0.9, 0.085, 0.04], [-0.56, 0.845, 0.11, 0.055], [-0.28, 0.81, 0.115, 0.055], [-0.02, 0.85, 0.095, 0.05], [0.1, 0.9, 0.06, 0.03]], 3)
      p.as(0.55).panel(BODY, [[0.02, 0.8], [0.12, 0.92], [0.36, 0.94], [0.52, 0.84], [0.36, 0.72], [0.24, 0.6], [0.16, 0.62]], z => 0.125 + Math.max(0, z) * 0.2).panel(BLACK, [[0.12, 0.8], [0.3, 0.86], [0.42, 0.82], [0.24, 0.72]], z => 0.141 + Math.max(0, z) * 0.2, 0.012)
      p.as(0.4).panel(WHITE, [[-0.7, 0.86], [-0.24, 0.8], [-0.14, 0.7], [-0.24, 0.56], [-0.44, 0.56], [-0.7, 0.76]], z => 0.13 - Math.max(0, -z - 0.5) * 0.1); sides(p, 0.152, 0.69, -0.36, 0.115)
      p.as(0.55).sweep(BODY, [[-1.1, 0.99, 0.05, 0.012, 0.01], [-0.92, 0.94, 0.085, 0.014, 0.03], [-0.72, 0.87, 0.09, 0.014, 0.03], [-0.54, 0.8, 0.09, 0.014, 0.02]])
      p.as(0.9).tube(CHROME, [[-0.04, 0.62, 0.22], [-0.1, 0.5, 0.32], [-0.16, 0.5, 0.18], [-0.17, 0.58, -0.05], [-0.16, 0.65, -0.22]], 0.025).as(0.7).rod(0xb9bec5, [-0.16, 0.65, -0.22], [-0.15, 0.78, -0.7], 0.05, 0.056).rod(BLACK, [-0.15, 0.775, -0.68], [-0.15, 0.79, -0.73], 0.048, 0.03)
      p.as(0.4).rod(YELLOW, [0, 0.48, -0.26], [0, 0.76, -0.32], 0.045); for (let i = 0; i < 6; i++) p.as(0.8).ring(RED, 0.05, 0.011, { y: 0.52 + i * 0.038, z: -0.27 - i * 0.008, rx: Math.PI / 2 - 0.2 })
    },
    front2(p, at) {
      bars(p, this, 0x26272d, YELLOW); board(p, 0.55, 1.02, 0.28, 0.28, WHITE, 0.3)
      const [z, y] = at(0.55, 0.1); p.as(0.55).sweep(BODY, [[z - 0.3, y - 0.12, 0.05, 0.012, 0.01], [z - 0.1, y - 0.02, 0.085, 0.014, 0.03], [z + 0.12, y + 0.02, 0.09, 0.014, 0.035], [z + 0.34, y - 0.01, 0.08, 0.014, 0.03], [z + 0.48, y - 0.05, 0.035, 0.012, 0.01]])
      pair(s => { const [u, v] = at(0.6); p.as(0.9).rod(RED, [s * 0.1, v, u], [s * 0.1, v + 0.1, u - 0.06], 0.034) })
    },
  },
  /** The big one: a tank like a barrel, two silencers, and white hand guards that look like tusks. */
  walrus: {
    back: { r: 0.45, z: -1.0 }, front: { r: 0.47, z: 1.08 }, head: [0.54, 1.18], grips: [0.44, 1.39, 0.42], pegs: [0.3, 0.49, -0.12], seat: [-0.38, 1.1], pivot: [-0.24, 0.55],
    wheel: { rim: 0xc9ccd2, hub: 0x33353d, hubs: 0.07, spokes: 36, knobs: 28 }, forks: { colour: 0xc9ccd2, legs: 0x33353d, r: 0.037, wide: 0.13 }, arm: 0x33353d, helmet: WHITE,
    chassis(p) {
      cradle(p, this, 0x33353d, 0.4, 0.033); engine(p, 0.07, 0.55, 1.18, GOLD, 8, 0x33353d); bits(p, this, 0xb4b9c0)
      p.as(0.55).sweep((_, x) => Math.abs(x) < 0.18 ? CREAM : BODY, [[-0.06, 1.06, 0.12, 0.07], [0.1, 1.09, 0.19, 0.12], [0.28, 1.11, 0.215, 0.135], [0.44, 1.12, 0.17, 0.11], [0.54, 1.14, 0.09, 0.06]], 2.8).as(0.9).turned(0x33353d, [[0.055, 0], [0.055, 0.022], [0, 0.03]], { y: 1.235, z: 0.22 }, 8)
      p.as(0.05).sweep((_, x, top) => top && Math.abs(x) < 0.82 ? 0x3a322e : LEATHER, [[-1.0, 1.12, 0.1, 0.045], [-0.76, 1.08, 0.135, 0.06], [-0.36, 1.05, 0.15, 0.065], [-0.04, 1.09, 0.135, 0.055], [0.1, 1.16, 0.09, 0.03]], 3.2)
      for (let i = 0; i < 5; i++) p.sweep(0x4d423c, [[-0.76 + i * 0.14, 1.135 - (i > 2 ? 0.01 : i * 0.008), 0.115, 0.014, 0.014], [-0.735 + i * 0.14, 1.133 - (i > 2 ? 0.01 : i * 0.008), 0.115, 0.014, 0.014]])
      p.as(0.55).panel(BODY, [[-0.04, 0.96], [0.1, 1.12], [0.46, 1.16], [0.7, 1.08], [0.66, 0.92], [0.5, 0.72], [0.34, 0.58], [0.22, 0.6], [0.2, 0.82]], (z, y) => 0.19 + Math.max(0, z) * 0.14 - Math.abs(y - 0.92) * 0.06, 0.026)
      p.panel(CREAM, [[0.08, 1.02], [0.5, 1.1], [0.62, 1.04], [0.3, 0.94]], (z, y) => 0.209 + Math.max(0, z) * 0.14 - Math.abs(y - 0.92) * 0.06, 0.014); for (let i = 0; i < 3; i++) p.panel(BLACK, [[0.28 + i * 0.07, 0.68 + i * 0.07], [0.44 + i * 0.055, 0.74 + i * 0.07], [0.46 + i * 0.055, 0.77 + i * 0.07], [0.28 + i * 0.07, 0.72 + i * 0.07]], (z, y) => 0.209 + Math.max(0, z) * 0.14 - Math.abs(y - 0.92) * 0.06, 0.012)
      p.as(0.4).panel(CREAM, [[-0.92, 1.08], [-0.32, 1.02], [-0.2, 0.9], [-0.34, 0.7], [-0.54, 0.7], [-0.9, 0.96]], z => 0.155 - Math.max(0, -z - 0.6) * 0.1); sides(p, 0.18, 0.88, -0.46, 0.13)
      p.as(0.55).sweep(BODY, [[-1.5, 1.2, 0.07, 0.014, 0.01], [-1.26, 1.17, 0.12, 0.016, 0.035], [-0.98, 1.09, 0.125, 0.016, 0.035], [-0.76, 1.02, 0.12, 0.016, 0.02]])
      pair(s => { p.as(0.9).tube(0xc9a27a, [[s * 0.05, 0.84, 0.3], [s * 0.15, 0.68, 0.42], [s * 0.23, 0.64, 0.24], [s * 0.24, 0.72, -0.05], [s * 0.21, 0.82, -0.34]], 0.032).as(0.7).rod(0xb9bec5, [s * 0.21, 0.82, -0.34], [s * 0.2, 1.0, -1.04], 0.07, 0.076).rod(BLACK, [s * 0.2, 0.99, -1.0], [s * 0.2, 1.018, -1.11], 0.068, 0.04) })
      p.as(0.4).rod(YELLOW, [0, 0.66, -0.34], [0, 1.0, -0.44], 0.06)
    },
    front2(p, at) {
      bars(p, this, GOLD, BODY); board(p, 0.74, 1.22, 0.3, 0.29, CREAM)
      pair(s => { const [gx, gy, gz] = this.grips; p.as(0.5).soft(WHITE, 0.26, 0.13, 0.03, { x: s * (gx - 0.02), y: gy + 0.0, z: gz + 0.12, ry: s * 0.35 }, 0.014).rod(WHITE, [s * (gx + 0.1), gy + 0.02, gz + 0.085], [s * (gx + 0.06), gy - 0.2, gz + 0.17], 0.03, 0.008).rod(0x33353d, [s * (gx + 0.09), gy, gz - 0.03], [s * (gx + 0.1), gy, gz + 0.09], 0.012) })
      const [z, y] = at(0.55, 0.23); p.as(0.55).sweep(BODY, [[z - 0.44, y - 0.16, 0.06, 0.014, 0.01], [z - 0.16, y - 0.03, 0.11, 0.016, 0.035], [z + 0.14, y + 0.03, 0.125, 0.016, 0.04], [z + 0.44, y - 0.01, 0.11, 0.016, 0.035], [z + 0.66, y - 0.08, 0.05, 0.014, 0.01]])
    },
  },
}

/** A knobbly tyre on a spoked rim, `r` in all, turning about x. The back one is wider and has the big sprocket. */
function wheel(p: Part, f: Frame, r: number, back: boolean) {
  const { rim, hub, hubs, spokes, knobs } = f.wheel, w = back ? 0.078 : 0.062, lay = { rz: Math.PI / 2 }, inner = r - 0.13
  p.as(0).turned(0x222329, [[inner + 0.02, -w * 0.62], [r - 0.07, -w], [r - 0.022, -w * 0.84], [r - 0.014, 0], [r - 0.022, w * 0.84], [r - 0.07, w], [inner + 0.02, w * 0.62], [inner + 0.02, -w * 0.62]], lay, 40)
  for (let i = 0; i < knobs; i++) {
    const a = i / knobs * Math.PI * 2, b = (i + 0.5) / knobs * Math.PI * 2, at = (t: number, q: number, x: number, rz = 0): Place => ({ x, y: Math.cos(t) * q, z: Math.sin(t) * q, rx: t, rz })
    p.b.box(0x2d2e35, w * 0.72, 0.034, 0.05, at(a, r - 0.028, 0)); pair(s => p.b.box(0x26272d, w * 0.5, 0.04, 0.046, at(b, r - 0.044, s * w * 0.72, s * -0.55)))
  }
  p.as(0.8).turned(rim, [[inner - 0.012, -w * 0.5], [inner + 0.028, -w * 0.68], [inner + 0.03, -w * 0.52], [inner + 0.008, 0], [inner + 0.03, w * 0.52], [inner + 0.028, w * 0.68], [inner - 0.012, w * 0.5], [inner - 0.012, -w * 0.5]], lay, 40)
  p.as(0.6).turned(hub, [[0, -0.075], [hubs * 0.7, -0.075], [hubs, -0.055], [hubs * 0.8, 0], [hubs, 0.055], [hubs * 0.7, 0.075], [0, 0.075]], lay, 20)
  p.as(1); for (let i = 0; i < spokes; i++) { const a = i / spokes * Math.PI * 2, s = i % 2 ? 1 : -1, t = a + (i % 4 < 2 ? 0.28 : -0.28); p.b.add(SPOKE, CHROME, spoke([s * 0.05, Math.cos(a) * hubs * 0.9, Math.sin(a) * hubs * 0.9], [s * 0.01, Math.cos(t) * inner, Math.sin(t) * inner])) }
  if (f.wheel.hubs < 0.1) { p.as(1).turned(CHROME, [[r * 0.24, -0.004], [r * 0.34, -0.004], [r * 0.34, 0.004], [r * 0.24, 0.004], [r * 0.24, -0.004]], { ...lay, x: -0.085 }, 26); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; p.rod(DARK, [-0.085, 0, 0], [-0.085, Math.cos(a) * r * 0.26, Math.sin(a) * r * 0.26], 0.007) } } // a disc brake
  if (back) { p.as(0.8).turned(GOLD, [[r * 0.3, -0.004], [r * 0.4, -0.004], [r * 0.4, 0.004], [r * 0.3, 0.004], [r * 0.3, -0.004]], { ...lay, x: 0.095 }, 30); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; p.rod(GOLD, [0.095, 0, 0], [0.095, Math.cos(a) * r * 0.32, Math.sin(a) * r * 0.32], 0.01) } }
}
const SPOKE = new CylinderGeometry(0.0042, 0.0042, 1, 4).translate(0, 0.5, 0)
function spoke(a: V, b: V): Place { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], flat = Math.hypot(x, z); return { x: a[0], y: a[1], z: a[2], ry: Math.atan2(x, z), rx: Math.atan2(flat, y), sy: Math.hypot(flat, y) } }

/** How long the rider's bones are (m). They're a size up from real people, like the bikes. */
const BONES = { back: 0.54, arm: 0.33, fore: 0.31, thigh: 0.47, shin: 0.45, shoulder: 0.215, hip: 0.105 }
/** The rider, in pieces: each hangs down from its joint, facing +z. */
const PIECES: Record<'torso' | 'head' | 'arm' | 'fore' | 'thigh' | 'shin', (p: Part, helmet: Colour) => void> = {
  torso(p) {
    // Turned on its end: the sweep goes along z, so this is built lying down and stood up by its own corners.
    const ring = (y: number, w: number, d: number, z = 0): [number, number, number, number] => [y, w, d, z]
    const rows = [ring(-0.12, 0.125, 0.1, -0.02), ring(-0.05, 0.165, 0.125, -0.015), ring(0.05, 0.165, 0.12), ring(0.14, 0.15, 0.11), ring(0.28, 0.175, 0.12, -0.005), ring(0.42, 0.205, 0.125, -0.01), ring(0.52, 0.19, 0.105, -0.01), ring(0.58, 0.1, 0.075), ring(0.63, 0.065, 0.065, 0.01)]
    for (let k = 0; k < rows.length - 1; k++) {
      const at = (r: number[], a: number): V => { const c = (v: number) => Math.sign(v) * Math.abs(v) ** 0.78; return [c(Math.cos(a)) * r[1], r[0], c(Math.sin(a)) * r[2] + r[3]] }, colour = k < 2 ? 0x2f3340 : k === 2 ? DARK : BODY, tris: number[] = []
      for (let j = 0; j < 20; j++) { const a = j / 20 * 6.2832, b = (j + 1) / 20 * 6.2832; tris.push(...at(rows[k], a), ...at(rows[k + 1], a), ...at(rows[k + 1], b), ...at(rows[k], a), ...at(rows[k + 1], b), ...at(rows[k], b)) }
      p.as(0.08).b.add(solid(tris), colour)
    }
    p.as(0.3).soft(WHITE, 0.3, 0.26, 0.05, { y: 0.36, z: 0.115, rx: 0.04 }, 0.024).soft(DARK, 0.16, 0.05, 0.056, { y: 0.4, z: 0.118, rx: 0.04 }, 0.02) // body armour
    p.soft(WHITE, 0.3, 0.34, 0.04, { y: 0.35, z: -0.125, rx: -0.02 }, 0.019).badge([0, 0.36, -0.149], [-1, 0, 0], [0, 1, 0.02], 0.13); pair(s => p.soft(WHITE, 0.13, 0.05, 0.17, { x: s * 0.2, y: 0.535, z: -0.005, rz: s * -0.5 }, 0.022))
    p.as(0.1).turned(BLACK, [[0.09, 0], [0.105, 0.02], [0.095, 0.045]], { y: 0.575, z: 0.005 }, 16)
  },
  head(p, helmet) {
    p.as(0.7).ball(helmet, 0.165, { y: 0.15, z: -0.005, sz: 1.14, sy: 1.04 }).soft(helmet, 0.24, 0.12, 0.17, { y: 0.045, z: 0.13, rx: 0.12 }, 0.05).soft(BLACK, 0.12, 0.045, 0.02, { y: 0.045, z: 0.218 }, 0.01)
    p.as(0.9).turned(BLACK, [[0.11, -0.052], [0.138, -0.052], [0.148, -0.043], [0.151, 0], [0.148, 0.043], [0.138, 0.052], [0.11, 0.052]], { y: 0.148, z: 0.05 }, 32).lens(0xf08a2c, 0.151, 0.92, 0.034, { y: 0.148, z: 0.05 }).as(0.1).turned(BLACK, [[0.171, -0.02], [0.176, 0], [0.171, 0.02]], { y: 0.145, z: -0.01, sz: 1.12 }, 24)
    p.as(0.5).sweep((_, x) => Math.abs(x) < 0.3 ? DARK : helmet === WHITE || helmet === CREAM ? BODY : WHITE, [[0.05, 0.285, 0.12, 0.012, 0.035], [0.2, 0.3, 0.125, 0.01, 0.03], [0.36, 0.275, 0.085, 0.008, 0.015]])
    p.as(0.7).sweep(helmet === WHITE || helmet === CREAM ? BODY : WHITE, [[-0.2, 0.17, 0.035, 0.008, 0.004], [-0.12, 0.285, 0.05, 0.01, 0.008], [0, 0.325, 0.05, 0.01, 0.008], [0.08, 0.305, 0.045, 0.01, 0.008]])
  },
  arm(p) { p.as(0.08).turned(BODY, [[0, 0.05], [0.05, 0.035], [0.066, 0], [0.06, -0.12], [0.05, -0.25], [0.05, -BONES.arm], [0, -BONES.arm - 0.05]].reverse() as [number, number][]).turned(WHITE, [[0.0615, -0.17], [0.0645, -0.14], [0.066, -0.11]]) },
  fore(p) {
    p.as(0.08).turned(BODY, [[0, 0.045], [0.05, 0.02], [0.052, -0.04], [0.045, -0.16], [0.034, -0.25], [0, -0.26]].reverse() as [number, number][]).as(0.3).soft(DARK, 0.085, 0.13, 0.05, { y: -0.015, z: -0.038 }, 0.022)
    p.as(0.1).turned(DARK, [[0, -0.2], [0.038, -0.205], [0.04, -0.25], [0.036, -0.27]].reverse() as [number, number][]).soft(WHITE, 0.075, 0.09, 0.085, { y: -0.3, z: 0.012 }, 0.03)
  },
  thigh(p) { p.as(0.08).turned(0x2f3340, [[0, 0.07], [0.07, 0.05], [0.092, 0], [0.086, -0.14], [0.068, -0.32], [0.062, -BONES.thigh], [0, -BONES.thigh - 0.06]].reverse() as [number, number][]).soft(BODY, 0.05, 0.26, 0.11, { x: 0, y: -0.2, z: 0.045 }, 0.024) },
  shin(p) {
    p.as(0.08).turned(0x2f3340, [[0, 0.06], [0.062, 0.04], [0.064, 0], [0.066, -0.1], [0.06, -0.16]].reverse() as [number, number][]).as(0.3).soft(DARK, 0.105, 0.15, 0.06, { y: -0.005, z: 0.05 }, 0.026)
    p.as(0.35).turned(WHITE, [[0.066, -BONES.shin - 0.02], [0.058, -0.36], [0.066, -0.24], [0.072, -0.13], [0.06, -0.125]], {}, 16).soft(WHITE, 0.1, 0.1, 0.27, { y: -BONES.shin - 0.03, z: 0.055 }, 0.04).soft(BLACK, 0.108, 0.03, 0.29, { y: -BONES.shin - 0.078, z: 0.055 }, 0.013).soft(BODY, 0.05, 0.2, 0.02, { y: -0.26, z: 0.068 }, 0.009)
    for (const y of [-0.19, -0.27, -0.35]) p.as(0.8).soft(DARK, 0.135, 0.022, 0.1, { y, z: 0.012 }, 0.01)
  },
}

interface Built { chassis: Shapes; steer: Shapes; legs: Shapes; arm: Shapes; front: Shapes; back: Shapes; pieces: Record<keyof typeof PIECES, Shapes> }
const built = new Map<Model, Built>() // each bike is only made once; its colour and number are added when it's drawn
/** The way down the forks from the top (0) to the axle (1), and `off` in front of that line. */
function fork(f: Frame) {
  const [z0, y0] = f.head, z1 = f.front.z - 0.03, y1 = f.front.r, l = Math.hypot(z1 - z0, y1 - y0), uz = (z1 - z0) / l, uy = (y1 - y0) / l
  return { along: (t: number, off = 0): [number, number] => [mix(z0, z1, t) - uy * off, mix(y0, y1, t) + uz * off], uz, uy }
}
function build(id: Model) {
  let c = built.get(id)
  if (!c) {
    const f = FRAMES[id], make = (draw: (p: Part) => void) => { const p = new Part(); draw(p); return p.finish() }, { along } = fork(f), { wide, r, colour, legs } = f.forks
    built.set(id, c = {
      chassis: make(p => f.chassis(p)),
      steer: make(p => { f.front2(p, along); pair(s => { const [z, y] = along(-0.1), [u, v] = along(0.52); p.as(0.9).rod(legs, [s * wide, y, z], [s * wide, v, u], r * 1.22) }) }),
      legs: make(p => pair(s => { // the bottom half of the forks, which goes up and down with the wheel
        const [z, y] = along(0.4), [u, v] = along(0.62), [a, b] = along(0.98)
        p.as(1).rod(colour, [s * wide, y, z], [s * wide, v, u], r * 0.9).as(0.7).rod(id === 'skylark' ? legs : colour, [s * wide, v, u], [s * wide, b, a], r * 1.1).as(0.5).soft(DARK, 0.05, 0.08, 0.09, { x: s * wide, y: f.front.r, z: f.front.z }, 0.02).rod(CHROME, [0, f.front.r, f.front.z], [s * (wide + 0.03), f.front.r, f.front.z], 0.016)
        if (id !== 'skylark') p.as(0.5).soft(BODY, 0.022, 0.32, 0.075, { x: s * (wide + 0.02), y: mix(v, b, 0.45), z: mix(u, a, 0.45) + 0.03, rx: -0.55 }, 0.01)
      })),
      arm: make(p => { // from its hinge at 0, 0 back to the axle
        const z = f.back.z - f.pivot[0], y = f.back.r - f.pivot[1]
        pair(s => p.as(0.6).tube(f.arm, [[s * 0.075, 0, 0.02], [s * 0.12, y * 0.35 + 0.015, z * 0.35], [s * 0.135, y, z]], 0.03).soft(f.arm, 0.04, 0.075, 0.12, { x: s * 0.135, y, z }, 0.018)); p.rod(CHROME, [-0.16, y, z], [0.16, y, z], 0.016).rod(f.arm, [-0.1, 0, 0], [0.1, 0, 0], 0.035)
        p.as(0.5); for (const k of [1, -1]) p.tube(0x4a4d55, [[0.095, k * 0.045, 0.06], [0.095, y * 0.5 + k * (0.05 + f.back.r * 0.13), z * 0.5], [0.095, y + k * f.back.r * 0.37, z]], 0.011) // the chain
      }),
      front: make(p => wheel(p, f, f.front.r, false)), back: make(p => wheel(p, f, f.back.r, true)),
      pieces: Object.fromEntries(Object.entries(PIECES).map(([k, draw]) => [k, make(p => draw(p, f.helmet))])) as Built['pieces'],
    })
  }
  return c
}

const flames = (() => { let g: BufferGeometry | undefined; return () => g ??= new Batch().cone(0xffd27a, 0.09, 0.9, { rx: -Math.PI / 2 }, 9).cone(0xff7a3d, 0.13, 0.55, { rx: -Math.PI / 2 }, 9).geometry() })()
const MUD = new Color(0x5a3a1e), fire = new MeshBasicMaterial({ vertexColors: true }), lift = new Color(0xffffff)
/** Bikes are lifted and warmed at night, so that they still stand out. Goes for every bike made after it. */
export const vehicleMood = (glow: number) => { lift.setRGB(1 + glow * 1.5, 1 + glow * 1.15, 1 + glow * 0.7) }
/**
 * Paint that gets muddy, from the bottom up and in splodges. Pure white in the shapes is painted, and how shiny each bit is
 * comes from the fourth part of its colour. `high` pretends that it's all at one height, for the rider.
 */
function muddy<T extends MeshPhongMaterial | MeshLambertMaterial>(m: T, level: { value: number }, paint?: Color, high?: number) {
  m.onBeforeCompile = shader => {
    shader.uniforms.uMud = level; shader.uniforms.uEarth = { value: MUD }; shader.uniforms.uPaint = { value: paint ?? new Color(1, 1, 1) }
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vSpot; uniform float uMud; uniform vec3 uEarth, uPaint;
      float lump(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 e = vec2(0., 1.);
        #define H(o) fract(sin(dot(i + o, vec3(12.99, 78.23, 37.72))) * 43758.55)
        return mix(mix(mix(H(e.xxx), H(e.yxx), f.x), mix(H(e.xyx), H(e.yyx), f.x), f.y), mix(mix(H(e.xxy), H(e.yxy), f.x), mix(H(e.xyy), H(e.yyy), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${paint ? 'if (vColor.r > .9995 && vColor.g > .9995 && vColor.b > .9995) diffuseColor.rgb *= uPaint;' : ''}
      float splat = lump(vSpot * 7.) * .6 + lump(vSpot * 19.) * .4, reach = uMud * 1.5 - (${high ?? 'vSpot.y'} - .2) * .62, wet = smoothstep(-.05, .05, reach - splat) * step(.001, uMud);
      diffuseColor.rgb = mix(diffuseColor.rgb, uEarth * (.8 + .4 * splat), wet * .94);`)
      .replace('#include <specularmap_fragment>', paint ? 'float specularStrength = vColor.a * (1. - wet);' : '#include <specularmap_fragment>')
  }
  m.customProgramCacheKey = () => `muddy${paint ? 1 : 0}${high ?? ''}`
  return m
}

/** Where the rider's hips are, how far forward they lean, and where hands and feet go if they aren't on the grips and pegs. */
interface Pose { z: number; y: number; lean: number; hands?: V; feet?: V; /** Both feet on one side. */ over?: V; side?: number }
const SIT: Pose = { z: 0, y: 0.09, lean: 0.52 }, STAND: Pose = { z: 0.03, y: 0.3, lean: 0.82 }, CROUCH: Pose = { z: -0.1, y: 0.14, lean: 1.12 }, FLY: Pose = { z: -0.08, y: 0.27, lean: 0.86 }
/** In the order of TRICKS in game/Bike.ts. */
const STUNTS: Pose[] = [
  { z: -0.32, y: 0.5, lean: 1.3, feet: [0.13, 1.72, -1.6] },
  { z: -0.04, y: 0.13, lean: 0.12, hands: [0.78, 2.15, -0.35] },
  { z: -0.04, y: 0.42, lean: 0.35, feet: [0.12, 1.52, 0.72] },
  { z: -0.02, y: 0.3, lean: 0.5, over: [0.62, 1.12, 0.28], side: 0.28 },
]
const one = new Vector3(), two = new Vector3(), axis = [new Vector3(), new Vector3(), new Vector3()] as const, basis = new Matrix4()

/** A motocross bike and whoever is on it: it leans, squats and gets muddy, and they stand up for the jumps, show off, and fall off. */
export class BikeModel {
  readonly root = new Group()
  private tilt = new Group(); private bike = new Group(); private chassis = new Group(); private steer = new Group(); private legs = new Group(); private arm = new Group(); private rider = new Group()
  private front: Group; private back: Group
  private bones: Record<string, Group> = {}
  private mud = { value: 0 }
  private own: (MeshPhongMaterial | MeshLambertMaterial)[]
  private flames: Mesh
  private f: Frame
  private spin = 0; private spun = 0; private roll = 0; private squat = 0; private sink = 0; private last = 0; private turned = 0; private yaw = NaN
  private pose = { ...SIT }; private trick = 0; private wild = 0
  /** Where the rider's joints are on the bike, and the rider when they aren't on it. */
  private joints = joints(); private limp?: Ragdoll
  constructor(def: BikeDef, colour: number, number: number) {
    const c = build(def.id), f = this.f = FRAMES[def.id], paint = new Color(colour)
    const phong = () => new MeshPhongMaterial({ vertexColors: true, color: lift, specular: 0x9a9a9a, shininess: 60 })
    const coat = muddy(phong(), this.mud, paint), kit = muddy(phong(), this.mud, paint, 0.75), badge = muddy(new MeshLambertMaterial({ map: roundel(number), alphaTest: 0.5, color: lift }), this.mud, undefined, 0.8)
    this.own = [coat, kit, badge]
    const add = (to: Group, s: Shapes, m = coat) => { const o = new Mesh(s.body, m); o.castShadow = o.receiveShadow = true; to.add(o); if (s.badge) to.add(new Mesh(s.badge, badge)); return to }
    add(this.chassis, c.chassis)
    // The bars turn about the line of the forks, so what's on them is moved to put that line at the middle of its own group.
    const { uy, uz } = fork(f), [hz, hy] = f.head, lean = Math.atan2(uz, -uy), turn = new Group()
    turn.position.set(0, hy, hz); turn.rotation.x = -lean; this.steer.rotation.order = 'YXZ'; turn.add(this.steer)
    const inner = new Group(); inner.rotation.x = lean
    inner.position.copy(new Vector3(0, -hy, -hz).applyAxisAngle(X, lean)); this.steer.add(inner)
    add(inner, c.steer); add(this.legs, c.legs); inner.add(this.legs)
    this.front = add(new Group(), c.front); this.front.position.set(0, f.front.r, f.front.z); this.legs.add(this.front)
    this.arm.position.set(0, f.pivot[1], f.pivot[0]); add(this.arm, c.arm)
    this.back = add(new Group(), c.back); this.back.position.set(0, f.back.r - f.pivot[1], f.back.z - f.pivot[0]); this.arm.add(this.back)
    this.chassis.add(turn, this.arm); this.bike.add(this.chassis)
    for (const name of ['torso', 'head', 'arm-', 'arm+', 'fore-', 'fore+', 'thigh-', 'thigh+', 'shin-', 'shin+']) { this.bones[name] = add(new Group(), c.pieces[name.replace(/[-+]/, '') as keyof typeof PIECES], kit); this.bones[name].matrixAutoUpdate = false; this.rider.add(this.bones[name]) }
    this.flames = new Mesh(flames(), fire); this.flames.visible = false; this.flames.position.set(def.id === 'walrus' ? 0.2 : -0.17, f.seat[1] - 0.12, f.back.z - 0.08); this.chassis.add(this.flames)
    this.tilt.add(this.bike, this.rider); this.root.add(this.tilt); this.root.rotation.order = 'YXZ'; this.rider.rotation.order = 'YXZ'
    this.sit(SIT, 0, 0)
  }
  /** On its stand, with nobody on it, for the garage. */
  park() { this.rider.visible = false; this.tilt.rotation.z = 0.16; this.steer.rotation.y = 0.28 }
  /** Hangs a limb from `a`, pointing at `b`, with its front towards `face`. */
  private hang(name: string, a: Vector3, b: Vector3, face: Vector3) {
    const [x, y, z] = axis; y.copy(a).sub(b).normalize(); x.crossVectors(y, face).normalize(); z.crossVectors(x, y)
    this.bones[name].matrix.copy(basis.makeBasis(x, y, z).setPosition(a))
  }
  /** Two bones from `a` to `b`, with the joint pushed towards `bend`. */
  private limb(names: [string, string], a: Vector3, b: Vector3, l1: number, l2: number, bend: Vector3, face: Vector3): Vector3[] {
    const way = one.copy(b).sub(a), far = Math.min(way.length(), l1 + l2 - 0.004); way.normalize()
    const end = two.copy(a).addScaledVector(way, far), k = (l1 * l1 - l2 * l2 + far * far) / (2 * far), h = Math.sqrt(Math.max(0, l1 * l1 - k * k))
    const push = bend.clone().addScaledVector(way, -bend.dot(way)).normalize(), mid = a.clone().addScaledVector(way, k).addScaledVector(push, h), tip = end.clone()
    this.hang(names[0], a, mid, face); this.hang(names[1], mid, tip, face)
    return [a, mid, tip]
  }
  /** Puts the rider together: hips on or above the seat, hands and feet where they belong, and the rest to suit. */
  private sit(p: Pose, steer: number, stunt: number, trick = this.trick) {
    const { f, bones, joints: j } = this, t = STUNTS[trick], s = stunt * stunt * (3 - 2 * stunt), z = f.seat[0] + mix(p.z, t.z, s), y = f.seat[1] - this.sink + mix(p.y, t.y, s), lean = mix(p.lean, t.lean, s), side = (t.side ?? 0) * s
    const hip = new Vector3(side * 0.3, y, z), up = new Vector3(side * 0.4, Math.cos(lean), Math.sin(lean)).normalize(), ahead = new Vector3(0, -Math.sin(lean), Math.cos(lean)), top = hip.clone().addScaledVector(up, BONES.back)
    this.hang('torso', hip, hip.clone().sub(up), ahead)
    const neck = hip.clone().addScaledVector(up, BONES.back + 0.05), nod = lean * 0.22 // they look where they're going
    this.hang('head', neck, neck.clone().sub(new Vector3(side * 0.3, Math.cos(nod), Math.sin(nod))), new Vector3(-steer * 0.35, -Math.sin(nod), Math.cos(nod)))
    j[HEAD].set(neck.x + side * 0.05, neck.y + Math.cos(nod) * 0.15, neck.z + Math.sin(nod) * 0.15)
    const { uy, uz } = fork(f), column = new Vector3(0, -uy, -uz), pivot = new Vector3(0, f.head[1] - this.sink, f.head[0])
    pair(q => {
      const name = q < 0 ? '-' : '+', grip = new Vector3(q * f.grips[0], f.grips[1] - this.sink + 0.02, f.grips[2]).sub(pivot).applyAxisAngle(column, -steer * 0.4).add(pivot)
      const hand = t.hands ? grip.lerp(new Vector3(q * t.hands[0], t.hands[1] - this.sink, t.hands[2]), s) : grip
      const foot = new Vector3(q * (f.pegs[0] - 0.02), f.pegs[1] - this.sink + 0.1, f.pegs[2])
      if (t.feet) foot.lerp(new Vector3(q * t.feet[0], t.feet[1], t.feet[2]), s); else if (t.over && q < 0) foot.lerp(new Vector3(...t.over), s)
      const shoulder = top.clone().add(new Vector3(q * BONES.shoulder, -0.03, 0)), joint = hip.clone().add(new Vector3(q * BONES.hip, 0, 0))
      const elbow = new Vector3(q * 1.1, 0.25, -0.35), knee = new Vector3(q * 0.3, 0.45 - s * (t.feet ? 0.9 : 0), 1)
      const i = q < 0 ? 0 : 1
      ;[j[SHOULDER + i], j[ELBOW + i], j[HAND + i]] = this.limb([`arm${name}`, `fore${name}`], shoulder, hand, BONES.arm, BONES.fore, elbow, ahead)
      ;[j[HIP + i], j[KNEE + i], j[FOOT + i]] = this.limb([`thigh${name}`, `shin${name}`], joint, foot, BONES.thigh, BONES.shin, knee, new Vector3(q * 0.12, 0.1, 1))
    })
    for (const b of Object.values(bones)) b.matrixWorldNeedsUpdate = true
  }
  /** Over the bars they go, and `back` (0 to 1) on again. */
  private flop(b: Bike, dt: number, back: number) {
    const { rider, tilt, bones } = this, sin = Math.sin(b.way), cos = Math.cos(b.way)
    let { limp } = this
    if (!limp) {
      limp = this.limp = new Ragdoll(); rider.updateWorldMatrix(true, false)
      this.joints.forEach((p, i) => limp!.at[i].copy(p).applyMatrix4(rider.matrixWorld))
      const side = Math.sin(b.s * 7), pace = b.v * 0.6
      limp.throw(new Vector3(sin * pace - cos * side * 1.5, 1, cos * pace + sin * side * 1.5), new Vector3(cos * 5.5 + sin * side * 2, side * 2, -sin * 5.5 + cos * side * 2))
    }
    const { track } = b, m = limp.at[HIP].clone(), { s, d, frame } = track.locate(m.x, m.z, b.s), ys = Math.sin(frame.yaw), yc = Math.cos(frame.yaw), edge = frame.half + VERGE - 0.2
    limp.step(dt, p => { // the ground under a joint, inside the bales
      const x = p.x - m.x, z = p.z - m.z, right = d - x * yc + z * ys, over = Math.max(0, Math.abs(right) - edge) * Math.sign(right)
      p.x += yc * over; p.z -= ys * over
      return track.land(s + x * ys + z * yc, right - over)
    }, 46)
    // From here on everything is where it is in the world, so the bike is taken out of it.
    tilt.updateWorldMatrix(true, false); rider.matrixAutoUpdate = false; rider.matrix.copy(tilt.matrixWorld).invert()
    let { at } = limp
    if (back) { this.sit(SIT, 0, 0); at = limp.climb(this.joints, tilt.matrixWorld, back) }
    const across = new Vector3(), up = new Vector3(), ahead = new Vector3(); facing(at, across, up, ahead)
    const hip = at[HIP].clone().add(at[HIP + 1]).multiplyScalar(0.5), neck = hip.clone().addScaledVector(up, BONES.back + 0.05), hang = (name: string, a: Vector3, z: Vector3) => this.hang(name, a, z, two.crossVectors(across, one.copy(a).sub(z)))
    this.hang('torso', hip, hip.clone().sub(up), ahead); hang('head', neck, neck.clone().multiplyScalar(2).sub(at[HEAD]))
    ;['-', '+'].forEach((q, i) => { hang('arm' + q, at[SHOULDER + i], at[ELBOW + i]); hang('fore' + q, at[ELBOW + i], at[HAND + i]); hang('thigh' + q, at[HIP + i], at[KNEE + i]); hang('shin' + q, at[KNEE + i], at[FOOT + i]) })
    for (const o of Object.values(bones)) o.matrixWorldNeedsUpdate = true
  }
  update(b: Bike, dt: number, time: number) {
    const { root, f, pose } = this, ease = (rate: number) => 1 - Math.exp(-rate * dt), speed = Math.abs(b.v)
    root.position.set(b.x, b.y, b.z); root.rotation.set(-b.pitch, b.yaw, 0)
    const swing = Math.atan2(Math.sin(b.yaw - this.yaw), Math.cos(b.yaw - this.yaw)), rate = dt && Math.abs(swing) < 0.4 ? swing / dt : 0, push = dt ? Math.max(-32, Math.min(32, (b.v - this.last) / dt)) : 0
    // (The first time, and after a reset, it has been put there, and hasn't turned.)
    this.yaw = b.yaw; this.last = b.v; this.turned += (rate - this.turned) * ease(12)
    // Lean into corners, and lay it over in the air as well.
    const want = b.flying ? b.steer * 0.55 : Math.max(-0.75, Math.min(0.75, -this.turned * Math.max(speed, 3) / 26 + b.steer * Math.min(1, speed / 12) * 0.12))
    this.roll += (want - this.roll) * ease(b.flying ? 5 : 9)
    // Suspension: up in the air, down on landing, on the brakes and in a crouch.
    const load = b.flying ? -0.07 : 0.02 + b.crouch * 0.12 + Math.min(1, speed / 25) * Math.sin(time * 31) * 0.012
    if (this.wild < 0 && !b.flying) this.squat = Math.min(0.2, 0.05 - this.wild * 0.017)
    this.wild = b.flying ? Math.min(b.vy, -0.01) : 0
    this.squat += (load - this.squat) * ease(b.flying ? 14 : 9); this.sink = this.squat
    const back = b.down ? 1 - MathUtils.smoothstep(b.down, 0, 0.3) : 0, fell = b.down ? Math.min(1, (BIKE.down - b.down) * 3.4) * (1 - back) : 0
    this.tilt.rotation.z = 0; this.bike.rotation.set(0, 0, mix(this.roll, 1.42, fell)); this.bike.position.set(0, fell * 0.16, 0); this.bike.rotation.y = fell * 0.9
    this.chassis.position.y = -this.sink; this.chassis.rotation.x = b.flying ? 0 : Math.max(-0.05, Math.min(0.05, -push * 0.0016))
    this.legs.position.set(0, this.sink * 0.9, this.sink * -0.42); this.arm.rotation.x = Math.asin(Math.max(-0.4, Math.min(0.4, this.sink / Math.abs(f.back.z - f.pivot[0]))))
    this.steer.rotation.y = b.flying ? b.steer * 0.25 - this.stuntTurn(b) : Math.max(-0.4, Math.min(0.4, -b.steer * 0.28 + Math.sin(b.way - b.yaw) * 0.8))
    this.spin += b.v * dt / f.front.r; this.spun += (b.flying ? b.throttle * 34 : b.v) * dt / f.back.r; this.front.rotation.x = this.spin; this.back.rotation.x = this.spun
    this.mud.value = b.mud

    // The rider.
    const standing = b.flying ? FLY : b.crouch > 0.05 ? CROUCH : speed > 15 && Math.abs(this.roll) < 0.25 || Math.abs(b.pitch) > 0.12 ? STAND : SIT, slack = ease(b.flying ? 9 : 12)
    for (const k of ['z', 'y', 'lean'] as const) pose[k] += (standing[k] - pose[k]) * slack
    if (b.stunt) this.trick = b.trick
    const { rider } = this
    if (b.down) this.flop(b, dt, back)
    else {
      this.limp = undefined; rider.matrixAutoUpdate = true
      rider.position.set(0, 0, 0); rider.rotation.set(0, 0, this.roll * (b.flying ? 0.9 : 0.8)); this.sit(pose, b.flying ? 0 : b.steer, b.stunt)
    }
    this.flames.visible = b.boosting; if (b.boosting) this.flames.scale.set(1, 1, 1 + 0.1 * Math.sin(time * 70))
  }
  private stuntTurn(b: Bike) { return b.stunt * (b.trick === 1 ? 0.3 : 0) }
  dispose() { for (const m of this.own) m.dispose() } // the shapes are shared, and stay
}
const X = new Vector3(1, 0, 0)
