import { ConeGeometry, CylinderGeometry } from 'three'
import { Batch, Grid, shade } from '../Shapes'
import type { Colour } from '../Shapes'
import type { Place } from '../game/Tracks'
import { TRAFFIC } from '../models'

export type Pick = <T>(list: readonly T[]) => T
export interface Kit { ground: Grid; solid: Grid; leaves: Grid; glass: Grid; rand: () => number; pick: Pick }
/** One square of the map: its column and row, its middle, how far it is from the barriers (m), and whether something is on it. */
export interface Plot { c: number; r: number; x: number; z: number; gap: number; used: boolean }
/** Builds something with its middle at x, z, in a space `w` by `d` metres. `yaw` faces the nearest bit of road, to the nearest quarter turn. */
type Build = (kit: Kit, x: number, z: number, yaw: number, w: number, d: number) => void
/** How many plots something takes up, and how many of them there are. */
interface Piece { build: Build; w: number; d: number; count: number }
type Tree = (kit: Kit, x: number, z: number, size?: number) => void

const INK = 0x24262c, YELLOW = 0xffbe3d, RED = 0xd8352c, WHITE = 0xf3ead6, STEEL = 0x8f959d, WOOD = 0x9a7550, DARK = 0x3b4048, WATER = 0x5f8fa0, STRAW = 0xd9b45f, OWN = 0x8fd3f0
const pair = (f: (side: number) => void) => { f(-1); f(1) }

/** A leafy tree: a rough ball, with smaller ones round the crown, lighter towards the top. */
const oak: Tree = ({ solid, leaves, rand }, x, z, size = 1) => {
  const r = (1.9 + rand() * 0.9) * size, b = leaves.at(x, z), light = 0.74 + rand() * 0.16
  solid.at(x, z).cylinder(0x6b5140, 0.2, r * 1.3, {}, 6)
  b.blob(shade(0xffffff, light * 0.66), r, { y: r * 1.5, sy: 0.75, ry: rand() * 6 })
  for (let i = 0, a = rand() * 6; i < 5; i++, a += 1.26 + rand() * 0.3) {
    const q = r * (0.42 + rand() * 0.16), high = rand()
    b.blob(shade(0xffffff, light * (0.8 + high * 0.24)), q, { x: Math.cos(a) * r * 0.62, y: r * (1.75 + high * 0.35), z: Math.sin(a) * r * 0.62, sy: 0.85, ry: rand() * 6, rx: rand() })
  }
  b.blob(shade(0xffffff, light * 1.12), r * 0.5, { x: -r * 0.1, y: r * 2.2, z: -r * 0.1, sy: 0.8, ry: rand() * 6 })
}
/** A pine: skirts of branches, each smaller and lighter than the one under it. */
const pine: Tree = ({ solid, leaves, rand }, x, z, size = 1) => {
  const tall = (5.6 + rand() * 3.4) * size, wide = tall * 0.26, b = leaves.at(x, z), light = 0.5 + rand() * 0.16, tilt = (rand() - 0.5) * 0.06, layers = 5
  solid.at(x, z).cylinder(0x5e4432, 0.2, tall * 0.35, {}, 6)
  for (let i = 0; i < layers; i++) { const t = i / layers; b.cone(shade(0xffffff, light * (0.72 + t * 0.62)), wide * (1 - t * 0.74), tall * 0.36, { y: tall * (0.14 + t * 0.64), ry: rand() * 6, rz: tilt, rx: tilt }, 9) }
}
const rock = (b: Batch, colour: Colour, r: number, x: number, z: number, rand: () => number) => b.blob(shade(colour, 0.84 + rand() * 0.3), r, { x, z, y: r * 0.35, sy: 0.7 + rand() * 0.2, ry: rand() * 6, rx: rand() }, 0)
const wheels = (b: Batch, r: number, wide: number, at: [number, number][], hub: Colour = YELLOW) => { for (const [x, z] of at) b.cylinder(INK, r, wide, { x: x + wide / 2, y: r, z, rz: Math.PI / 2 }, 14).cylinder(hub, r * 0.5, wide + 0.06, { x: x + wide / 2 + 0.03, y: r, z, rz: Math.PI / 2 }, 10) }

/** A van with its side open, an awning, and somebody's car in bits underneath. */
const paddock: Build = ({ solid, ground, pick }, x, z, yaw) => {
  const b = solid.put({ x, z }, yaw), c = pick([0x3f8f86, 0x4b6fa5, 0xc98a3c, 0x7a6aa8, RED, OWN])
  ground.at(x, z).quad(0x8d8577, 11, 10.6, 0, 0, 0.026, yaw)
  b.box(WHITE, 2.5, 2.3, 6, { x: -3.4, y: 0.6 }).taper(c, 2.5, 1.1, 1.7, 2.5, 1.5, { x: -3.4, y: 0.6, z: 3.8 }).taper(0x2c3f4d, 2.4, 0.9, 1.4, 2.1, 0.7, { x: -3.4, y: 1.7, z: 3.6 }).box(c, 2.54, 0.5, 6.04, { x: -3.4, y: 1.5 })
  wheels(b, 0.45, 0.3, [[-4.6, -2], [-2.2, -2], [-4.6, 3.3], [-2.2, 3.3]], STEEL)
  for (let i = 0; i < 6; i++) b.box(i % 2 ? WHITE : c, 5.2, 0.08, 1.02, { x: 0.6, y: 2.75, z: -2.55 + i * 1.02, rz: -0.08 })
  for (const v of [-2.9, 2.9]) b.box(STEEL, 0.09, 2.6, 0.09, { x: 3.1, z: v })
  b.box(0x5a5b66, 2, 0.5, 4, { x: 0.6, y: 0.45 }).taper(pick([0x9fd13f, 0x3f7fd0, 0xff8f7a]), 1.9, 0.5, 3.9, 1.7, 3.4, { x: 0.6, y: 0.7 }).taper(0x2c3f4d, 1.7, 0.5, 2, 1.3, 1.4, { x: 0.6, y: 1.2, z: -0.3 })
  for (const [u, v] of [[-0.9, -1.4], [2.1, -1.4]]) b.box(YELLOW, 0.4, 0.45, 0.4, { x: u, z: v })
  for (let i = 0; i < 3; i++) b.cylinder(0x2b2c33, 0.42, 0.3, { x: 3.6, y: i * 0.31, z: 1.6 }, 11)
  b.box(RED, 1, 0.95, 0.6, { x: 3.7, z: -1 }).box(DARK, 1.04, 0.06, 0.64, { x: 3.7, y: 0.95, z: -1 }).cylinder(0x3f6b4f, 0.4, 1.1, { x: 3.7, z: 3 }, 10)
}
/** Rows of whatever people came in. */
const cars: Build = ({ solid, ground, rand, pick }, x, z, yaw, w, d) => {
  ground.at(x, z).quad(0x7f7a68, w - 0.6, d - 0.6, 0, 0, 0.026)
  for (let u = -w / 2 + 2; u < w / 2 - 1; u += 3) for (let v = -d / 2 + 3; v < d / 2 - 2; v += 5.8) {
    if (rand() < 0.16) continue
    const t = TRAFFIC[0], b = solid.put({ x: x + u, z: z + v }, (rand() < 0.5 ? Math.PI : 0) + (rand() - 0.5) * 0.08)
    t.build(b, pick([...t.colours, RED, 0x3f7fd0, 0x37b78c])); wheels(b, 0.42, 0.28, [[-1, -1.3], [1, -1.3], [-1, 1.3], [1, 1.3]], STEEL)
  }
  void yaw
}
/** Chips, mostly. */
const van: Build = ({ solid, glass, rand, pick }, x, z, yaw) => {
  const b = solid.put({ x, z }, yaw), c = pick([RED, 0x3f8f86, YELLOW])
  b.box(WHITE, 5, 2.3, 2.3, { y: 0.55 }).box(c, 5.04, 0.6, 2.34, { y: 0.7 }).box(DARK, 5, 0.12, 2.3, { y: 2.85 }); glass.put({ x, z }, yaw).box(0xffe2a8, 3.4, 0.95, 0.08, { y: 1.55, z: 1.14 })
  for (let i = 0; i < 8; i++) b.box(i % 2 ? 0xffffff : c, 0.5, 0.07, 1.3, { x: -1.75 + i * 0.5, y: 2.62, z: 1.7, rx: 0.3 })
  wheels(b, 0.4, 0.26, [[-1.2, 0.9], [1.2, 0.9], [-1.2, -0.9], [1.2, -0.9]], STEEL)
  b.cylinder(0xb5733c, 0.34, 1.3, { x: 1.4, y: 3, z: 0, rz: 0.1 }, 9).blob(0xd98b4a, 0.34, { x: 1.27, y: 4.3 }) // a big sausage
  for (const [u, v] of [[-2.6, 3.4], [0.2, 3.9], [2.8, 3.3]]) { b.cylinder(WHITE, 0.6, 0.07, { x: u, y: 0.8, z: v }, 10).cylinder(DARK, 0.06, 0.8, { x: u, z: v }, 6); if (rand() < 0.7) b.cylinder(pick([0x3f7fd0, 0xff8f7a, 0x37b78c]), 0.3, 0.95, { x: u + 0.9, z: v }, 7, 0.23).blob(0xc98f62, 0.24, { x: u + 0.9, y: 1.16, z: v }) }
}

