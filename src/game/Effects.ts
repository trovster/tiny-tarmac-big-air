import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Euler, IcosahedronGeometry, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three'
import type { Bike } from './Bike'

const m4 = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3()

/** Ring buffer of tyre marks: the oldest are overwritten. */
const MARKS = 2400
export class SkidMarks {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>
  private positions = new Float32Array(MARKS * 12)
  private next = 0
  private trails = new Map<number, { x: number; z: number; sx: number; sz: number; y: number }>()
  constructor() {
    const g = new BufferGeometry(), index: number[] = []
    for (let i = 0; i < MARKS; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
    g.setIndex(index); g.setAttribute('position', new BufferAttribute(this.positions, 3))
    this.mesh = new Mesh(g, new MeshBasicMaterial({ color: 0x2a1a10, transparent: true, opacity: 0.42, depthWrite: false, side: DoubleSide }))
    this.mesh.frustumCulled = false
  }
  /** Marks from the back wheel of one bike. */
  update(c: Bike, n: number) {
    for (const key of [n]) {
      if (c.slide < 0.2 || c.flying || c.down) { this.trails.delete(key); continue }
      const x = c.x - Math.sin(c.yaw) * 0.95, z = c.z - Math.cos(c.yaw) * 0.95, y = c.y - Math.tan(c.pitch) * 0.95 + 0.12, last = this.trails.get(key)
      if (!last) { this.trails.set(key, { x, z, y, sx: 0, sz: 0 }); continue }
      const dx = x - last.x, dz = z - last.z, d = Math.hypot(dx, dz)
      if (d < 0.4) continue
      const sx = -dz / d * 0.12, sz = dx / d * 0.12, px = last.sx || sx, pz = last.sz || sz
      if (d < 4) {
        this.positions.set([last.x - px, last.y, last.z - pz, last.x + px, last.y, last.z + pz, x + sx, y, z + sz, x - sx, y, z - sz], this.next * 12)
        this.next = (this.next + 1) % MARKS
        this.mesh.geometry.attributes.position.needsUpdate = true
      }
      this.trails.set(key, { x, z, y, sx, sz })
    }
  }
  clear() { this.positions.fill(0); this.trails.clear(); this.mesh.geometry.attributes.position.needsUpdate = true }
}

/** What your bike carries out of a mud patch on its tyres: a muddy track that wears off as it goes. */
const PRINTS = 1600, WEARS = 85, WIDE = 0.13
export class MudTracks {
  readonly mesh: Mesh<BufferGeometry, MeshLambertMaterial>
  private positions = new Float32Array(PRINTS * 12)
  private colours = new Float32Array(PRINTS * 16)
  private next = 0
  private trails: ({ x: number; z: number; sx: number; sz: number; y: number; alpha: number } | undefined)[] = []
  /** How much mud is left on the tyres, 0 to 1. */
  private load = 0
  private onDirt = new Color(0x4a2e16)
  constructor() {
    const g = new BufferGeometry(), index: number[] = [], up = new Float32Array(PRINTS * 12)
    for (let i = 0; i < PRINTS; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
    for (let i = 1; i < up.length; i += 3) up[i] = 1
    g.setIndex(index); g.setAttribute('position', new BufferAttribute(this.positions, 3)); g.setAttribute('normal', new BufferAttribute(up, 3)); g.setAttribute('color', new BufferAttribute(this.colours, 4))
    this.mesh = new Mesh(g, new MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide }))
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 3 // over the pools of light, which would wash it out
  }
  update(c: Bike, dt: number) {
    if (c.on === 'mud') { this.load = 1; this.trails = []; return } // nothing shows in the mud itself
    if (c.on === 'water') this.load = 0
    this.load = Math.max(0, this.load - Math.abs(c.v) * dt / WEARS)
    if (!this.load || c.flying || c.down) { this.trails = []; return }
    const { r, g, b } = this.onDirt, alpha = 0.9 * Math.min(1, this.load * 1.6)
    for (const k of [0]) {
      const x = c.x - Math.sin(c.yaw) * 0.95, z = c.z - Math.cos(c.yaw) * 0.95, y = c.y - Math.tan(c.pitch) * 0.95 + 0.125, last = this.trails[k]
      if (!last) { this.trails[k] = { x, z, y, sx: 0, sz: 0, alpha }; continue }
      const dx = x - last.x, dz = z - last.z, d = Math.hypot(dx, dz)
      if (d < 0.4) continue
      const sx = -dz / d * WIDE, sz = dx / d * WIDE, px = last.sx || sx, pz = last.sz || sz
      if (d < 4) {
        this.positions.set([last.x - px, last.y, last.z - pz, last.x + px, last.y, last.z + pz, x + sx, y, z + sz, x - sx, y, z - sz], this.next * 12)
        this.colours.set([r, g, b, last.alpha, r, g, b, last.alpha, r, g, b, alpha, r, g, b, alpha], this.next * 16)
        this.next = (this.next + 1) % PRINTS
        this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.color.needsUpdate = true
      }
      this.trails[k] = { x, z, y, sx, sz, alpha }
    }
  }
  clear() { this.positions.fill(0); this.trails = []; this.load = 0; this.mesh.geometry.attributes.position.needsUpdate = true }
}

