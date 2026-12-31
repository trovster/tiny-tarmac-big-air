import { BufferAttribute, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3 } from 'three'
import type { Material } from 'three'
import { grid } from '../game/Race'
import { glow } from '../game/Effects'
import { flight } from '../game/Driver'
import { plot, racingLine, SKIRT, VERGE } from '../game/Track'
import type { Track } from '../game/Track'
import type { Place } from '../game/Tracks'
import { Batch, flat, Grid, seeded, shade } from '../Shapes'
import type { Colour } from '../Shapes'
import { redTruck } from '../models'
import { LAND, scatter } from './scenery'
import type { Kit, Pick, Plot } from './scenery'

const YELLOW = 0xffbe3d, INK = 0x24262c, OWN = 0x8fd3f0, GREEN = 0x1f5a48, RED = 0xd8352c, WHITE = 0xf3ead6
const MUD = 0x4d3119, WATER = 0x5f8fa0
const FLAGS = [OWN, YELLOW, 0x9fd13f, WHITE, 0xff8f7a]
/** Heights of the flat things on the track, over the ground itself (m): the dirt, then what's on it. */
const Y = { road: 0.06, on: 0.085, mark: 0.1 }
const CELL = 12, OUT = 6 // size of a plot of land (m), and how many of them are drawn outside the track
type XYZ = [number, number, number]
/** Miles an hour, for each metre a second. */
export const MPH = 2.237

/** Everything that stands still: the road, the jumps, whatever is keeping people off it, and the countryside round it. */
export class Venue {
  readonly root = new Group()
  private leafMaterial = flat()
  private glassMaterial = new MeshLambertMaterial({ vertexColors: true })
  private pools?: InstancedMesh
  private crowd!: Crowd
  readonly track: Track
  /** Where the red truck from the delivery games is parked: beside the road, on every track. */
  truck?: { x: number; z: number; yaw: number }
  /** Beside the start, looking at it. */
  private stand?: { x: number; z: number; yaw: number }
  private gate = new Group()
  /** Where the dirt is modelled, as distances round the lap: closer together where it isn't flat. */
  private rows: number[] = []
  private lamps: { x: number; y: number; z: number }[] = []

