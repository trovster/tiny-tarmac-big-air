const FONT = 'font-family="Barlow, sans-serif" font-weight="900" font-style="italic"'
/** A waving chequered flag, 5 squares by 3: `at` is a point on the cloth, from 0 to 1 each way. */
const at = (u: number, v: number) => `${(-17 + 122 * u - 9 * v).toFixed(1)} ${(46 + 72 * v - 8 * Math.sin(2 * Math.PI * u)).toFixed(1)}`
const cloth = (u0: number, u1: number, v0: number, v1: number) => {
  const across = Array.from({ length: 9 }, (_, i) => u0 + (u1 - u0) * i / 8)
  return `M${[...across.map(u => at(u, v0)), ...across.reverse().map(u => at(u, v1))].join('L')}z`
}
const SQUARES = Array.from({ length: 15 }, (_, i) => [i % 5, Math.floor(i / 5)]).filter(([x, y]) => (x + y) % 2 === 0).map(([x, y]) => cloth(x / 5, (x + 1) / 5, y / 3, (y + 1) / 3)).join('')
const POLE = 'M-35 168L-16 42'
/** The chequered flag, the same as on the Flat Out games. */
export const FLAG = `<path d="${POLE}" stroke="#1d1e23" stroke-width="18" stroke-linecap="round"/><path d="${POLE}" stroke="#7b8594" stroke-width="7" stroke-linecap="round"/>
    <path fill="#fff" d="${cloth(0, 1, 0, 1)}"/><path fill="#1d1e23" d="${SQUARES}"/><path fill="none" stroke="#1d1e23" stroke-width="7" stroke-linejoin="round" d="${cloth(0, 1, 0, 1)}"/>`
/** A motocross bike and its rider, facing right: about 260 × 200 from the origin, with the wheels on y = 188. */
const FRAME = 'M10 86l62 4 38-4q24-22 62-16l22 20-32 38-26-18H86l-26-8z', GUARD = 'M174 112q36-24 82-2l-6 10q-34-12-68 2z', PIPE = 'M34 100l58 8-3 18-58-8z'
const SHIRT = 'M100 84q-6-38 22-54l30 12q0 24-20 46z', LEG = 'M112 88l40 14-18 38', ARM = 'M136 46l20 24 28-8', FORK = 'M184 56l30 96', PEAK = 'M146-6l46-4-4 12-38 6z'
const wheel = (x: number) => `<circle cx="${x}" cy="151" r="33" fill="#c9ccd2" stroke="#1d1e23" stroke-width="16"/><path d="M${x - 24} 151h48M${x} 127v48" stroke-width="3"/><circle cx="${x}" cy="151" r="8" fill="#ffbe3d" stroke-width="6"/>`
const line = (d: string, wide: number, colour: string) => `<path fill="none" stroke-linecap="round" d="${d}" stroke-width="${wide + 12}"/><path fill="none" stroke-linecap="round" d="${d}" stroke-width="${wide}" stroke="${colour}"/>`
const BIKE = `<g stroke="#1d1e23" stroke-width="7" stroke-linejoin="round">
    ${line('M54 151l66-16', 7, '#9aa0a8')}${wheel(54)}${line(FORK, 8, '#ffbe3d')}${wheel(214)}
    <path fill="#5b5e66" d="M94 104h62l6 32q-32 18-64 4z"/><path fill="#d3d8dd" d="${PIPE}"/>
    <path fill="#8fd3f0" d="${GUARD}"/><path fill="#8fd3f0" d="${FRAME}"/><path fill="#fff" stroke-width="5" d="M146 82l32 2 6 7-20 22z"/>
    ${line(LEG, 15, '#3a3f4d')}<path fill="#fff" d="M120 134l26 6 14 10-2 12h-42z"/>
    <path fill="#d8352c" d="${SHIRT}"/>${line(ARM, 13, '#d8352c')}
    <circle cx="146" cy="16" r="25" fill="#fff"/><path fill="#2f3138" d="M146 8l27-2 1 18-26 1z"/><path fill="#8fd3f0" stroke-width="6" d="${PEAK}"/>
  </g>`
