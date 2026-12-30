import { PerspectiveCamera, Vector3 } from 'three'
import type { Bike } from './Bike'
import { BIKE } from './Bike'
import { wrap } from './Track'

const TILT = 55 * Math.PI / 180, FOV = 40, LOW = 20, HIGH = 26
const VIEW = 2 * Math.tan(FOV / 2 * Math.PI / 180) // metres seen from top to bottom, per metre away
const NARROWEST = 16.5 // always show at least this many metres across, so portrait pulls back

/** Behind and above the bike, turning as it turns, and low enough to see how high it is. */
export class Chase {
  readonly camera = new PerspectiveCamera(FOV, 1, 3, 320)
  readonly focus = new Vector3()
  /** How far away the edge of the picture is (m), for fitting shadows. */
  reach = 40
  /** Share of the picture's width and height to move the bike right and down by, for the title screen. */
  aside = 0; lower = 0
  private yaw = 0
  /** How high it's looking: over the hills with the bike, but only part of the way into the air. */
  private high = 0
  private away = LOW
  private lead = 0
  private jolt = 0
  /** 1 on the grid, falling to 0 as the bike leaves it, once a race. */
  private grid = 0
  private aspect = 1
  resize(width: number, height: number) { this.aspect = width / height; this.camera.aspect = this.aspect; this.camera.updateProjectionMatrix() }
  shake(amount: number) { this.jolt = Math.min(1, Math.max(this.jolt, amount)) }
  update(c: Bike, dt: number, snap = false) {
    const pace = Math.min(1.15, Math.max(0, c.v) / BIKE.top), ease = (rate: number) => snap ? 1 : 1 - Math.exp(-rate * dt)
    this.yaw = wrap(this.yaw + wrap(c.way + wrap(c.yaw - c.way) * 0.4 - this.yaw) * ease(4.2)) // mostly where it's going, so a skid doesn't swing the picture
    this.away += (Math.max(LOW + (HIGH - LOW) * pace, NARROWEST / (VIEW * this.aspect)) - this.away) * ease(1.6)
    this.lead += (2.2 + Math.max(0, c.v) * 0.12 - this.lead) * ease(2.2)
    this.high += (c.y - c.off * 0.55 - this.high) * ease(5)
    const deep = this.away * VIEW, wide = deep * this.aspect, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw)
    this.reach = Math.hypot(deep * 1.45, wide * 1.2) / 2 + 9
    const lead = this.lead - deep * this.lower, side = wide * this.aside
    // A tall picture starts on the middle of the road, to fit all six bikes in, and moves over to its own once they're off.
    const gone = c.track.gap(-8, c.s)
    this.grid = Math.min(snap ? 1 : this.grid, gone < 0 ? 0 : Math.max(0, 1 - Math.max(0, gone - 8) / 60))
    const over = this.aspect < 1 && !this.lower ? -c.d * 0.95 * this.grid : 0
    this.focus.set(c.x + sin * lead + cos * (side - over), this.high, c.z + cos * lead - sin * (side - over))
    this.jolt *= Math.exp(-5 * dt)
    const t = performance.now() / 1000, sx = Math.sin(t * 61) * this.jolt * 0.5, sz = Math.cos(t * 47) * this.jolt * 0.5
    const back = Math.sin(TILT) * this.away
    this.camera.position.set(this.focus.x - sin * back + sx, this.high + Math.cos(TILT) * this.away, this.focus.z - cos * back + sz)
    this.camera.lookAt(this.focus.x + sx, this.high, this.focus.z + sz)
  }
}