  private constructor(track: Track) { this.track = track }
  /** Builds a venue in slices of a few milliseconds at most, so that it can go up while something else is on the screen. */
  static *build(track: Track): Generator<void, Venue> {
    yield* plot(track)
    const c = new Venue(track), rand = seeded(track.def.id.length * 977 + 13), pick: Pick = list => list[Math.floor(rand() * list.length)]
    const kit: Kit = { ground: new Grid(50), solid: new Grid(50), leaves: new Grid(50), glass: new Grid(50), rand, pick }
    c.stand = c.grandstand(kit); c.truck = c.space()
    if (c.truck) redTruck(kit.solid.put(c.truck, c.truck.yaw + 0.04))
    yield* c.dirt(kit); yield* c.barriers(kit); c.signs(kit); c.start()
    yield* c.roadside(kit)
    yield* c.land(kit)
    c.crowd = new Crowd(c.stands(rand), rand); yield
    for (const [grid, material, cast] of [[kit.ground, flat(), false], [kit.solid, flat(), true], [kit.leaves, c.leafMaterial, true], [kit.glass, c.glassMaterial, false]] as const) for (const m of grid.meshes(material, cast)) { if (grid === kit.ground) m.renderOrder = -2; c.root.add(m); yield }
    c.root.add(c.crowd.root); c.lettering()
    return c
  }
  /** leaves: tint for every tree. glow: how brightly the windows and lamps are lit, 0 to 1. */
  mood(leaves: number, light: number) {
    this.leafMaterial.color.set(leaves).multiplyScalar(1 + light * 0.5)
    this.glassMaterial.color.set(light > 0.4 ? 0x6b5a48 : 0xffffff)
    this.glassMaterial.emissive.set(0xffc877).multiplyScalar(light)
    if (light < 0.4 || this.pools) return
    const m = new Matrix4()
    this.pools = new InstancedMesh(new PlaneGeometry(30, 30).rotateX(-Math.PI / 2), glow(128, 128, 0xffd9a0, (u, v) => 0.05 * light * Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 2) ** 1.5), this.lamps.length)
    // Straight after the ground, and before everything that stands on it: berms can't cut them off, and they don't fog the bikes.
    Object.assign(this.pools.material, { depthTest: false, transparent: false }); this.pools.renderOrder = -1
    this.lamps.forEach((l, i) => this.pools!.setMatrixAt(i, m.makeTranslation(l.x, l.y + 0.16, l.z)))
    this.pools.frustumCulled = false; this.root.add(this.pools)
  }
  /** Puts the gate up, or down, at once. */
  shut(on: boolean) { this.gate.rotation.x = on ? 0 : 1.5 }
  update(time: number, dt: number, open: boolean) {
    this.crowd.update(time)
    this.gate.rotation.x += ((open ? 1.5 : 0) - this.gate.rotation.x) * (1 - Math.exp(-16 * dt))
  }

  /** How far a place is outside the barriers (m). */
  private outside(x: number, z: number) { return this.track.outside(x, z) }
  /** A place on the track and how high it is there. */
  private spot(s: number, d: number, lift = 0): XYZ { const p = this.track.beside(s, d); return [p.x, this.track.land(s, d) + lift, p.z] }
  /** Lays a strip along the dirt, over every bump in it, between two of `rows`. */
  private drape(b: Batch, colour: Colour, from: number, to: number, left: (row: number) => number, right: (row: number) => number, lift: number) {
    const { rows } = this, n = rows.length, pos: number[] = [], at = (k: number, f: (row: number) => number) => this.spot(rows[(k + n) % n], f((k + n) % n), lift)
    for (let k = from; k < to; k++) { const a = at(k, left), c = at(k, right), e = at(k + 1, right), g = at(k + 1, left); pos.push(...a, ...e, ...g, ...a, ...c, ...e) }
    b.add(triangles(pos), colour)
  }
  private *dirt({ ground, solid, rand }: Kit) {
    const { track } = this, { def, length, mounds } = track, line = racingLine(track), land = LAND[def.place], earth = land.earth, rows = this.rows
    for (let s = 0; s < length - 0.3;) { rows.push(s); const near = mounds.some(m => s > m.from - 1 && s < m.to), next = s + (near ? 0.5 : Math.abs(track.at(s).bank) > 0.02 ? 0.8 : 1.2), edge = mounds.flatMap(m => [m.from, m.lip, m.lip + 0.02]).find(e => e > s + 0.01 && e < next); s = edge ?? next }
    const n = rows.length, tones = [0.94, 0.97, 1, 1.03, 1.06].map(v => shade(earth, v)), banks = [0.86, 0.94, 1.02].map(v => shade(land.verge, v)), pale = shade(earth, 1.5), ACROSS = 13
    // The ground itself: the dirt, and sides that slope down to the grass.
    for (let i = 0; i < n;) {
      yield
      const j = Math.min(n, i + 24), lots = new Map<Colour, number[]>(), mid = track.at(rows[i]), b = ground.at(mid.x, mid.z); b.offset = undefined
      const cut = (s: number) => { const half = track.at(s).half + 0.1, out = half + VERGE + 0.4; return [-out - SKIRT, -out - SKIRT * 0.5, -out, ...Array.from({ length: ACROSS + 1 }, (_, k) => -half + 2 * half * k / ACROSS), out, out + SKIRT * 0.5, out + SKIRT].map((d, k, all) => this.spot(s, d, k && k < all.length - 1 ? Y.road : 0.01)) }
      let last = cut(rows[i])
      for (let k = i; k < j; k++) {
        const next = cut(rows[(k + 1) % n]), s = rows[k], lip = mounds.some(m => s < m.lip && s > m.lip - 0.75 && m.kind !== 'rollers' && m.kind !== 'whoops')
        for (let c = 0; c < next.length - 1; c++) {
          const on = c >= 3 && c < 3 + ACROSS, colour = on ? lip ? pale : tones[Math.floor(rand() * 5)] : banks[Math.floor(rand() * 3)]
          let lot = lots.get(colour); if (!lot) lots.set(colour, lot = [])
          lot.push(...last[c], ...next[c + 1], ...next[c], ...last[c], ...last[c + 1], ...next[c + 1])
        }
        last = next
      }
      for (const [colour, pos] of lots) b.add(triangles(pos), colour)
      // Scrapes, ruts where everybody rides, and a ridge of loose stuff along the edges.
      const off = (k: number) => line.offset[track.index(rows[(k + n) % n])]
      for (let k = 0; k < 9; k++) { const w = 0.2 + rand() * 1.1, half = mid.half - 0.8, o = (rand() - 0.5) * 2 * (half - w), a = i + Math.floor(rand() * 18), l = 2 + Math.floor(rand() * 7); this.drape(b, shade(earth, 0.8 + rand() * 0.36), a, a + l, () => o - w / 2, () => o + w / 2, 0.075 + k * 0.001) }
      for (const [o, w, dark] of [[-0.75, 0.2, 0.72], [0, 0.26, 0.64], [0.6, 0.15, 0.74]]) this.drape(b, shade(earth, dark), i, j, k => off(k) + o + Math.sin(rows[k] * 0.21 + o * 5) * 0.22 - w, k => off(k) + o + Math.sin(rows[k] * 0.21 + o * 5) * 0.22 + w, 0.088)
      for (let k = i; k < j; k += 2) for (const s of [-1, 1]) {
        if (rand() < 0.4) continue
        const p = this.spot(rows[k], s * (track.at(rows[k]).half + 0.15 + rand() * 0.6))
        solid.at(p[0], p[2]).blob(shade(earth, 0.8 + rand() * 0.3), 0.14 + rand() * 0.38, { y: p[1] + 0.02, sy: 0.28, ry: rand() * 6 }, 0)
      }
      i = j
    }
    // A line of sawdust along the top of every take-off.
    for (const m of mounds) if (m.kind !== 'rollers' && m.kind !== 'whoops') {
      const { half, x, z } = track.at(m.lip), b = ground.at(x, z), pos: number[] = []; b.offset = undefined
      for (let k = 0; k < 12; k++) { const d = (i: number) => -half + 2 * half * i / 12, at = (s: number, i: number) => this.spot(s, d(i), 0.1), [p, q, r, t] = [at(m.lip - 0.5, k), at(m.lip - 0.5, k + 1), at(m.lip - 0.04, k + 1), at(m.lip - 0.04, k)]; pos.push(...p, ...q, ...r, ...p, ...r, ...t) }
      b.add(triangles(pos), 0xf3ead6)
    }
    // Mud and water, in layers with a wobbly edge.
    for (const p of track.puddles) {
      const f = track.beside(p.s, p.d), b = ground.put(f, f.yaw), wave = [rand() * 6, rand() * 6]
      const splash = (colour: Color, size: number, y: number, x = 0, z = 0) => b.poly(colour, Array.from({ length: 30 }, (_, i) => { const a = i / 30 * Math.PI * 2, r = size * (1 + 0.07 * Math.sin(a * 3 + wave[0]) + 0.05 * Math.sin(a * 7 + wave[1])); return [Math.cos(a) * r * p.width / 2 + x, Math.sin(a) * r * p.length / 2 + z] as [number, number] }), { y })
      const wet = p.kind === 'water', on = Y.on + 0.03
      splash(shade(wet ? earth : earth, 0.68), 1.1, on); splash(new Color(wet ? WATER : MUD), 1, on + 0.004)
      splash(shade(wet ? WATER : MUD, wet ? 1.14 : 0.8), 0.62, on + 0.008, p.width * 0.05, -p.length * 0.05)
      for (let k = 0; k < 7; k++) b.quad(shade(wet ? WATER : MUD, wet ? 1.6 : 1.7), 0.08 + rand() * 0.14, 0.6 + rand() * p.length * 0.16, (rand() - 0.5) * p.width * 0.6, (rand() - 0.5) * p.length * 0.6, on + 0.012)
      if (!wet) for (let k = 0; k < 18; k++) { const a = rand() * Math.PI * 2, r = 1 + rand() * 0.16; solid.put(f, f.yaw).blob(shade(MUD, 0.8 + rand() * 0.5), 0.12 + rand() * 0.2, { x: Math.cos(a) * r * p.width / 2, y: 0.05, z: Math.sin(a) * r * p.length / 2, sy: 0.4 }, 0) }
      yield
    }
    // The line, in sawdust.
    const f = track.at(0), b = ground.at(f.x, f.z); b.offset = undefined
    const across = Math.floor((f.half * 2 - 0.4) / 0.9)
    for (let row = 0; row < 2; row++) for (let k = 0; k < across; k++) { const p = track.beside(0.45 + row * 0.9, (k - (across - 1) / 2) * 0.9); b.quad((row + k) % 2 ? INK : 0xffffff, 0.9, 0.9, p.x, p.z, Y.mark, p.yaw) }
  }

  private *barriers({ solid, rand }: Kit) {
    const { track } = this, { step, points, def } = track, n = points.length, every = 2
    const bend = (i: number) => track.bends.some(b => track.lap(i * step - b.from + 3) < b.to - b.from + 10)
    for (const side of [-1, 1]) for (let i = 0; i < n; i += every) {
      if (i % 60 === 0) yield
      const at = (k: number) => this.spot((k % n) * step, side * (points[k % n].half + VERGE + 0.3)), a = at(i), c = at(i + every), flat = Math.hypot(c[0] - a[0], c[2] - a[2]), rise = Math.atan2(c[1] - a[1], flat), l = Math.hypot(flat, c[1] - a[1]) + 0.06
      const b = solid.at((a[0] + c[0]) / 2, (a[2] + c[2]) / 2), k = Math.floor(i / every)
      b.offset = { x: (a[0] + c[0]) / 2, y: (a[1] + c[1]) / 2, z: (a[2] + c[2]) / 2, ry: Math.atan2(c[0] - a[0], c[2] - a[2]), rx: -rise }
      if (bend(i)) { // padding, in the colours of whoever paid for it
        const colour = [OWN, WHITE, 0x3f7fd0, WHITE][Math.floor(k / 2) % 4]
        b.add(new CylinderGeometry(0.42, 0.42, l - 0.08, 10).rotateX(Math.PI / 2), colour, { y: 0.4 }).add(new CylinderGeometry(0.34, 0.34, l - 0.08, 10).rotateX(Math.PI / 2), shade(colour, 0.9), { y: 0.98 })
      } else wall(b, def.place, k, l, rand)
    }
  }
  /** A board before each big jump, with the speed that lands it (mph), and a flag on each side of every lip. */
  private signs({ solid }: Kit) {
    const { track } = this
    for (const m of track.mounds) {
      const small = m.kind === 'whoops' || m.kind === 'rollers'
      for (const side of [-1, 1]) { const s = small ? m.from + 1 : m.lip - 0.3, d = side * (track.at(s).half + VERGE - 0.4), [x, y, z] = this.spot(s, d), b = solid.put({ x, z }, track.at(s).yaw, y); b.cylinder(WHITE, 0.05, 1.7, {}, 6).box(small ? YELLOW : RED, 0.04, 0.5, 0.72, { y: 1.18, z: -0.38 }) }
      const speed = landing(track, m.lip), s = Math.max(m.lip - 17, m.from - 7), side = track.bends[0].side, [x, y, z] = this.spot(s, -side * (track.at(s).half + VERGE + 1.7)), { yaw } = track.at(s)
      if (small || this.near(this.truck, x, z, 6)) continue
      const b = solid.put({ x, z }, yaw, y); for (const o of [-0.75, 0.75]) b.box(0x3b4048, 0.12, 1.9, 0.12, { x: o, z: 0.1 })
      b.box(INK, 2.5, 1.75, 0.12, { y: 1.3, z: 0.08, rx: 0.4 }); this.board(String(Math.round(speed * MPH)), { x, y, z }, yaw)
    }
  }
  private board(text: string, { x, y, z }: { x: number; y: number; z: number }, yaw: number) {
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, map = new CanvasTexture(canvas)
    canvas.width = 340; canvas.height = 236; map.colorSpace = SRGBColorSpace; map.anisotropy = 8
    void document.fonts.load('italic 900 150px Barlow').then(() => {
      ctx.fillStyle = '#ffbe3d'; ctx.fillRect(0, 0, 340, 236); ctx.fillStyle = '#26272d'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.font = 'italic 900 178px Barlow, sans-serif'; ctx.fillText(text, 162, 108); ctx.font = '700 46px Barlow, sans-serif'; ctx.fillText('MPH', 170, 206)
      map.needsUpdate = true
    })
    const m = new Mesh(new PlaneGeometry(2.36, 1.62), new MeshBasicMaterial({ map, side: DoubleSide })), g = new Group()
    m.position.set(0, 2.12, -0.04); m.rotation.set(-0.4, Math.PI, 0, 'YXZ'); g.position.set(x, y, z); g.rotation.y = yaw; g.add(m); this.root.add(g)
  }
  /** The start: a gate for each bike, which drops, and a rail behind. */
  private start() {
    const { track } = this, slots = Array.from({ length: 6 }, (_, k) => grid(k, 1)), p = track.beside(slots[0].s + 1.75, 0), b = new Batch(), post = new Batch()
    for (const { d } of slots) for (const o of [-0.8, 0, 0.8]) { b.box(o ? 0xd9dde2 : RED, 0.09, 0.95, 0.07, { x: -d + o }); if (o) b.box(0xd9dde2, 0.8, 0.09, 0.07, { x: -d + o / 2, y: 0.86 }) }
    b.cylinder(0x3b4048, 0.07, 14.4, { x: 7.2, rz: Math.PI / 2 }, 8); post.box(0x8f959d, 15, 0.12, 0.5, { z: 0 })
    for (const { d, s } of slots) { const e = s - slots[0].s; post.box(0xb98a57, 0.12, 0.3, 3, { x: -d + 1.2, z: e - 1.6 }) }
    post.box(0xb98a57, 14.6, 0.34, 0.2, { z: -3.9 })
    const yard = new Group(), g = b.mesh(); yard.add(this.gate, post.mesh()); this.gate.add(g); this.gate.position.y = 0.12; yard.position.set(p.x, Y.road, p.z); yard.rotation.y = p.yaw; this.root.add(yard)
  }

  /** A stand full of people beside the start, on the outside of it. */
  private grandstand({ solid, rand }: Kit) {
    const { track } = this, side = -track.bends[0].side
    for (const s of [-12, 4, 20]) {
      const d = side * (track.at(0).half + VERGE + 8.6), p = track.beside(s, d)
      if ([-11, 0, 11].some(o => [-4, 4].some(q => { const e = track.beside(s + o, d + q); return this.outside(e.x, e.z) < 3 }))) continue
      const yaw = p.yaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2), b = solid.put(p, yaw), seats = [RED, WHITE, OWN, 0x3f7fd0] // looks at the road, which is along its +z
      for (let row = 0; row < 5; row++) {
        b.box(row % 2 ? 0x8f959d : 0x9da3aa, 21, 0.55 * (row + 1), 1.25, { z: 2.4 - row * 1.25 })
        for (let k = 0; k < 25; k++) {
          const x = -9.6 + k * 0.8, y = 0.55 * (row + 1), z = 2.3 - row * 1.25
          b.box(seats[Math.floor(k / 7) % 4], 0.6, 0.12, 0.5, { x, y, z })
          if (rand() < 0.74) b.cylinder([0xff8f7a, 0x3f7fd0, YELLOW, 0x37b78c, WHITE, 0x8d5bd1, 0x5a6470][Math.floor(rand() * 7)], 0.27, 0.62, { x, y: y + 0.12, z }, 6, 0.2).blob([0xf0c9a4, 0xc98f62, 0x8a5a3c, 0x5b3b29][Math.floor(rand() * 4)], 0.2, { x, y: y + 0.92, z })
        }
      }
      for (const x of [-10.4, 10.4]) b.box(0x3b4048, 0.2, 5.8, 0.2, { x, z: -3.6 }).box(0x3b4048, 0.2, 5.2, 0.2, { x, z: -1.4 })
      for (let k = 0; k < 10; k++) b.box(k % 2 ? WHITE : GREEN, 2.14, 0.12, 4.2, { x: -9.63 + k * 2.14, y: 5.5, z: -2.9, rx: -0.12 })
      return { ...p, yaw }
    }
  }

  /** The first place with room for a truck beside a straight, a bit further round on each track. */
  private space() {
    const { track } = this, { def } = track, all = Math.floor((track.length - 22) / 11), from = Math.floor(all * (0.25 + def.id.length % 4 * 0.15))
    for (let i = 0; i < all; i++) for (const side of [1, -1]) {
      const s = 14 + ((from + i) % all + 0.5) * 11, edge = track.edge(s)
      if (s < 60 || s > track.length - 60 || [-6, 0, 6].some(o => track.at(s + o).curve)) continue
      if ([-4.2, 0, 4.2].flatMap(o => [1.6, 4.8].map(d => track.beside(s + o, side * (edge + d)))).every(({ x, z }) => this.outside(x, z) > 1 && !this.near(this.stand, x, z, 15))) return track.beside(s, side * (edge + 3.4))
    }
  }
  private near(p: { x: number; z: number } | undefined, x: number, z: number, room: number) { return !!p && Math.hypot(p.x - x, p.z - z) < room }
  private blocked(x: number, z: number, room: number) { return this.near(this.truck, x, z, room) || !!this.stand && this.near(this.stand, x, z, room + 7) }
  /** Lamps, trees, flags, bunting and the start arch. */
  private *roadside(kit: Kit) {
    const { track } = this, { def } = track, { solid, rand } = kit, dark = def.light === 'night' || def.light === 'rain', land = LAND[def.place]
    let k = 0
    for (let s = 12; s < track.length - 8; s += 9, k++) for (const side of [-1, 1]) {
      if (side < 0) yield
      const edge = track.edge(s), lamp = (k + (side > 0 ? 1 : 0)) % (dark ? 2 : 4) === 0, out = side * (edge + (lamp ? 1.6 : 2.4)), p = track.beside(s, out), y = track.land(s, out), yaw = p.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2) + Math.PI // facing the road
      if (this.outside(p.x, p.z) < 1.2 || this.blocked(p.x, p.z, 7)) continue
      if (lamp) { // a floodlight on a mast
        const b = solid.put(p, yaw, y), g = kit.glass.put(p, yaw, y)
        b.box(0x9d9384, 0.8, 0.35, 0.8).cylinder(0x59606b, 0.12, 6.8, { y: 0.3 }, 7, 0.08).box(0x3b4048, 2.2, 0.12, 0.12, { y: 7, z: 0.1 })
        for (const x of [-0.75, 0, 0.75]) { b.box(0x3b4048, 0.62, 0.5, 0.26, { x, y: 6.8, z: 0.18, rx: 0.7 }); g.box(0xfff3d6, 0.5, 0.38, 0.05, { x, y: 6.86, z: 0.33, rx: 0.7 }) }
        this.lamps.push({ ...track.beside(s, side * (edge - 4)), y: track.land(s, side * (edge - 4)) })
      } else if (rand() < 0.3) feather(solid.put(p, p.yaw + (rand() - 0.5) * 0.5, y), FLAGS[Math.floor(rand() * FLAGS.length)])
      else if (rand() < land.trees) land.tree(kit, p.x, p.z, 0.8 + rand() * 0.35)
    }
    // Bunting over the straights.
    for (let s = 50; s < track.length - 40; s += 58) {
      if ([-6, 0, 6].some(o => track.at(s + o).curve) || [-14, -7, 0, 7, 14].some(o => track.height(s + o))) continue
      const { yaw } = track.at(s), span = track.edge(s) + 0.8
      if ([-span, span].some(o => { const p = track.beside(s, o); return this.outside(p.x, p.z) < 0.5 })) continue
      for (const o of [-span, span]) { const p = track.beside(s, o); solid.at(p.x, p.z).cylinder(0xe9e2d2, 0.09, 6.4, {}, 6).blob(YELLOW, 0.2, { y: 6.5 }) }
      const count = Math.round(span * 2 / 0.95)
      for (let i = 0; i < count; i++) {
        const u = (i + 0.5) / count, p = track.beside(s, -span + 2 * span * u), y = 6.3 - Math.sin(Math.PI * u) * 1.1
        solid.at(p.x, p.z).add(FLAG, FLAGS[i % FLAGS.length], { x: 0, y: y - 0.35, z: 0, ry: yaw, rx: 0.9, sx: 0.36, sy: 0.75, sz: 0.05 })
        solid.at(p.x, p.z).box(0xe9e2d2, 1, 0.04, 0.04, { y, ry: yaw })
      }
    }
    // An inflatable arch over the start, just past the line so that it doesn't hide the grid.
    const s = 7, g = track.beside(s, 0), b = solid.put(g, g.yaw), w = track.edge(s) + 1.1, parts = 15
    for (let i = 0; i < parts; i++) {
      const a = i / parts * Math.PI, c = (i + 1) / parts * Math.PI, X = (v: number) => -Math.cos(v) * w, H = (v: number) => Math.sin(v) ** 0.55 * 5.6, l = Math.hypot(X(c) - X(a), H(c) - H(a))
      b.cylinder(i % 2 ? 0x2b2c33 : OWN, 0.62, l + 0.3, { x: X(a), y: H(a), rz: -Math.atan2(X(c) - X(a), H(c) - H(a)) }, 12)
    }
    for (const o of [-w, w]) b.box(0x6d717a, 1.7, 0.5, 1.7, { x: o })
  }

  /** Fills the map with whatever this place has, wherever the road isn't. */
  private *land(kit: Kit) {
    const { track } = this, all = track.points, xs = all.map(p => p.x), zs = all.map(p => p.z)
    const c0 = Math.floor(Math.min(...xs) / CELL) - OUT, c1 = Math.ceil(Math.max(...xs) / CELL) + OUT, r0 = Math.floor(Math.min(...zs) / CELL) - OUT, r1 = Math.ceil(Math.max(...zs) / CELL) + OUT
    const plots: Plot[] = [], kept = [this.truck && { ...this.truck, room: 7 }, this.stand && { ...this.stand, room: 13 }]
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      let gap = Infinity // from the barriers to the nearest edge of the plot (m)
      for (const p of all) { const dx = Math.max(Math.abs(p.x - c * CELL) - CELL / 2, 0), dz = Math.max(Math.abs(p.z - r * CELL) - CELL / 2, 0); gap = Math.min(gap, Math.hypot(dx, dz) - p.half - VERGE) }
      plots.push({ c, r, x: c * CELL, z: r * CELL, gap, used: gap < 3.6 || kept.some(k => k && Math.max(Math.abs(k.x - c * CELL), Math.abs(k.z - r * CELL)) < k.room + CELL / 2) })
      if (plots.length % 40 === 0) yield
    }
    yield* scatter(kit, track.def.place, plots, CELL, (x, z) => this.outside(x, z) > 3 && !this.blocked(x, z, 6))
  }

  /** Where people stand: all along the start, round the outside of the corners, and wherever somebody might leave the ground. */
  private stands(rand: () => number) {
    const { track } = this, spots: Spot[] = []
    const row = (from: number, to: number, side: number, each: number) => { for (let s = from; s < to; s += each) for (const back of [0, 1.1]) {
      if (rand() < 0.25) continue
      const at = s + rand() * 0.5, d = side * (track.edge(s) + 1.3 + back + rand() * 0.3), p = track.beside(at, d)
      if (!this.near(this.truck, p.x, p.z, 6) && this.outside(p.x, p.z) > 1) spots.push({ x: p.x, y: track.land(at, d), z: p.z, yaw: p.yaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2) })
    } }
    row(-34, 26, -1, 1.15); row(-34, 26, 1, 1.15)
    for (const b of track.bends) { const mid = (b.from + b.to) / 2; row(mid - 14, b.to - 6, -b.side, 1.3); row(mid - 4, mid + 4, b.side, 1.5) }
    for (const [i, m] of track.mounds.entries()) row(m.lip + 2, m.land + 4, i % 2 ? 1 : -1, 1.5)
    return spots
  }
  /** Lettering on the flat bits, once the font has loaded. */
  private lettering() {
    const { track } = this, texts = ['BIG AIR', 'MIND YOUR HEAD', 'NO DIVING', 'THIS WAY DOWN', 'TOO FAST']
    void document.fonts.load('italic 900 100px Barlow').then(() => {
      let k = 0
      for (let s = 12; s < track.length - 50; s += 4) {
        if ([-5, 0, 5].some(o => track.at(s + o).curve || track.height(s + o)) || track.puddles.some(p => Math.abs(p.s - s) < 9)) continue
        const p = track.beside(s, 0), t = texts[k++ % texts.length]
        this.root.add(words(t, '#fff6e4', Math.min(track.at(s).half * 1.7, t.length * 1.3), p.x, p.z, p.yaw + Math.PI, Y.mark + 0.03)); s += 60
      }
    })
  }
  dispose() { dispose(this.root) }
}
/** The fastest a jump can be taken, and still come down softly (m/s). */
export function landing(track: Track, lip: number) { let best = 0; for (let v = 12; v <= 34; v += 0.25) if (flight(track, lip, v).hit < 5) best = v; return best }
const triangles = (pos: number[]) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); return g }
/** One flag of the bunting, hanging point down. */
const FLAG = new ConeGeometry(1, 1, 3).rotateX(Math.PI)
/** A tall flag shaped like a feather, for somebody's sponsor. */
function feather(b: Batch, colour: number) {
  b.cylinder(0x3b4048, 0.05, 4.6, {}, 5).box(0x6d717a, 0.9, 0.08, 0.9)
  for (let i = 0; i < 6; i++) b.box(i % 5 === 3 ? WHITE : colour, 0.05, 0.62, [0.5, 0.95, 1.05, 1.05, 1, 0.7][i], { y: 0.9 + i * 0.6, z: [0.5, 0.95, 1.05, 1.05, 1, 0.7][i] / 2 })
}
/** What lines the straights, which depends on what the place had lying about. */
function wall(b: Batch, place: Place, k: number, l: number, rand: () => number) {
  switch (place) {
    case 'farm': b.box(shade(0xd9b45f, 0.92 + rand() * 0.16), 0.8, 0.72, l - 0.04); for (const v of [-0.25, 0.25]) b.box(0x8a5f3a, 0.82, 0.74, 0.05, { z: v * l }); if (k % 5 === 0) b.box(shade(0xd9b45f, 1.06), 0.76, 0.6, l * 0.8, { y: 0.72, ry: 0.1 }); break
    case 'quarry': b.taper(k % 4 === 0 ? RED : shade(0xb9b2a5, 0.94 + rand() * 0.12), 0.75, 0.3, l, 0.44, l).box(k % 4 === 0 ? RED : shade(0xb9b2a5, 1.05), 0.3, 0.62, l - 0.04, { y: 0.28 }); break
    case 'forest': for (const [x, y, r] of [[-0.26, 0.26, 0.27], [0.26, 0.26, 0.25], [0, 0.68, 0.26]]) b.cylinder(shade(0x7a5a40, 0.86 + rand() * 0.3), r, l + 0.02, { x, y, z: -l / 2, rx: Math.PI / 2 }, 8); break
    case 'beach': b.cylinder(0x9a7b5c, 0.07, 1.35, { z: -l / 2 }, 6); for (let i = 0; i < 4; i++) b.box([OWN, WHITE, 0xff8f7a, WHITE, YELLOW, WHITE][(k * 4 + i) % 6], 0.05, 1.05, l / 4, { y: 0.12, z: -l / 2 + (i + 0.5) * l / 4 }); break
    case 'valley': b.box(shade(0x6f7880, 0.9 + rand() * 0.2), 0.62, 0.34, l).box(shade(0x7d868d, 0.88 + rand() * 0.24), 0.54, 0.3, l, { y: 0.34 }); for (let i = 0; i < 6; i++) b.box(shade(0x6a737c, 0.85 + rand() * 0.35), 0.5, 0.26, l / 6.4, { y: 0.63, z: -l / 2 + (i + 0.5) * l / 6, rx: 0.2, rz: (rand() - 0.5) * 0.1 }); break
    case 'stadium': { const ad = [OWN, INK, YELLOW, 0x3f7fd0][Math.floor(k / 4) % 4]; b.box(ad, 0.18, 0.95, l).box(0xe9e2d2, 0.26, 0.1, l, { y: 0.93 }).box(0x8f959d, 0.5, 0.14, l) }
  }
}