/* The farm */
const barn: Build = ({ solid }, x, z, yaw, w, d) => {
  const b = solid.put({ x, z }, yaw), long = Math.max(w, d) - 4, deep = Math.min(w, d) - 3, c = 0xa8443a
  b.box(c, long, 4.2, deep).gable(0x6d6670, c, long + 0.8, 3, deep + 1.2, { y: 4.2 })
  for (let i = 0; i < 15; i++) b.box(shade(c, 0.84), 0.09, 4.2, deep + 0.06, { x: -long / 2 + (i + 0.5) * long / 15 })
  for (let i = 0; i < 9; i++) pair(s => b.box(shade(0x6d6670, 0.82), 0.1, 0.05, Math.hypot(deep / 2 + 0.6, 3), { x: -long / 2 + (i + 0.5) * long / 9, y: 5.72, z: s * (deep / 4 + 0.15), rx: s * Math.atan2(3, deep / 2 + 0.6) }))
  pair(s => { b.box(0x5a2f28, 3.6, 3.4, 0.12, { z: s * (deep / 2 + 0.04) }); for (const o of [-0.9, 0.9]) b.box(WHITE, 1.66, 0.14, 0.1, { x: o, y: 0.2, z: s * (deep / 2 + 0.12) }).box(WHITE, 1.66, 0.14, 0.1, { x: o, y: 3.1, z: s * (deep / 2 + 0.12) }).box(WHITE, 0.14, 3.3, 0.1, { x: o - 0.76, y: 0.05, z: s * (deep / 2 + 0.12), rz: -0.44 }) })
  b.cylinder(0xc4c8cc, 1.5, 7.4, { x: long / 2 + 1.9, z: -deep * 0.2 }, 16).blob(0xb1b6bb, 1.5, { x: long / 2 + 1.9, y: 7.4, z: -deep * 0.2, sy: 0.5 }) // a silo
  for (let i = 1; i < 6; i++) b.cylinder(0xa3a8ae, 1.54, 0.1, { x: long / 2 + 1.9, y: i * 1.3, z: -deep * 0.2 }, 16)
  b.box(STRAW, 1.6, 0.9, 1, { x: -long / 2 + 2, z: deep / 2 + 1.1 }).box(STRAW, 1.6, 0.9, 1, { x: -long / 2 + 3.8, z: deep / 2 + 1.2, ry: 0.2 }).box(shade(STRAW, 1.08), 1.6, 0.9, 1, { x: -long / 2 + 2.9, y: 0.9, z: deep / 2 + 1.1, ry: -0.1 })
}
const rows = (colours: Colour[], tall: number): Build => ({ ground, solid, rand }, x, z, yaw, w, d) => {
  const g = ground.at(x, z), turned = Math.abs(Math.sin(yaw)) > 0.5, long = (turned ? w : d) - 1, wide = (turned ? d : w) - 1, n = Math.floor(wide / 0.95)
  g.quad(shade(colours[0], 0.8), w - 0.4, d - 0.4, 0, 0, 0.024)
  for (let i = 0; i < n; i++) { const o = (i + 0.5) / n * wide - wide / 2, c = shade(colours[i % colours.length], 0.93 + rand() * 0.14), b = solid.at(x, z); if (tall) b.box(c, turned ? long : 0.62, tall * (0.85 + rand() * 0.3), turned ? 0.62 : long, turned ? { z: o } : { x: o }); else b.taper(c, turned ? long : 0.7, 0.2, turned ? 0.7 : long, turned ? long : 0.2, turned ? 0.2 : long, turned ? { z: o } : { x: o }) }
}
const sheep: Build = ({ solid, rand }, x, z, _, w, d) => {
  for (let i = 0; i < 9; i++) {
    const b = solid.put({ x: x + (rand() - 0.5) * (w - 3), z: z + (rand() - 0.5) * (d - 3) }, rand() * 6), black = rand() < 0.12, c = black ? 0x3a3a40 : 0xf4efe2
    b.blob(c, 0.62, { y: 0.88, sz: 1.35, sy: 0.9 }).blob(shade(c, 1.03), 0.4, { y: 1.15, z: -0.3 }).blob(0x3a3a40, 0.27, { y: 1.12, z: 0.95, sz: 1.3 })
    for (const u of [-0.28, 0.28]) for (const v of [-0.45, 0.45]) b.cylinder(0x3a3a40, 0.07, 0.5, { x: u, z: v }, 5)
  }
  fence({ solid }, x, z, w - 1, d - 1)
}
function fence({ solid }: Pick2, x: number, z: number, w: number, d: number, colour = 0x8a6b4c) {
  const b = solid.at(x, z)
  pair(s => { for (const y of [0.4, 0.85]) b.box(colour, w, 0.12, 0.07, { y, z: s * d / 2 }).box(colour, 0.07, 0.12, d, { x: s * w / 2, y }); for (let u = -w / 2; u <= w / 2 + 0.1; u += w / Math.round(w / 2.4)) b.box(shade(colour, 0.85), 0.14, 1.15, 0.14, { x: u, z: s * d / 2 }); for (let v = -d / 2; v <= d / 2 + 0.1; v += d / Math.round(d / 2.4)) b.box(shade(colour, 0.85), 0.14, 1.15, 0.14, { x: s * w / 2, z: v }) })
}
type Pick2 = { solid: Grid }
const bales: Build = ({ solid, rand }, x, z) => { for (let i = 0; i < 5; i++) { const b = solid.put({ x: x + (rand() - 0.5) * 9, z: z + (rand() - 0.5) * 9 }, rand() * 6); b.cylinder(shade(STRAW, 0.9 + rand() * 0.2), 0.95, 1.5, { x: 0.75, y: 0.95, rz: Math.PI / 2 }, 16).cylinder(shade(STRAW, 0.72), 0.55, 1.52, { x: 0.76, y: 0.95, rz: Math.PI / 2 }, 12).cylinder(shade(STRAW, 1), 0.3, 1.54, { x: 0.77, y: 0.95, rz: Math.PI / 2 }, 10) } }
const tractor: Build = ({ solid, rand }, x, z) => {
  const b = solid.put({ x, z }, rand() * 6), c = 0x3f8f4a
  b.box(DARK, 0.9, 0.5, 3.6, { y: 0.7 }).box(c, 1.1, 0.9, 2, { y: 1.1, z: 1 }).box(shade(c, 0.8), 0.9, 0.7, 0.08, { y: 1.15, z: 2.02 }).box(c, 1.5, 0.9, 1.5, { y: 1, z: -0.8 }).taper(0x2c3f4d, 1.4, 1.2, 1.4, 1.3, 1.2, { y: 1.9, z: -0.8 }).box(c, 1.6, 0.12, 1.6, { y: 3.1, z: -0.8 }).cylinder(DARK, 0.07, 1.2, { x: 0.35, y: 1.9, z: 1.2 }, 7)
  wheels(b, 0.95, 0.5, [[-1.05, -0.9], [1.05, -0.9]]); wheels(b, 0.55, 0.34, [[-0.85, 1.5], [0.85, 1.5]])
  b.box(0x8a5533, 2.1, 0.7, 3.6, { y: 0.8, z: -4.2 }).box(0x5d4029, 1.9, 0.12, 3.4, { y: 1.46, z: -4.2 }); wheels(b, 0.5, 0.3, [[-1.1, -4.4], [1.1, -4.4]], STEEL)
  for (let i = 0; i < 9; i++) b.blob(shade(0x5d4029, 0.9 + rand() * 0.4), 0.45, { x: (rand() - 0.5) * 1.3, y: 1.5, z: -5.4 + rand() * 2.6, sy: 0.6 })
}
const pond = (reeds: number): Build => (kit, x, z, _, w, d) => {
  const { ground, solid, rand } = kit, a0 = rand() * 6, edge = (k: number): [number, number][] => Array.from({ length: 26 }, (_, i) => { const a = i / 26 * Math.PI * 2, r = k * (1 + 0.1 * Math.sin(a * 3 + a0) + 0.05 * Math.sin(a * 5)); return [Math.cos(a) * r * (w / 2 - 1.6), Math.sin(a) * r * (d / 2 - 1.6)] }), g = ground.at(x, z)
  g.poly(0x6f6243, edge(1.12), { y: 0.026 }).poly(shade(WATER, 0.9), edge(1), { y: 0.03 }).poly(WATER, edge(0.72), { y: 0.034 })
  for (let i = 0; i < 6; i++) g.quad(shade(WATER, 1.35), 0.8 + rand() * 2, 0.12, (rand() - 0.5) * w * 0.5, (rand() - 0.5) * d * 0.5, 0.038)
  const rim = edge(1.04); for (let i = 0; i < reeds; i++) { const [u, v] = rim[Math.floor(rand() * 26)]; reed(solid.at(x + u + (rand() - 0.5) * 1.4, z + v + (rand() - 0.5) * 1.4), rand) }
  for (let i = 0; i < 3; i++) { const b = solid.put({ x: x + (rand() - 0.5) * w * 0.4, z: z + (rand() - 0.5) * d * 0.4 }, rand() * 6); b.blob(i ? 0xffffff : 0x8a6b4c, 0.34, { y: 0.2, sz: 1.5, sy: 0.7 }).blob(i ? 0xffffff : 0x2f6b4a, 0.17, { y: 0.6, z: 0.42 }).box(0xf08a2c, 0.1, 0.05, 0.2, { y: 0.56, z: 0.62 }) }
}
function reed(b: Batch, rand: () => number) { for (let k = 0; k < 5; k++) { const h = 1 + rand() * 1, u = (rand() - 0.5) * 0.9, v = (rand() - 0.5) * 0.9; b.cone(shade(0x8f9a4f, 0.8 + rand() * 0.4), 0.06, h, { x: u, z: v, rx: (rand() - 0.5) * 0.3 }, 4); if (k < 2) b.cylinder(0x6b4a2c, 0.075, 0.34, { x: u, y: h * 0.86, z: v }, 6) } }
const orchard: Build = (kit, x, z, _, w, d) => { for (let u = -w / 2 + 3; u < w / 2; u += 6) for (let v = -d / 2 + 3; v < d / 2; v += 6) { oak(kit, x + u, z + v, 0.7); for (let i = 0; i < 4; i++) kit.solid.at(x + u, z + v).blob(RED, 0.16, { x: (kit.rand() - 0.5) * 2.6, y: 0.12, z: (kit.rand() - 0.5) * 2.6 }, 0) } }

