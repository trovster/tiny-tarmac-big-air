// Lets the computer ride whole races and prints how it got on: node tests/play.mjs [track]
import { modules } from './harness.mjs'
const { server, result: [{ TRACKS }, { Track }, { Race, MANNERS, ordinal }, { BIKES }, { flight }] } = await modules(['game/Tracks', 'game/Track', 'game/Race', 'game/Bike', 'game/Driver'])
for (const def of TRACKS.filter((_, i) => !process.argv[2] || i === process.argv[2] - 1)) {
  const track = new Track(def)
  console.log(`\n${def.name}: ${track.length.toFixed(0)} m, ${track.bends.length} corners`)
  for (const m of track.mounds) if (!/whoops|rollers/.test(m.kind)) console.log(`  ${m.kind} at ${m.from.toFixed(0)} m, lands well at ${Array.from({ length: 25 }, (_, i) => 8 + i).filter(v => flight(track, m.lip, v).hit < 6.2).join(' ')} m/s`)
  for (const bike of BIKES) { // an empty track: what the bike can do
    const race = new Race(track, { manners: 2, bike, auto: true }); race.racers.length = 1
    let clean = 0, jumps = 0
    while (!race.player.finish && race.time < 300) { race.step(1 / 120); const { jump } = race.player; if (jump) { jumps++; if (jump.clean) clean++; race.player.jump = undefined } }
    console.log(`  Alone   ${bike.name.padEnd(8)}      you ${race.player.finish.toFixed(1)}s, best lap ${race.bestLap.toFixed(2)}s, clean ${clean}/${jumps}, longest ${race.player.longest.toFixed(0)} m, in the air ${race.player.aloft.toFixed(0)}s, crashes ${race.player.crashes}`)
  }
  for (const [m, { name }] of MANNERS.entries()) for (const bike of m === 2 ? BIKES : [BIKES[0]]) {
    const race = new Race(track, { manners: m, bike, auto: true })
    let hits = 0, recovered = 0, top = 0
    const recover = race.recover.bind(race); race.recover = r => { recovered++; recover(r) }
    while (!race.racers.every(r => r.finish) && race.time < 300) {
      race.step(1 / 120)
      for (const { bike: b } of race.racers) { if (b.hit > 4) hits++; b.hit = 0 }
      top = Math.max(top, race.player.bike.v)
    }
    console.log(`  ${name.padEnd(7)} ${bike.name.padEnd(8)} ${ordinal(race.place)}  you ${race.player.finish.toFixed(1)}s, top ${top.toFixed(0)} m/s | rivals ${race.racers.slice(1).map(r => r.finish.toFixed(1)).join(' ')} | first ${race.order[0].name} | hard hits ${hits}, stuck ${recovered}, crashes ${race.racers.map(r => r.crashes).join('')}`)
  }
}
await server.close()