interface Spot { x: number; y: number; z: number; yaw: number }
/** Everyone who came to watch. They bounce. */
class Crowd {
  readonly root = new Group()
  private bodies: InstancedMesh
  private heads: InstancedMesh
  private people: { x: number; y: number; z: number; yaw: number; size: number; beat: number; jump: number }[]
  constructor(spots: Spot[], rand: () => number) {
    const b = new Batch(), h = new Batch(), tint = new Color()
    b.cylinder(0xffffff, 0.32, 0.95, {}, 7, 0.24).box(0xffffff, 0.86, 0.2, 0.22, { y: 0.66, z: 0.12, rx: -0.3 })
    h.blob(0xffffff, 0.25, { y: 1.16 })
    this.bodies = new InstancedMesh(b.geometry(), flat(), spots.length); this.heads = new InstancedMesh(h.geometry(), flat(), spots.length)
    this.people = spots.map(s => ({ ...s, size: 0.72 + rand() * 0.24, beat: rand() * 6, jump: rand() < 0.5 ? 0.12 + rand() * 0.3 : 0 }))
    spots.forEach((_, i) => {
      this.bodies.setColorAt(i, tint.set([0xff8f7a, 0x3f7fd0, YELLOW, 0x37b78c, WHITE, 0x8d5bd1, 0x5a6470, 0xf27fb2][Math.floor(rand() * 8)]))
      this.heads.setColorAt(i, tint.set([0xf0c9a4, 0xc98f62, 0x8a5a3c, 0x5b3b29, 0xe3b48c][Math.floor(rand() * 5)]))
    })
    this.bodies.castShadow = true
    for (const m of [this.bodies, this.heads]) m.frustumCulled = false
    this.root.add(this.bodies, this.heads); this.update(0)
  }
  private m = new Matrix4(); private q = new Quaternion(); private p = new Vector3(); private s = new Vector3()
  update(time: number) {
    const { m, q, p, s } = this
    this.people.forEach((o, i) => {
      m.compose(p.set(o.x, o.y + o.jump * Math.abs(Math.sin(time * 5 + o.beat)), o.z), q.setFromAxisAngle(UP, o.yaw), s.setScalar(o.size))
      this.bodies.setMatrixAt(i, m); this.heads.setMatrixAt(i, m)
    })
    this.bodies.instanceMatrix.needsUpdate = this.heads.instanceMatrix.needsUpdate = true
  }
}
const UP = new Vector3(0, 1, 0)