/* The quarry */
const heap = (colour: number): Build => ({ solid, rand }, x, z, _, w, d) => {
  const r = Math.min(w, d) / 2 - 0.8, b = solid.put({ x, z }, rand() * 6)
  b.cone(colour, r, r * 0.86, {}, 13).cone(shade(colour, 1.1), r * 0.58, r * 0.52, { x: r * 0.05, y: r * 0.39, z: 0 }, 11)
  for (let i = 0; i < 12; i++) { const a = rand() * 6.28; rock(b, colour, 0.25 + rand() * 0.4, Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02, rand) }
}
/** The side of the hole: steps of rock, each a digger's reach high. */
const face: Build = ({ solid, rand }, x, z, yaw, w, d) => {
  const long = Math.max(w, d), deep = Math.min(w, d), b = solid.put({ x, z }, yaw)
  for (let s = 0; s < 4; s++) for (let u = -long / 2; u < long / 2; u += 3) {
    const t = deep - 1.5 - s * 2.6 - rand() * 0.7, c = shade([0xc2a27c, 0xb08f6c, 0xcdb08a, 0xa98a6a][s], 0.9 + rand() * 0.18)
    if (t > 1) b.taper(c, 3.1, 2.3, t, 3, t - 0.5, { x: u + 1.5, y: s * 2.2, z: -deep / 2 + t / 2, ry: (rand() - 0.5) * 0.05 })
  }
  for (let i = 0; i < 9; i++) rock(b, 0xb89a76, 0.35 + rand() * 0.6, (rand() - 0.5) * long * 0.9, deep / 2 - 1 + rand() * 0.8, rand)
}
const digger: Build = ({ solid, rand }, x, z) => {
  const b = solid.put({ x, z }, rand() * 6), c = 0xf2a72c
  pair(s => { b.box(INK, 0.75, 0.9, 4.2, { x: s * 1.2 }); for (let i = 0; i < 9; i++) b.box(0x3d3f47, 0.8, 0.08, 0.2, { x: s * 1.2, y: 0.9, z: -1.9 + i * 0.47 }) })
  b.box(DARK, 1.5, 0.3, 1.5, { y: 0.9 }).box(c, 3, 1.3, 3, { y: 1.2, z: -0.5 }).box(DARK, 2.9, 0.7, 0.5, { y: 1.35, z: -2.1 }).box(c, 1.2, 1.5, 1.6, { x: 0.8, y: 2.4, z: 0.4 }).box(0x2c3f4d, 1.24, 0.95, 1.3, { x: 0.8, y: 2.7, z: 0.5 })
  b.box(c, 0.55, 0.6, 4.4, { x: -0.4, y: 3.1, z: 2.3, rx: -0.55 }).box(c, 0.45, 0.5, 3.2, { x: -0.4, y: 3.1, z: 5, rx: 0.95 }).taper(DARK, 1.2, 0.9, 1.1, 0.9, 0.7, { x: -0.4, y: 1.1, z: 5.6 }).cylinder(0xc4c8cc, 0.09, 2.6, { x: -0.4, y: 2.4, z: 1.3, rx: 0.8 }, 6)
}
const dumper: Build = ({ solid, rand }, x, z) => {
  const b = solid.put({ x, z }, rand() * 6), c = 0xf2a72c
  b.box(DARK, 1.8, 0.6, 6.4, { y: 0.9 }).box(c, 2.6, 1.2, 1.6, { y: 1.3, z: 2.5 }).box(0x2c3f4d, 1.5, 0.8, 1.2, { x: -0.4, y: 2.5, z: 2.4 }).box(c, 1.7, 0.12, 1.5, { x: -0.4, y: 3.3, z: 2.4 }).taper(c, 2.4, 1.5, 3.8, 3.4, 4.8, { y: 1.5, z: -1 }).taper(0xb89a76, 3, 0.7, 4.2, 1.2, 1.8, { y: 2.9, z: -1 }).box(c, 3.2, 0.14, 1.6, { y: 3.4, z: 1.9 })
  wheels(b, 0.95, 0.7, [[-1.35, 2.2], [1.35, 2.2], [-1.35, -1.6], [1.35, -1.6]])
}
const conveyor: Build = ({ solid, rand }, x, z, yaw) => {
  const b = solid.put({ x, z }, yaw)
  b.box(0x4b6fa5, 3, 3, 3, { x: -6.5, y: 1.2 }).taper(0x4b6fa5, 3, 1.4, 3, 4.6, 4.6, { x: -6.5, y: 4.2 }); for (const [u, v] of [[-7.7, -1.2], [-5.3, -1.2], [-7.7, 1.2], [-5.3, 1.2]]) b.box(DARK, 0.25, 1.4, 0.25, { x: u, z: v })
  b.box(0x3b4048, 11, 0.35, 1.2, { x: 0, y: 3.2, rz: 0.36 }).box(0x7d6a55, 10.8, 0.1, 0.8, { x: -0.03, y: 3.53, rz: 0.36 }); for (const u of [-1.5, 2.5]) pair(s => b.box(STEEL, 0.14, 3 + u * 0.36, 0.14, { x: u, z: s * 0.5 }))
  b.cone(0xcdb08a, 2.9, 3, { x: 6.6 }, 13); for (let i = 0; i < 7; i++) rock(b, 0xcdb08a, 0.3 + rand() * 0.2, 6.6 + Math.cos(i) * 3, Math.sin(i) * 3, rand)
}
const cabin: Build = ({ solid, glass, rand, pick }, x, z, yaw) => {
  const c = pick([0x5b7d8a, 0x7d8a5b, 0x8a6b5b])
  for (const level of rand() < 0.5 ? [0, 1] : [0]) { solid.put({ x, z }, yaw).box(shade(c, 1 + level * 0.1), 7.4, 2.5, 3, { y: 0.2 + level * 2.6 }).box(0xb9bcbe, 7.6, 0.12, 3.2, { y: 2.68 + level * 2.6 }).box(WHITE, 0.95, 2, 0.08, { x: 2.6, y: 0.3 + level * 2.6, z: 1.52 }); for (const u of [-2.4, 0]) glass.put({ x, z }, yaw).box(0x9fc4cc, 1.5, 1, 0.08, { x: u, y: 1.1 + level * 2.6, z: 1.52 }) }
}
const boulders: Build = ({ solid, rand }, x, z) => { for (let i = 0; i < 7; i++) rock(solid.at(x, z), 0xb59a78, 0.4 + rand() * 1.1, (rand() - 0.5) * 10, (rand() - 0.5) * 10, rand) }
const pool: Build = (kit, x, z, _, w, d) => { const g = kit.ground.at(x, z), ring = (k: number): [number, number][] => Array.from({ length: 11 }, (_, i) => { const a = i / 11 * 6.283, r = k * (0.88 + 0.14 * Math.sin(i * 2.3)); return [Math.cos(a) * r * (w / 2 - 1), Math.sin(a) * r * (d / 2 - 1)] }); g.poly(0xa98f6b, ring(1.08), { y: 0.026 }).poly(0x3fa79c, ring(1), { y: 0.03 }).poly(0x57c2b2, ring(0.78), { y: 0.034 }).poly(0x3a958f, ring(0.5), { y: 0.038 }); for (let i = 0; i < 12; i++) { const [u, v] = ring(1.06)[i % 11]; rock(kit.solid.at(x, z), 0xb59a78, 0.4 + kit.rand() * 0.6, u, v, kit.rand) } }