/** Rain, in a box that stays over whatever the camera is looking at. */
const DROPS = 700, BOX = 70, FALL = 46
export class Rain {
  readonly mesh = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: 0xcfe0f2, transparent: true, opacity: 0.4 }))
  private drops = Array.from({ length: DROPS }, () => [Math.random() * BOX, Math.random() * 26, Math.random() * BOX])
  private positions = new Float32Array(DROPS * 6)
  constructor() { this.mesh.geometry.setAttribute('position', new BufferAttribute(this.positions, 3)); this.mesh.frustumCulled = false; this.mesh.visible = false }
  update(dt: number, x: number, z: number) {
    if (!this.mesh.visible) return
    const near = (v: number, c: number) => c - BOX / 2 + ((v - c) % BOX + BOX) % BOX
    this.drops.forEach((d, i) => {
      d[1] -= FALL * dt; if (d[1] < 0) d[1] += 26
      const dx = near(d[0], x), dz = near(d[2], z)
      this.positions.set([dx, d[1], dz, dx + 0.12, d[1] + 1.3, dz + 0.1], i * 6)
    })
    this.mesh.geometry.attributes.position.needsUpdate = true
  }
}

/** Chunky round puffs: tyre smoke, dust, mud, spray and sparks. */
const PUFFS = 420
export class Puffs {
  readonly mesh = new InstancedMesh(new IcosahedronGeometry(1, 1), new MeshLambertMaterial({ flatShading: true, emissive: 0xffffff, emissiveIntensity: 0.12 }), PUFFS)
  private list = Array.from({ length: PUFFS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 9, life: 1, size: 0, fall: 0 }))
  private next = 0
  private colour = new Color()
  constructor() { this.mesh.frustumCulled = false; this.mesh.castShadow = true; for (let i = 0; i < PUFFS; i++) this.mesh.setColorAt(i, this.colour.set(0xffffff)); this.update(0) }
  add(x: number, y: number, z: number, colour: number, size: number, life: number, vx = 0, vy = 0.6, vz = 0, fall = 0) {
    const i = this.next; this.next = (i + 1) % PUFFS
    Object.assign(this.list[i], { x, y, z, vx, vy, vz, age: 0, life, size, fall })
    this.mesh.setColorAt(i, this.colour.set(colour)); this.mesh.instanceColor!.needsUpdate = true
  }
  burst(x: number, y: number, z: number, colours: number[], n: number, size: number, speed: number, fall = 9) {
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random() * 0.8); this.add(x, y, z, colours[i % colours.length], size * (0.5 + Math.random()), 0.45 + Math.random() * 0.45, Math.cos(a) * v, 1 + Math.random() * speed * 0.7, Math.sin(a) * v, fall) }
  }
  update(dt: number) {
    this.list.forEach((o, i) => {
      o.age += dt
      const t = o.age / o.life
      if (t < 1) {
        o.x += o.vx * dt; o.y = Math.max(0.05, o.y + o.vy * dt); o.z += o.vz * dt; o.vy -= o.fall * dt
        if (!o.fall) { o.vx *= 1 - 2 * dt; o.vz *= 1 - 2 * dt }
      }
      const r = t < 1 ? o.size * (o.fall ? 1 - t * 0.7 : Math.sin(Math.PI * Math.min(1, t * 0.82 + 0.18))) : 0
      this.mesh.setMatrixAt(i, m4.compose(p.set(o.x, o.y, o.z), q.identity(), s.setScalar(r)))
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

/** A picture made from a brightness (0 to 1) for each point (0 to 1 across and down), added to whatever it is drawn over. */
export function glow(w: number, h: number, colour: number, level: (u: number, v: number) => number) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, image = ctx.createImageData(w, h)
  canvas.width = w; canvas.height = h
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = level((x + 0.5) / w, (y + 0.5) / h) * 255; image.data.set([v, v, v, 255], (y * w + x) * 4) }
  ctx.putImageData(image, 0, 0)
  return new MeshBasicMaterial({ map: new CanvasTexture(canvas), color: colour, transparent: true, blending: AdditiveBlending, depthWrite: false })
}

/** A soft dark spot on the ground under each bike, which gets smaller the higher it goes: it shows where it will come down. */
export function shadows(n: number) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, fade = ctx.createRadialGradient(32, 32, 4, 32, 32, 31)
  canvas.width = canvas.height = 64; fade.addColorStop(0, '#000'); fade.addColorStop(0.55, '#000b'); fade.addColorStop(1, '#0000'); ctx.fillStyle = fade; ctx.fillRect(0, 0, 64, 64)
  const m = new InstancedMesh(new PlaneGeometry(1.7, 3.5).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: new CanvasTexture(canvas), color: 0, transparent: true, opacity: 0.42, depthWrite: false }), n)
  m.frustumCulled = false; m.renderOrder = 2
  const lie = new Euler(0, 0, 0, 'YXZ')
  return Object.assign(m, { place: (bikes: readonly Bike[]) => {
    bikes.forEach((b, i) => m.setMatrixAt(i, m4.compose(p.set(b.x, b.y - b.off + 0.16, b.z), q.setFromEuler(lie.set(-Math.atan(b.track.slope(b.s)), b.yaw, 0)), s.setScalar(b.down ? 0 : 1 / (1 + b.off * 0.13)))))
    m.instanceMatrix.needsUpdate = true
  } })
}
