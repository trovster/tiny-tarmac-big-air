![Tiny Tarmac: Big Air. Motocross bikes flying off the top of a dirt ramp in a cloud of dust, one with its rider stretched out behind it.](public/assets/img/og-image.jpg)

# Tiny Tarmac: Big Air

> **What goes up lands eventually.**

[![Play Tiny Tarmac: Big Air](play-the-game.svg)](https://tiny-tarmac-big-air.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/tiny-tarmac/big-air/)

Motocross: short races, all jumps, with all six bikes side by side behind the gate. Every jump has a speed that lands it, and a yellow board that says what it is. Get it right and you keep going. Get it wrong and you keep going without the bike.

One of the Tiny Tarmac **Two Wheels** games: racing games, set in the same small world as [Tiny Tarmac](https://games.trovster.com/tiny-tarmac/), with no parcels.

## How to play

Finish in the top three to open the next track. **Come down with your wheels level with the ground.** In the air, Drive lifts the nose, Brake drops it, and with neither it follows the way you're falling. Too fast, and you land on the flat, which costs speed. Too far over, and you land on your head.

**Clean landings fill the boost, and showing off fills it faster.** Press Hop in the air, hold it for as long as you dare, and let go before the ground arrives. On the ground, hold Hop to crouch and let go to jump: off the end of a ramp, it goes further.

Choose a track and your rivals, then a bike. Each has its own colour and its own number, from 00 to 99. Drag the turntable to turn the bike round yourself.

| Track | |
| --- | --- |
| 1. Molehill | A farm and four friendly jumps, in the morning |
| 2. Deep End | Down into the quarry, and up again, at midday |
| 3. Bucket & Spade | The beach, at sunset, on sand |
| 4. Timber | Through the forest, under grey skies |
| 5. Wet Weekend | The valley, in the rain |
| 6. Lights Out | The stadium, at night |

Every race is three laps.

Each track has three stars, for winning against three kinds of rival. A harder win earns the easier stars as well.

| Rivals | |
| --- | --- |
| **Polite** | Slower, and they wait for you if you fall behind |
| **Pushy** | Quicker, and they'll use a gap |
| **Rude** | Nearly as quick as you, and they'll make a gap |

| Bike | |
| --- | --- |
| **Pogo** | Good at everything |
| **Skylark** | From about 1972, with the most grip in corners |
| **Biscuit** | A pit bike that gets away quickest, but has the lowest top speed |
| **Walrus** | The fastest, and forgives the heaviest landings, but doesn't care for corners |

| | Keyboard | Touch |
| --- | --- | --- |
| Steer | ← → or A D | Left thumb |
| Drive (in the air: nose up) | ↑ or W | Drive |
| Brake and reverse (in the air: nose down) | ↓ or S | Brake |
| Hop (in the air: show off) | Space | Hop |
| Boost | B | Boost |
| Back to the middle of the track | R | ↻ |
| Pause / mute | P or Escape / M | Buttons |

It runs offline once it has loaded, and can be added to a phone's home screen.

## Development

```bash
npm install
npm run dev          # http://localhost:5173/
npm test             # the tracks, the riding, the rivals, the rules, and the brand files
npm run build
npm run artwork      # icons, logo, artwork, social card and launch images: see docs/artwork.md
node tests/play.mjs  # the computer races every track at every difficulty, and prints the times
```

`?track=5` starts a race straight away, with `&manners=3` to choose the rivals, and `?unlock` opens every track.

`src/game/Tracks.ts` has the tracks: a list of corners, each with a radius, then where the jumps and the mud are. `Track.ts` turns those into a shape with a height everywhere, and finds the quickest line round it. `Bike.ts` is the riding and the flying, `Driver.ts` the rivals and `Race.ts` the rules, at a fixed 120 steps a second. None of those draw anything. `src/venue/Venue.ts` builds the place round whichever track it is given, a few milliseconds at a time so that the menus stay smooth, and `scenery.ts` fills in the farm, quarry, beach, forest, valley or stadium. `src/bikes.ts` makes the bikes, their riders and the mud on them, and `Showroom.ts` draws the garage. Three.js, TypeScript and Vite; every model and sound is made in code.