/* The forest */
const copse = (tree: Tree, each: number, size = 1): Build => (kit, x, z, _, w, d) => { const n = Math.round(w * d / 144 * each); for (let i = 0; i < n; i++) tree(kit, x + ((i % 2 ? 0.25 : -0.25) + (kit.rand() - 0.5) * 0.36) * w, z + ((i % 4 > 1 ? 0.25 : -0.25) + (kit.rand() - 0.5) * 0.36) * d, size * (0.85 + kit.rand() * 0.35)) }
const logs: Build = ({ solid, rand }, x, z) => {
  const b = solid.put({ x, z }, rand() * 6)
  for (let row = 0; row < 4; row++) for (let i = 0; i < 6 - row; i++) { const at = { x: (i - (5 - row) / 2) * 0.92, y: 0.46 + row * 0.8, rx: Math.PI / 2 }; b.cylinder(shade(0x7a5a40, 0.85 + rand() * 0.3), 0.45, 7, { ...at, z: -3.5 }, 9).cylinder(0xd9b98a, 0.38, 7.05, { ...at, z: -3.525 }, 9) }
  for (const v of [-2, 2]) pair(s => b.box(RED, 0.16, 2.4, 0.16, { x: s * 2.9, z: v, rz: s * -0.14 }))
}
const stumps: Build = (kit, x, z) => { const { solid, rand } = kit; for (let i = 0; i < 6; i++) { const u = x + (rand() - 0.5) * 9, v = z + (rand() - 0.5) * 9; if (i < 4) solid.at(u, v).cylinder(0x6b4e38, 0.46, 0.55, {}, 9, 0.38).cylinder(0xd9b98a, 0.36, 0.03, { y: 0.55 }, 9); else pine(kit, u, v, 0.5) } }
const lodge: Build = ({ solid, glass }, x, z, yaw) => {
  const b = solid.put({ x, z }, yaw)
  for (let i = 0; i < 7; i++) b.cylinder(shade(0x8a6040, i % 2 ? 1 : 0.9), 0.22, 7.4, { x: 3.7, y: 0.22 + i * 0.42, z: 2.6, rz: Math.PI / 2 }, 8).cylinder(shade(0x8a6040, i % 2 ? 1 : 0.9), 0.22, 7.4, { x: 3.7, y: 0.22 + i * 0.42, z: -2.6, rz: Math.PI / 2 }, 8)
  b.box(0x7a5438, 6.8, 3, 5).gable(0x4f6b4a, 0x8a6040, 8, 2.6, 6.8, { y: 3 }).box(0x9d9384, 1, 4.6, 1, { x: 2.4, y: 2, z: -1 }).box(0x5a3c28, 1.1, 2.1, 0.1, { z: 2.86 }); for (const u of [-2.2, 2.2]) glass.put({ x, z }, yaw).box(0xffd98a, 1.1, 1, 0.1, { x: u, y: 1.2, z: 2.86 })
}
const camp: Build = ({ solid, rand, pick }, x, z) => {
  for (const [u, v] of [[-3, -2.4], [3, -2], [0.2, 3.6]]) solid.put({ x: x + u, z: z + v }, rand() * 6).gable(pick([0xf08a2c, 0x3f7fd0, 0x37b78c, YELLOW]), INK, 3.4, 1.8, 2.8)
  const b = solid.at(x, z); for (let i = 0; i < 7; i++) b.blob(0x8d9196, 0.2, { x: Math.cos(i * 0.9) * 0.7, y: 0.1, z: Math.sin(i * 0.9) * 0.7 }, 0); b.cone(0xf08a2c, 0.34, 0.9, {}, 6).cone(YELLOW, 0.18, 0.62, { y: 0.05, x: 0.1 }, 6)
}

