import assert from 'node:assert/strict'
import { after, beforeEach, test } from 'node:test'
import { modules } from './harness.mjs'
const { server, result: [{ TRACKS }, { Track, VERGE, SKIRT }, { Bike, BIKES, BIKE, GROUND }, { Race, MANNERS, RIVALS, starsFor, ordinal }, Storage, { flight }] } = await modules(['game/Tracks', 'game/Track', 'game/Bike', 'game/Race', 'game/Storage', 'game/Driver'])
after(() => server.close())
const DT = 1 / 120, tracks = TRACKS.map(def => new Track(def)), GO = { steer: 0, throttle: 1, brake: 0, boost: 0, hop: 0 }
const store = new Map()
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
beforeEach(() => store.clear())

const name = t => t.def.name, big = t => t.mounds.filter(m => m.kind !== 'whoops' && m.kind !== 'rollers')
test('every track joins up, with room for the bales inside every corner', () => {
  for (const t of tracks) {
    t.points.forEach((p, i) => {
      const q = t.points[(i + 1) % t.points.length], gap = Math.hypot(q.x - p.x, q.z - p.z)
      assert.ok(Math.abs(gap - t.step) < 0.02, `${name(t)}: ${gap} m between points at ${(i * t.step).toFixed(0)} m`)
    })
    for (const b of t.bends) assert.ok(b.radius > t.edge((b.from + b.to) / 2) + 1, `${name(t)}: corner at ${b.from.toFixed(0)} m is too tight`)
    for (const s of [0, -6]) assert.ok(!t.at(s).curve && !t.height(s), `${name(t)}: the gate isn't on the flat`)
  }
})
test('no two parts of a track overlap, slopes and all', () => {
  for (const t of tracks) for (let i = 0; i < t.points.length; i += 3) for (let j = 0; j < i; j += 3) {
    const a = i * t.step, b = j * t.step
    if (Math.abs(t.gap(a, b)) < 60) continue
    const gap = Math.hypot(t.points[i].x - t.points[j].x, t.points[i].z - t.points[j].z)
    assert.ok(gap > t.edge(a) + t.edge(b) + SKIRT * 2, `${name(t)}: ${a.toFixed(0)} m and ${b.toFixed(0)} m are ${gap.toFixed(0)} m apart`)
  }
})
test('a place on the track is found again', () => {
  for (const t of tracks) for (let s = 0; s < t.length; s += 13) for (const d of [-t.def.half, 0, t.def.half]) {
    const p = t.beside(s, d), at = t.locate(p.x, p.z, s + 4)
    assert.ok(Math.abs(t.gap(at.s, s)) < 0.4 && Math.abs(at.d - d) < 0.1, `${name(t)} ${s} ${d}: ${at.s} ${at.d}`)
  }
})
test('jumps are on the straights, apart from each other, and start and end on the ground', () => {
  for (const t of tracks) t.mounds.forEach((m, i) => {
    assert.ok(t.height(m.from) < 0.01 && t.height(m.to) < 0.01 && t.height(m.lip) > 0.4, `${name(t)} ${m.kind}`)
    for (let s = m.from; s < m.to; s += 1) assert.equal(t.at(s).curve, 0, `${name(t)}: ${m.kind} on a corner`)
    if (i) assert.ok(m.from > t.mounds[i - 1].to, `${name(t)}: jumps run into each other`)
  })
})
test('every big jump has a range of speeds that lands it softly', () => {
  for (const t of tracks) for (const m of big(t)) {
    const soft = []; for (let v = 12; v <= 34; v += 0.25) if (flight(t, m.lip, v).hit < BIKE.land.soft) soft.push(v)
    assert.ok(soft.length >= 8 && soft[0] < 28, `${name(t)}: ${m.kind} at ${m.lip.toFixed(0)} m only lands at ${soft}`)
  }
})
test('all six start side by side', () => {
  for (const t of tracks) {
    const { racers } = new Race(t, { manners: 0 }), places = racers.map(r => r.bike.d).sort((a, b) => a - b)
    assert.equal(new Set(racers.map(r => r.bike.s.toFixed(2))).size, 1)
    assert.ok(places.every((d, i) => Math.abs(d) + BIKE.halfWidth <= t.at(-4).half && (!i || d - places[i - 1] > BIKE.halfWidth * 2 + 0.3)), places.join())
  }
})
/** A bike in the air over the flat, `high` up, held at a pitch until it lands. */
const fall = (pitch, high, more = {}) => {
  const b = new Bike(tracks[0], BIKES[0]); b.reset(8, 0)
  Object.assign(b, { v: 15, h: high, off: high, air: 0.5, pitch, ...more })
  for (let i = 0; i < 600 && !b.jump; i++) { if (b.flying) b.pitch = pitch; b.step(DT, { ...GO, throttle: 0 }) }
  return b
}
test('steering right goes right', () => {
  const b = new Bike(tracks[0], BIKES[0]); b.reset(8, 0)
  for (let i = 0; i < 90; i++) b.step(DT, { ...GO, steer: 1 })
  assert.ok(b.d > 0.5)
})
test('landing level is clean, landing on your head is not, and landing heavily costs speed', () => {
  const neat = fall(0, 0.8), nose = fall(-1.1, 0.8), back = fall(1.4, 0.8), heavy = fall(0, 5)
  assert.ok(neat.jump.clean && !neat.down && neat.v > 14)
  assert.ok(nose.jump.crashed && nose.down && back.jump.crashed)
  assert.ok(!heavy.jump.crashed && !heavy.jump.clean && heavy.v < neat.v - 0.8, `${heavy.v} against ${neat.v}`)
  for (let i = 0; i < 120 * 2; i++) nose.step(DT, GO)
  assert.ok(!nose.down && nose.v > 5, 'back on the bike')
})
test('in the air, Drive lifts the nose and Brake drops it', () => {
  const after = drive => { const b = new Bike(tracks[0], BIKES[0]); b.reset(8, 0); Object.assign(b, { v: 20, h: 6, off: 6, air: 0.5 }); for (let i = 0; i < 40; i++) b.step(DT, { ...GO, throttle: 0, ...drive }); return b.pitch }
  assert.ok(after({ throttle: 1 }) > after({}) + 0.2 && after({ brake: 1 }) < after({}) - 0.1)
})
test('letting go of Hop jumps, and holding it off a ramp is not a trick until it is pressed again', () => {
  const b = new Bike(tracks[0], BIKES[0]); b.reset(8, 0); b.v = 15
  for (let i = 0; i < 60; i++) b.step(DT, { ...GO, hop: 1 })
  assert.ok(b.crouch === 1 && !b.flying)
  let high = 0; for (let i = 0; i < 40; i++) { b.step(DT, GO); high = Math.max(high, b.off) }
  assert.ok(high > 0.5, `${high} m`)
  const c = new Bike(tracks[0], BIKES[0]); c.reset(8, 0); Object.assign(c, { v: 15, h: 6, off: 6, air: 0.5 })
  for (let i = 0; i < 30; i++) c.step(DT, { ...GO, hop: 1 })
  assert.equal(c.stunt, 0)
  c.step(DT, GO); for (let i = 0; i < 40; i++) c.step(DT, { ...GO, hop: 1 })
  assert.equal(c.stunt, 1)
})
test('showing off fills the boost, unless you are still at it when the ground arrives', () => {
  const show = until => { const b = new Bike(tracks[0], BIKES[0]); b.reset(8, 0); Object.assign(b, { v: 15, h: 5, off: 5, vy: 3, air: 0.5 }); b.step(DT, { ...GO, throttle: 0 }); for (let i = 0; i < 300 && !b.jump; i++) b.step(DT, { ...GO, throttle: 0, hop: b.off > until || b.vy > 0 ? 1 : 0 }); return b }
  const held = show(3.2), late = show(0)
  assert.ok(!held.jump.crashed && held.jump.trick > 0.2 && held.charge > 0.08, JSON.stringify(held.jump))
  assert.ok(late.jump.crashed && !late.charge)
})
test('no bike gets past the bales, whatever it does', () => {
  let seed = 7
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (const t of tracks) for (const def of BIKES) {
    const b = new Bike(t, def); b.reset(0, 0); b.charge = 1
    let drive = GO
    for (let i = 0; i < 120 * 60; i++) {
      if (i % 40 === 0) drive = { steer: Math.round(rand() * 2 - 1), throttle: rand() > 0.1 ? 1 : 0, brake: rand() > 0.85 ? 1 : 0, boost: rand() > 0.6 ? 1 : 0, hop: rand() > 0.6 ? 1 : 0 }
      if (i % 900 === 0) b.charge = 1
      b.step(DT, drive)
      assert.ok(Number.isFinite(b.x + b.z + b.v + b.yaw + b.y + b.pitch) && Math.abs(b.d) < b.half + VERGE + 0.05 && b.h > t.height(b.s) - 0.05, `${name(t)} ${def.name} at ${b.s}`)
      assert.ok(b.v < BIKE.top * 1.35 && b.off < 14, `${name(t)}: ${b.v} m/s, ${b.off} m up`)
    }
  }
})
test('no rival has your colour or your number', () => {
  for (const { colour, number } of RIVALS) {
    const [me, ...rest] = new Race(tracks[0], { manners: 0, colour, number }).racers
    assert.ok(me.colour === colour && me.number === number && rest.every(r => r.colour !== colour && r.number !== number))
  }
})
/** A bike dropped somewhere at 25 m/s, one step later. */
const drop = (t, s, d, mud = 0) => { const b = new Bike(t, BIKES[0]); b.reset(s, d); b.v = 25; b.mud = mud; b.step(DT, GO); return b }
test('mud slows the bike and sticks to it, and water washes it off', () => {
  const t = tracks[4], mud = t.puddles.find(p => p.kind === 'mud'), water = t.puddles.find(p => p.kind === 'water')
  const muddy = drop(t, mud.s, mud.d), dry = drop(t, 8, 0), wet = drop(t, water.s, water.d, 1)
  assert.ok(muddy.on === 'mud' && dry.on === 'dirt' && muddy.mud > dry.mud && muddy.v < dry.v)
  assert.ok(wet.on === 'water' && wet.mud < 1)
  assert.ok(GROUND.water.top < GROUND.mud.top && GROUND.mud.top < GROUND.dirt.top)
})
test('each bike is best at something', () => {
  const best = key => BIKES.reduce((a, b) => b[key] > a[key] ? b : a).name
  assert.deepEqual(['top', 'accel', 'corner', 'land'].map(best), ['Walrus', 'Biscuit', 'Skylark', 'Walrus'])
})
test('boost is faster, and runs out', () => {
  const run = charge => { const b = new Bike(tracks[0], BIKES[0]); b.reset(8, 0); b.v = 20; b.charge = charge; for (let i = 0; i < 90; i++) b.step(DT, { ...GO, boost: 1 }); return b }
  assert.ok(run(1).v > run(0).v + 3); assert.equal(run(0.2).charge, 0)
})
test('riding backwards over the line is not a lap', () => {
  const race = new Race(tracks[0], { manners: 0 }); race.racers.length = 1; race.countdown = 0
  for (let i = 0; i < 120 * 20; i++) { const r = Math.floor(i / 300) % 2; race.step(DT, { steer: 0, throttle: r ? 0 : 0.6, brake: r ? 1 : 0, boost: 0, hop: 0 }) }
  assert.equal(race.player.laps.length, 0)
})
test('everyone finishes every race without falling off much, and ruder is faster', () => {
  for (const t of tracks) {
    let last = Infinity
    for (const manners of MANNERS.keys()) {
      const race = new Race(t, { manners, auto: true })
      let stuck = 0
      const recover = race.recover.bind(race); race.recover = r => { stuck++; recover(r) }
      while (!race.racers.every(r => r.finish) && race.time < 300) race.step(DT)
      assert.ok(race.racers.every(r => r.finish && r.laps.length === t.def.laps), `${name(t)} ${manners}`)
      assert.ok(stuck < 3, `${name(t)} ${manners}: stuck ${stuck} times`)
      assert.ok(race.racers.reduce((n, r) => n + r.crashes, 0) < 4, `${name(t)} ${manners}: crashes ${race.racers.map(r => r.crashes)}`)
      const best = Math.min(...race.racers.slice(1).map(r => r.finish))
      assert.ok(best < last, `${name(t)}: ${manners} isn't faster`); last = best
    }
    for (const bike of BIKES) { // the same rider on the player's bike, on an empty track, beats the fastest rude rival
      const race = new Race(t, { manners: 2, bike, auto: true }); race.racers.length = 1
      while (!race.player.finish) race.step(DT)
      assert.ok(race.player.finish < last, `${name(t)} on ${bike.name}: ${race.player.finish} against ${last}`)
    }
  }
})
test('the same race runs the same way every time', () => {
  const run = () => { const race = new Race(tracks[1], { manners: 1, auto: true }); for (let i = 0; i < 4000; i++) race.step(DT); return race.racers.map(r => r.distance) }
  assert.deepEqual(run(), run())
})
test('a harder win counts for the easier stars', () => {
  assert.deepEqual(starsFor(1, 0), [true, false, false]); assert.deepEqual(starsFor(1, 2), [true, true, true]); assert.deepEqual(starsFor(2, 2), [false, false, false])
  assert.deepEqual([1, 2, 3, 4, 6].map(ordinal), ['1st', '2nd', '3rd', '4th', '6th'])
})
test('a podium opens the next track, bests are kept, and bad data starts fresh', () => {
  const ids = TRACKS.map(t => t.id), { saveRace, unlocked, loadBest } = Storage
  assert.ok(unlocked(ids, 0) && !unlocked(ids, 1))
  saveRace(ids[0], [false, false, false], 4, 90, 28); assert.ok(!unlocked(ids, 1))
  saveRace(ids[0], [true, false, false], 1, 80, 25); assert.ok(unlocked(ids, 1) && !unlocked(ids, 2))
  assert.ok(saveRace(ids[0], [false, false, false], 5, 99, 24).record)
  assert.deepEqual(loadBest(ids[0]), { stars: [true, false, false], place: 1, time: 80, lap: 24 })
  for (const bad of ['{', '{"stars":3}', '[]', '7']) { store.set('tt-bigair:track:' + ids[0], bad); assert.equal(loadBest(ids[0]), null) }
})