/** The white border that goes behind it. */
const OUTLINE = `<path d="${FRAME}${GUARD}${PIPE}${SHIRT}${PEAK}M94 104h62l6 32v26H98z"/><path fill="none" stroke-linecap="round" d="${ARM}${FORK}"/><circle cx="54" cy="151" r="38"/><circle cx="214" cy="151" r="38"/><circle cx="146" cy="16" r="25"/>`
/** The app icon, 320 × 320: the bike leaving the top of a ramp, in front of the flag. */
const RAMP = 'M-60 290v-52q190 4 344-66l76 30v88z', LEAVING = 'translate(2 4) rotate(-17 134 150)', BEHIND = 'translate(26 -52) scale(1.25)'
export const ICON = `
  <g fill="#fff" stroke="#fff" stroke-width="24" stroke-linejoin="round"><g transform="${LEAVING}">${OUTLINE}</g><g transform="${BEHIND}"><path stroke-width="20" d="${cloth(0, 1, 0, 1)}"/><path d="${POLE}" stroke-width="34" stroke-linecap="round"/></g></g>
  <g transform="${BEHIND}">${FLAG}</g>
  <path fill="#c98a4b" stroke="#1d1e23" stroke-width="8" stroke-linejoin="round" d="${RAMP}"/><path fill="none" stroke="#fff6e4" stroke-width="10" d="M206 197l76-28"/>
  <g transform="${LEAVING}">${BIKE}</g>`
/** The same without the flag, for when it's 32 pixels wide. */
export const TINY = `<path fill="#c98a4b" d="${RAMP}"/><g transform="${LEAVING}"><g fill="#fff" stroke="#fff" stroke-width="22" stroke-linejoin="round">${OUTLINE}</g>${BIKE}</g>`
/** Where they stand on the logo: the flag is in the same place on every game in the series, and stays inside the end of the slab under it. */
const BIKE_AT = 'translate(556 27) scale(.9)', FLAG_AT = 'translate(860 34) scale(.95)'
/** The title lockup: Tiny Tarmac's road-sign slabs with the bike and the chequered flag, and a plate for the game's name. */
export const LOGO = `<svg class="logo-art" viewBox="0 -24 1000 624" role="img" aria-label="Tiny Tarmac: Big Air">
  <g transform="rotate(-3 500 300)">
    <g fill="#fff" stroke="#fff" stroke-width="34" stroke-linejoin="round"><path d="M78 66h432l-22 146H56zM52 200h922l-34 224H18z"/><g transform="${FLAG_AT}"><path d="${cloth(0, 1, 0, 1)}"/><path d="${POLE}" stroke-width="50" stroke-linecap="round"/></g><g transform="${BIKE_AT}">${OUTLINE}<path d="M54 151h160v38H54z"/></g><path d="M196 414h610l-14 102H182z"/></g>
    <path fill="#26272d" d="M78 66h432l-22 146H56zM52 200h922l-34 224H18z"/>
    <path fill="#34353d" d="M66 372h880l-8 52H18l4-24z"/>
    <g fill="#f3ead6"><path d="M66 387h70l-2 12H64zM186 387h70l-2 12h-70zM306 387h70l-2 12h-70zM426 387h70l-2 12h-70zM546 387h70l-2 12h-70zM666 387h70l-2 12h-70zM786 387h70l-2 12h-70z"/></g>
    <g ${FONT}>
      <text x="92" y="190" font-size="156" fill="#ffbe3d" textLength="372" lengthAdjust="spacingAndGlyphs">TINY</text>
      <text x="58" y="364" font-size="216" fill="#fff" textLength="872" lengthAdjust="spacingAndGlyphs">TARMAC</text>
    </g>
    <g transform="${FLAG_AT}">${FLAG}</g>
    <g transform="${BIKE_AT}">${BIKE}</g>
    <path fill="#8fd3f0" stroke="#26272d" stroke-width="10" stroke-linejoin="round" d="M196 416h610l-14 100H182z"/>
    <text x="494" y="497" text-anchor="middle" ${FONT} font-size="90" fill="#26272d" textLength="540" lengthAdjust="spacingAndGlyphs">BIG AIR</text>
    <text x="494" y="578" text-anchor="middle" ${FONT} font-size="44" fill="#fff6e4" stroke="#26272d" stroke-width="14" stroke-linejoin="round" paint-order="stroke">What goes up lands eventually.</text>
  </g></svg>`