/* The beach */
const hut: Build = ({ solid, pick }, x, z, yaw, w) => {
  const b = solid.put({ x, z }, yaw), n = Math.floor((w - 1) / 2.9)
  for (let i = 0; i < n; i++) {
    const c = pick([0xff8f7a, OWN, YELLOW, 0x9fd8d0, 0xf27fb2, 0x9fd13f]), u = (i - (n - 1) / 2) * 2.9
    for (let k = 0; k < 6; k++) b.box(k % 2 ? 0xffffff : c, 0.4, 2.3, 3, { x: u - 1 + k * 0.4, y: 0.3 })
    b.box(WOOD, 2.6, 0.3, 4.2, { x: u, z: 0.5 }).add(GABLE, c, { x: u, y: 2.6 }).box(0xffffff, 0.95, 1.8, 0.08, { x: u, y: 0.35, z: 1.53 }).blob(DARK, 0.05, { x: u + 0.3, y: 1.2, z: 1.6 })
    for (const s of [-1, 1]) b.box(WHITE, 1.75, 0.12, 3.5, { x: u + s * 0.72, y: 3.02, rz: s * -0.62 })
  }
}
const GABLE = new CylinderGeometry(1.02, 1.02, 2.96, 3).rotateX(Math.PI / 2).rotateZ(Math.PI).scale(1.32, 0.72, 1).translate(0, 0.36, 0)
const sunbathers: Build = ({ solid, ground, rand, pick }, x, z) => {
  for (const [u, v] of [[-3.4, -2.6], [2.8, -3], [-2, 3], [3.6, 2.6]]) {
    const at = { x: x + u, z: z + v }, turn = rand() * 6, b = solid.put(at, turn), c = pick([RED, 0x3f7fd0, YELLOW, 0x37b78c, 0xf27fb2])
    ground.put(at, turn).quad(pick([c, WHITE, OWN]), 1.1, 2.3, 1.5, 0, 0.05)
    b.cylinder(WHITE, 0.05, 2.4, { rz: 0.1 }, 6)
    for (let i = 0; i < 8; i++) b.add(SEGMENT, i % 2 ? 0xffffff : c, { y: 2.05, x: -0.2, ry: i * Math.PI / 4, rz: 0.1 })
    if (rand() < 0.75) b.cylinder(pick([0xf0c9a4, 0xc98f62, 0x8a5a3c]), 0.24, 1.1, { x: 1.5, y: 0.2, z: -0.5, rx: Math.PI / 2 }, 7).blob(pick([0xf0c9a4, 0xc98f62, 0x8a5a3c]), 0.22, { x: 1.5, y: 0.26, z: -0.75 }).box(c, 0.5, 0.16, 0.4, { x: 1.5, y: 0.26, z: 0.1 })
  }
}
const SEGMENT = new ConeGeometry(1.7, 0.62, 2, 1, true, 0, Math.PI / 4)
const castle: Build = ({ solid, ground, rand }, x, z) => {
  const b = solid.put({ x, z }, rand() * 6), c = 0xd9b672
  ground.at(x, z).disc(shade(c, 0.8), 4.1, 0, 0, 0.03, 20).disc(WATER, 3.6, 0, 0, 0.036, 20).disc(c, 3, 0, 0, 0.042, 20)
  b.taper(c, 3.4, 1.1, 3.4, 3, 3); for (const u of [-1.5, 1.5]) for (const v of [-1.5, 1.5]) { b.cylinder(shade(c, 1.05), 0.62, 1.9, { x: u, z: v }, 12, 0.5); for (let i = 0; i < 5; i++) b.box(shade(c, 1.08), 0.2, 0.22, 0.2, { x: u + Math.cos(i * 1.257) * 0.4, y: 1.9, z: v + Math.sin(i * 1.257) * 0.4 }) }
  b.cylinder(shade(c, 1.08), 0.72, 2.5, {}, 12, 0.58).cylinder(WOOD, 0.03, 1, { y: 2.5 }, 5).box(RED, 0.03, 0.32, 0.5, { y: 3.1, z: 0.25 })
  b.cylinder(RED, 0.36, 0.7, { x: 3.6, z: 2.6 }, 12, 0.46).cylinder(shade(c, 0.9), 0.44, 0.03, { x: 3.6, y: 0.66, z: 2.6 }, 12).cylinder(YELLOW, 0.05, 1.2, { x: -3.4, y: 0.3, z: 2.4, rz: 0.4 }, 6).box(YELLOW, 0.42, 0.55, 0.08, { x: -3.36, z: 2.4, rz: 0.4 })
}
const boat: Build = ({ solid, rand, pick }, x, z) => {
  const b = solid.put({ x, z }, rand() * 6), c = pick([RED, 0x3f7f8f, WHITE, 0x3f7fd0])
  b.offset = { ...b.offset, rz: 0.12 }
  b.prism(c, [[1.1, -2.9], [1.25, 0.4], [0.8, 2.2], [0, 3.5], [-0.8, 2.2], [-1.25, 0.4], [-1.1, -2.9]].reverse() as [number, number][], 1.1, { y: 0.1 }, 1.14, WOOD).box(WHITE, 1.5, 0.9, 1.7, { y: 1.1, z: -0.9 }).box(0x2c3f4d, 1.52, 0.4, 1.2, { y: 1.45, z: -0.9 }).box(c, 1.8, 0.12, 2, { y: 2, z: -0.9 }).cylinder(WOOD, 0.06, 2.6, { y: 1.2, z: 0.9 }, 6)
  for (let i = 0; i < 4; i++) b.box(shade(WOOD, 0.85), 2.4, 0.12, 0.3, { y: 0.02, z: -2 + i * 1.4 })
}
const ices: Build = ({ solid, rand }, x, z, yaw) => {
  const t = TRAFFIC[2], b = solid.put({ x, z }, yaw + Math.PI / 2); t.build(b, t.colours[Math.floor(rand() * 2)]); wheels(b, 0.42, 0.28, [[-1, -1.7], [1, -1.7], [-1, 1.7], [1, 1.7]], WHITE)
  for (let i = 0; i < 5; i++) solid.put({ x, z }, yaw).cylinder([RED, OWN, YELLOW, 0x37b78c, WHITE][i], 0.28, 0.9, { x: 0.9 + i * 0.75, z: 2.6 + (i % 2) * 0.2 }, 7, 0.22).blob([0xf0c9a4, 0x8a5a3c, 0xc98f62][i % 3], 0.22, { x: 0.9 + i * 0.75, y: 1.1, z: 2.6 + (i % 2) * 0.2 })
}
const donkeys: Build = ({ solid, rand }, x, z) => { for (let i = 0; i < 4; i++) { const b = solid.put({ x: x - 3.6 + i * 2.4, z: z + rand() * 1.4 }, 0.1 - rand() * 0.2), c = [0x8d8479, 0x6d6258, 0xa2968a, 0x7b7167][i]
  b.blob(c, 0.6, { y: 1.25, sz: 1.6, sy: 0.85 }).box(c, 0.36, 0.9, 0.42, { y: 1.3, z: 0.9, rx: 0.5 }).box(c, 0.34, 0.38, 0.8, { y: 1.95, z: 1.45, rx: 0.25 }).box(WHITE, 0.3, 0.26, 0.24, { y: 1.88, z: 1.86, rx: 0.25 }).box([RED, 0x3f7fd0, YELLOW, 0x37b78c][i], 0.9, 0.16, 0.8, { y: 1.68 })
  pair(s => b.box(c, 0.1, 0.46, 0.16, { x: s * 0.13, y: 2.25, z: 1.15, rz: s * -0.2 })); for (const u of [-0.3, 0.3]) for (const v of [-0.65, 0.6]) b.cylinder(shade(c, 0.8), 0.1, 0.9, { x: u, z: v }, 6) } }