/** Worn painted lettering that lies on the ground. */
export function words(text: string, colour: string, width: number, x: number, z: number, ry: number, y = 0.02) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, font = 'italic 900 150px Barlow, sans-serif'
  ctx.font = font
  canvas.width = Math.ceil(ctx.measureText(text).width) + 30; canvas.height = 150
  ctx.font = font; ctx.fillStyle = colour; ctx.textBaseline = 'middle'; ctx.fillText(text, 15, 80)
  ctx.globalCompositeOperation = 'destination-out'
  const rand = seeded(text.length * 97 + 5)
  for (let i = 0; i < canvas.width / 5; i++) ctx.fillRect(rand() * canvas.width, rand() * 150, 3 + rand() * 16, 2 + rand() * 4)
  const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.anisotropy = 4
  const m = new Mesh(new PlaneGeometry(width, width * canvas.height / canvas.width).rotateX(-Math.PI / 2), new MeshLambertMaterial({ map, transparent: true, depthWrite: false, opacity: 0.85 }))
  m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true
  return m
}

export const dispose = (root: Group) => root.traverse(o => {
  const m = o as Mesh
  if (!m.isMesh) return
  m.geometry.dispose()
  for (const x of [m.material].flat() as Material[]) { (x as MeshBasicMaterial).map?.dispose(); x.dispose() }
})