/** Marram grass, on a little dune. */
const tussock: Tree = ({ solid, ground, rand }, x, z, size = 1) => { ground.at(x, z).disc(0xd4b877, 1.3 * size, 0, 0, 0.03, 9); const b = solid.at(x, z); b.blob(0xdcc083, 1.1 * size, { y: -0.2, sy: 0.5 }); for (let i = 0; i < 13; i++) { const a = rand() * 6.28, r = rand() * 0.7 * size; b.cone(shade(0x9aa35a, 0.8 + rand() * 0.45), 0.09, (0.9 + rand() * 0.8) * size, { x: Math.cos(a) * r, y: 0.15, z: Math.sin(a) * r, rx: Math.sin(a) * 0.5, rz: -Math.cos(a) * 0.5 }, 4) } }
const dunes: Build = (kit, x, z) => { for (let i = 0; i < 5; i++) tussock(kit, x + (kit.rand() - 0.5) * 9, z + (kit.rand() - 0.5) * 9, 0.8 + kit.rand() * 0.7) }
const shells: Build = ({ solid, rand, pick }, x, z) => { for (let i = 0; i < 6; i++) { const u = (rand() - 0.5) * 11, v = (rand() - 0.5) * 11; if (rand() < 0.6) rock(solid.at(x, z), 0xb8a890, 0.2 + rand() * 0.4, u, v, rand); else solid.at(x, z).blob(pick([0xffd9c7, 0xffffff, 0xff8f7a]), 0.16, { x: u, y: 0.08, z: v, sy: 0.5 }, 0) } }

/* The valley */
const caravan: Build = ({ solid, glass, pick }, x, z, yaw) => {
  const b = solid.put({ x, z }, yaw), c = pick([0x9fd8d0, 0xf2b8c6, STRAW])
  b.box(WHITE, 5, 1.9, 2.3, { y: 0.6 }).taper(WHITE, 5, 0.4, 2.3, 4.4, 1.8, { y: 2.5 }).box(c, 5.04, 0.5, 2.34, { y: 1 }).box(STEEL, 1.4, 0.12, 0.2, { x: 3, y: 0.6 }); wheels(b, 0.42, 0.24, [[0, 1.05], [0, -1.05]].map(([u, v]) => [u, v] as [number, number]), STEEL)
  for (const u of [-1.4, 0.4]) glass.put({ x, z }, yaw).box(0x9fc4cc, 1.2, 0.75, 0.08, { x: u, y: 1.6, z: 1.17 }); for (let i = 0; i < 6; i++) b.box(i % 2 ? 0xffffff : c, 0.6, 0.06, 1.8, { x: -1.5 + i * 0.6, y: 2.3, z: 2, rx: 0.2 })
  b.box(0x3f7fd0, 0.6, 0.45, 0.6, { x: -1, z: 2.4 }).box(RED, 0.6, 0.45, 0.6, { x: 0.6, z: 2.5 })
}
const cottage: Build = ({ solid, glass, rand }, x, z, yaw) => {
  const b = solid.put({ x, z }, yaw), g = glass.put({ x, z }, yaw)
  b.box(rand() < 0.5 ? 0xe9e4da : 0x8b9299, 8, 3, 5).gable(0x4f5862, 0xd6d1c6, 8.6, 2.6, 6, { y: 3 }).box(0x7a828a, 1.1, 5.6, 1.1, { x: 3.2 }).box(0x7a828a, 1, 5.4, 1, { x: -3.3 }).box(RED, 1.1, 2.1, 0.1, { z: 2.54 })
  for (let i = 0; i < 4; i++) pair(s => b.box(0x434b54, 8.62, 0.05, 0.08, { y: 3.3 + i * 0.55, z: s * (2.72 - i * 0.64) })); for (const u of [-2.3, 2.3]) { b.box(WHITE, 1.4, 1.3, 0.08, { x: u, y: 1, z: 2.52 }); g.box(0xffd98a, 1.1, 1, 0.1, { x: u, y: 1.15, z: 2.54 }) }
  b.box(0x6f7880, 11, 0.8, 0.5, { z: 4.6 }).box(0x6f7880, 0.5, 0.8, 9, { x: 5.4 })
}
const turbine: Build = ({ solid, rand }, x, z) => {
  const b = solid.put({ x, z }, 0.4), a = rand() * 2, h = 17
  b.cylinder(0x9d9384, 1.6, 0.3, {}, 14).cylinder(0xf2f3f1, 0.55, h, {}, 12, 0.3)
  b.box(0xf2f3f1, 0.8, 0.8, 2.2, { y: h - 0.2, z: 0.2 }).blob(0xe4e6e4, 0.5, { y: h + 0.2, z: 1.5 })
  for (let i = 0; i < 3; i++) b.taper(0xfafafa, 0.7, 7.5, 0.16, 0.2, 0.08, { y: h + 0.2, z: 1.5, rz: a + i * 2.094 })
}
const slate = heap(0x68727c)
const walls: Build = (kit, x, z, _, w, d) => {
  const { solid, rand } = kit
  sheep(kit, x, z, 0, w - 2, d - 2); const b = solid.at(x, z)
  pair(s => { for (let u = -w / 2; u < w / 2; u += 1.5) b.box(shade(0x747d85, 0.86 + rand() * 0.26), 1.52, 0.9 + rand() * 0.12, 0.6, { x: u + 0.75, z: s * (d / 2 - 0.3) }); for (let v = -d / 2; v < d / 2; v += 1.5) b.box(shade(0x747d85, 0.86 + rand() * 0.26), 0.6, 0.9 + rand() * 0.12, 1.52, { x: s * (w / 2 - 0.3), z: v + 0.75 }) })
}
const crag: Build = ({ solid, rand }, x, z) => { for (let i = 0; i < 9; i++) rock(solid.at(x, z), 0x7a838b, 0.5 + rand() * 1.7, (rand() - 0.5) * 8, (rand() - 0.5) * 8, rand) }
const bracken: Build = ({ solid, rand }, x, z) => { const b = solid.at(x, z); for (let i = 0; i < 9; i++) b.blob(shade([0xa8703a, 0x8a7a3c, 0x7a8a4a][i % 3], 0.85 + rand() * 0.3), 0.4 + rand() * 0.6, { x: (rand() - 0.5) * 10, y: 0.12, z: (rand() - 0.5) * 10, sy: 0.6 }, 0) }

/* The stadium */
const terrace: Build = ({ solid, rand, pick }, x, z, yaw, w, d) => {
  const long = Math.max(w, d) - 0.6, b = solid.put({ x, z }, yaw), tiers = 7
  for (let row = 0; row < tiers; row++) {
    const y = 0.7 * (row + 1), v = 4.6 - row * 1.35; b.box(row % 2 ? 0x6b707a : 0x757a85, long, y, 1.4, { z: v })
    for (let u = -long / 2 + 0.6; u < long / 2 - 0.3; u += 0.92) { if (Math.abs(u % 9) < 0.5) continue; const seat = [OWN, 0x3f7fd0, WHITE, RED][Math.floor((u + 60) / 9) % 4]; b.box(seat, 0.66, 0.1, 0.55, { x: u, y, z: v }); if (rand() < 0.62) b.cylinder(pick([0xff8f7a, 0x3f7fd0, YELLOW, 0x37b78c, WHITE, 0x8d5bd1, 0x5a6470]), 0.29, 0.66, { x: u, y: y + 0.08, z: v }, 6, 0.2).box(pick([0xf0c9a4, 0xc98f62, 0x8a5a3c, 0x5b3b29]), 0.3, 0.3, 0.3, { x: u, y: y + 0.76, z: v }) }
  }
  for (let u = -long / 2; u <= long / 2; u += long / 4) b.box(DARK, 0.3, 8.6, 0.3, { x: u, z: -5.2 }); b.box(0x3f4550, long, 0.3, 5.4, { y: 8.6, z: -2.9, rx: 0.08 }).box(OWN, long, 0.6, 0.2, { y: 8.3, z: -0.2 })
}
const screen: Build = ({ solid, glass }, x, z, yaw) => { const b = solid.put({ x, z }, yaw), g = glass.put({ x, z }, yaw); pair(s => b.box(DARK, 0.4, 8, 0.4, { x: s * 3.4 })); b.box(INK, 9, 5, 0.5, { y: 3.4 }); g.box(0x7fd8f5, 8.4, 4.4, 0.1, { y: 3.7, z: 0.26 }).box(OWN, 8.4, 1.3, 0.12, { y: 3.7, z: 0.27 }); for (let i = 0; i < 14; i++) b.box(i % 2 ? INK : 0xffffff, 0.6, 0.6, 0.14, { x: -3.9 + i * 0.6, y: 5.8, z: 0.28 }) }
const loos: Build = ({ solid }, x, z, yaw) => { const b = solid.put({ x, z }, yaw); for (let i = 0; i < 6; i++) b.box(0x3f7fd0, 1.2, 2.3, 1.2, { x: -3.6 + i * 1.44 }).box(0xdfe5ea, 1.24, 0.2, 1.24, { x: -3.6 + i * 1.44, y: 2.3 }).box(0x2f63a8, 0.8, 1.8, 0.06, { x: -3.6 + i * 1.44, y: 0.2, z: 0.62 }) }
const nothing: Build = () => {}

/** The ground, the earth the dirt sections are cut into, the trees beside the road, what stands where, and what fills in the rest. */
export const LAND: Record<Place, { grass: number; stripes?: boolean; /** Whether the map ends at the seaside, to the south. */ sea?: boolean; verge: number; earth: number; trees: number; tree: Tree; pieces: Piece[]; filler: [number, Build][] }> = {
  farm: { grass: 0x8fae4e, verge: 0x9c9a55, earth: 0xa57a4c, trees: 0.45, tree: oak, pieces: [
    { build: barn, w: 2, d: 1, count: 3 }, { build: rows([0xd8b551, 0xe0c062], 0.7), w: 2, d: 2, count: 5 }, { build: rows([0x7a5638, 0x86603f], 0), w: 2, d: 2, count: 5 }, { build: rows([0x5f8a3f, 0x6f9a48], 0.4), w: 2, d: 1, count: 4 },
    { build: sheep, w: 1, d: 1, count: 6 }, { build: paddock, w: 1, d: 1, count: 6 }, { build: pond(10), w: 2, d: 1, count: 2 }, { build: orchard, w: 2, d: 1, count: 4 }, { build: tractor, w: 1, d: 1, count: 3 }, { build: cars, w: 2, d: 1, count: 2 }, { build: van, w: 1, d: 1, count: 2 },
  ], filler: [[0.3, copse(oak, 2)], [0.42, bales], [0.62, copse(oak, 1, 1.2)], [1, nothing]] },
  quarry: { grass: 0xc4a67e, verge: 0xb5966f, earth: 0xb98a58, trees: 0.12, tree: oak, pieces: [
    { build: face, w: 3, d: 1, count: 14 }, { build: heap(0xd8bd92), w: 1, d: 1, count: 7 }, { build: heap(0x9b9690), w: 1, d: 1, count: 6 }, { build: heap(0xb5673f), w: 1, d: 1, count: 4 }, { build: conveyor, w: 2, d: 1, count: 4 },
    { build: digger, w: 1, d: 1, count: 6 }, { build: dumper, w: 1, d: 1, count: 6 }, { build: pool, w: 2, d: 2, count: 3 }, { build: cabin, w: 1, d: 1, count: 4 }, { build: paddock, w: 1, d: 1, count: 5 }, { build: van, w: 1, d: 1, count: 2 },
  ], filler: [[0.45, boulders], [0.55, copse(oak, 1, 0.6)], [1, nothing]] },
  forest: { grass: 0x77813f, verge: 0x8a7a48, earth: 0x94633a, trees: 0.8, tree: pine, pieces: [
    { build: logs, w: 1, d: 1, count: 7 }, { build: lodge, w: 1, d: 1, count: 4 }, { build: camp, w: 1, d: 1, count: 5 }, { build: paddock, w: 1, d: 1, count: 6 }, { build: pond(12), w: 2, d: 1, count: 2 }, { build: van, w: 1, d: 1, count: 2 }, { build: tractor, w: 1, d: 1, count: 1 },
  ], filler: [[0.8, copse(pine, 4)], [0.9, stumps], [1, copse(pine, 2, 1.1)]] },
  beach: { grass: 0xe6cc92, sea: true, verge: 0xd9bd80, earth: 0xcda566, trees: 0.45, tree: tussock, pieces: [
    { build: hut, w: 2, d: 1, count: 8 }, { build: sunbathers, w: 1, d: 1, count: 14 }, { build: castle, w: 1, d: 1, count: 6 }, { build: boat, w: 1, d: 1, count: 7 }, { build: ices, w: 1, d: 1, count: 3 }, { build: donkeys, w: 1, d: 1, count: 3 },
    { build: paddock, w: 1, d: 1, count: 5 }, { build: van, w: 1, d: 1, count: 2 }, { build: cars, w: 2, d: 1, count: 3 }, { build: lodge, w: 1, d: 1, count: 1 },
  ], filler: [[0.4, dunes], [0.65, shells], [1, nothing]] },
  valley: { grass: 0x6d8f4e, verge: 0x74834e, earth: 0x7d5a3a, trees: 0.25, tree: oak, pieces: [
    { build: walls, w: 2, d: 2, count: 7 }, { build: cottage, w: 1, d: 1, count: 5 }, { build: turbine, w: 1, d: 1, count: 5 }, { build: slate, w: 1, d: 1, count: 9 }, { build: pond(14), w: 2, d: 1, count: 3 }, { build: crag, w: 1, d: 1, count: 9 },
    { build: paddock, w: 1, d: 1, count: 5 }, { build: caravan, w: 1, d: 1, count: 3 }, { build: van, w: 1, d: 1, count: 2 }, { build: tractor, w: 1, d: 1, count: 2 },
  ], filler: [[0.45, bracken], [0.6, crag], [0.68, copse(oak, 1)], [1, nothing]] },
  stadium: { grass: 0x5f8a4c, stripes: true, verge: 0x7d7f78, earth: 0xa06f42, trees: 0.1, tree: oak, pieces: [
    { build: terrace, w: 2, d: 1, count: 26 }, { build: screen, w: 1, d: 1, count: 3 }, { build: van, w: 1, d: 1, count: 6 }, { build: paddock, w: 1, d: 1, count: 8 }, { build: loos, w: 1, d: 1, count: 3 }, { build: cars, w: 2, d: 1, count: 12 },
  ], filler: [[0.12, copse(oak, 2)], [1, nothing]] },
}

/** Lays the ground, stands the big things where there's room, the nearest to the road first, and fills in between. `clear` says whether a tree could go there. */
export function* scatter(kit: Kit, place: Place, plots: Plot[], size: number, clear: (x: number, z: number) => boolean): Generator<void> {
  const land = LAND[place], { ground, rand } = kit, at = new Map(plots.map(p => [`${p.c},${p.r}`, p])), nearest = [...plots].sort((a, b) => a.gap - b.gap), shore = land.sea ? Math.max(...plots.filter(p => p.gap < 0).map(p => p.r)) + 3 : Infinity
  for (const [i, p] of plots.entries()) {
    if (p.r >= shore) { // the sea, with waves coming in
      const g = ground.at(p.x, p.z), deep = p.r - shore; p.used = true
      g.quad(shade(0x4fa3b0, 1.12 - deep * 0.07), size, size, 0, 0, 0.01)
      for (let k = 0; k < 4; k++) g.quad(k || deep ? shade(0x7cc3cb, 0.9 + rand() * 0.3) : 0xfff6e4, k || deep ? 2 + rand() * 6 : size, 0.16 + rand() * 0.3, k || deep ? (rand() - 0.5) * 5 : 0, -size / 2 + 0.3 + k * 2.9 + rand(), 0.02)
      continue
    }
    const g = ground.at(p.x, p.z), base = land.stripes ? shade(land.grass, p.c % 2 ? 1.05 : 0.95) : shade(land.grass, 0.97 + rand() * 0.06)
    g.quad(base, size, size, 0, 0, 0)
    for (let k = 0; k < 3; k++) g.disc(shade(land.grass, 0.88 + rand() * 0.26), 0.8 + rand() * 2.4, (rand() - 0.5) * (size - 5), (rand() - 0.5) * (size - 5), 0.008 + k * 0.004, 9)
    if (i % 30 === 0) yield
  }
  /** Which quarter turn faces the road: towards the plot next door that is closest to it. */
  const facing = (cells: Plot[]) => {
    const [first] = cells, last = cells[cells.length - 1], look = (dc: number, dr: number) => Math.min(...cells.map(p => at.get(`${p.c + dc * (last.c - first.c + 1)},${p.r + dr * (last.r - first.r + 1)}`)?.gap ?? 999))
    return ([[look(0, 1), 0], [look(1, 0), Math.PI / 2], [look(0, -1), Math.PI], [look(-1, 0), -Math.PI / 2]] as [number, number][]).reduce((a, b) => b[0] < a[0] ? b : a)[1]
  }
  const fits = (p: Plot, w: number, d: number) => { const cells: Plot[] = []; for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) { const q = at.get(`${p.c + i},${p.r + j}`); if (!q || q.used) return; cells.push(q) } return cells }
  const put = (build: Build, cells: Plot[], w: number, d: number) => {
    const x = cells.reduce((a, p) => a + p.x, 0) / cells.length, z = cells.reduce((a, p) => a + p.z, 0) / cells.length; let yaw = facing(cells)
    if (w !== d) { const along = w > d ? 0 : Math.PI / 2; if (Math.abs(Math.sin(yaw - along)) > 0.5) yaw = along } // long things stand along their plots
    for (const p of cells) p.used = true
    build(kit, x, z, yaw, w * size, d * size)
  }
  // Take turns, so that the best places near the road aren't all given to the first thing on the list.
  const queue = land.pieces.map(p => ({ ...p, left: p.count, from: 0 }))
  for (let round = 0; queue.some(q => q.left > 0); round++) for (const q of queue) {
    if (q.left <= 0) continue
    q.left--
    const turned = q.w !== q.d && rand() < 0.5, tries = Math.floor(rand() * 14)
    let skipped = 0
    search: for (const p of nearest) for (const [w, d] of turned ? [[q.d, q.w], [q.w, q.d]] : [[q.w, q.d], [q.d, q.w]]) {
      const cells = fits(p, w, d)
      if (!cells) continue
      if (skipped++ < tries) continue search
      put(q.build, cells, w, d); break search
    }
    yield
  }
  for (const p of plots) {
    if (p.used) { if (p.gap > -4 && p.gap < 3.6) for (let i = 0; i < 2; i++) { const x = p.x + (rand() - 0.5) * 9, z = p.z + (rand() - 0.5) * 9; if (rand() < land.trees && clear(x, z)) land.tree(kit, x, z, 0.8) } continue }
    const roll = rand(); land.filler.find(([to]) => roll < to)![1](kit, p.x, p.z, 0, size, size)
    if (Math.floor(p.x) % 5 === 0) yield
  }
}
