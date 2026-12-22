/**
 * Background patterns. Every pattern is a small SVG tile repeated over the page.
 * Illustrated themes bring their own colours; plain colours get the Tino
 * texture (the logo and its outline, alternating on the diagonal).
 */

export type Palette = Record<string, string>

export type ThemeDef = {
  id: string
  name: string
  /** page colour behind the drawing */
  bg: string
  /** buttons, rings, links */
  accent: string
  /** text drawn straight on the page */
  on: string
  colors: Palette
  tile: (c: Palette) => string
}

const svg = (w: number, h: number, body: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${body}</svg>`)}")`

/**
 * The Tino texture: the app icon (rounded square, coin and check) drawn in thin
 * line on a grid tilted about 14 degrees. The tilt comes from lattice steps of
 * (4, 1) and (-1, 4) cells, which repeat exactly every 17 cells, so the tile is seamless.
 */
function iconLattice(draw: (x: number, y: number) => string, k = 17) {
  const T = 17 * k
  let body = ''
  for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
    const x = (4 * i - j) * k, y = (i + 4 * j) * k
    if (x > -60 && x < T + 60 && y > -60 && y < T + 60) body += draw(x, y)
  }
  return svg(T, T, body)
}

const ANGLE = -Math.atan(1 / 4) * 180 / Math.PI

export function logoTexture(_page: string, ink: string, alpha: number) {
  return iconLattice((x, y) => `<g transform='translate(${x} ${y}) rotate(${ANGLE})' fill='none' stroke='${ink}' stroke-opacity='${alpha}' stroke-width='1.3' stroke-linecap='round' stroke-linejoin='round'>
    <rect x='-25' y='-25' width='50' height='50' rx='13'/><circle r='13'/><path d='M-5.5 0.5l3.6 3.6 7-7.6'/></g>`)
}

/** The Tino theme: the app icon itself, white coins on the brand green. */
export function tinoTexture(c: Palette) {
  return iconLattice((x, y) => `<g transform='translate(${x} ${y}) rotate(${ANGLE})' stroke-linecap='round' stroke-linejoin='round'>
    <rect x='-25' y='-25' width='50' height='50' rx='13' fill='${c.tile}'/><circle r='14' fill='${c.coin}'/><path d='M-6 0.5l4 4 8-8.6' fill='none' stroke='${c.check}' stroke-width='3.4'/></g>`)
}

function bear(x: number, y: number, s: number, r: number, c: Palette) {
  return `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})'>
    <circle cx='-15' cy='-15' r='9' fill='${c.fur}'/><circle cx='15' cy='-15' r='9' fill='${c.fur}'/>
    <circle cx='-15' cy='-15' r='4.5' fill='${c.inner}'/><circle cx='15' cy='-15' r='4.5' fill='${c.inner}'/>
    <circle r='20' fill='${c.fur}'/>
    <ellipse cy='7' rx='9' ry='6.5' fill='${c.muzzle}'/>
    <ellipse cy='3.6' rx='3.4' ry='2.4' fill='${c.ink}'/>
    <path d='M0 6v2.6M-2.6 9.4q2.6 2 5.2 0' fill='none' stroke='${c.ink}' stroke-width='1.1' stroke-linecap='round'/>
    <circle cx='-7.5' cy='-3' r='2' fill='${c.ink}'/><circle cx='7.5' cy='-3' r='2' fill='${c.ink}'/>
    <circle cx='-6.8' cy='-3.7' r='.6' fill='#fff'/><circle cx='8.2' cy='-3.7' r='.6' fill='#fff'/>
    <circle cx='-12' cy='4' r='2.6' fill='${c.blush}' opacity='.55'/><circle cx='12' cy='4' r='2.6' fill='${c.blush}' opacity='.55'/>
  </g>`
}

function heart(x: number, y: number, s: number, fill: string) {
  return `<path transform='translate(${x} ${y}) scale(${s})' d='M0 3C-4-1-6-3-3.5-5.2-2-6.4 0-5.2 0-3.6 0-5.2 2-6.4 3.5-5.2 6-3 4-1 0 3z' fill='${fill}'/>`
}

function fox(x: number, y: number, s: number, r: number, c: Palette) {
  return `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})'>
    <path d='M-21-4L-17-27-5-13Q0-15 5-13L17-27 21-4Q20 12 0 20-20 12-21-4z' fill='${c.fur}'/>
    <path d='M-16-22L-12-13-7.5-15zM16-22L12-13 7.5-15z' fill='${c.ink}' opacity='.85'/>
    <path d='M-21-4Q-12 1-8 9-4 14 0 13 4 14 8 9 12 1 21-4 20 12 0 20-20 12-21-4z' fill='${c.cheek}'/>
    <path d='M-11-2.5q3 2.6 6 0M5-2.5q3 2.6 6 0' fill='none' stroke='${c.ink}' stroke-width='1.6' stroke-linecap='round'/>
    <ellipse cy='11.5' rx='2.8' ry='2' fill='${c.ink}'/>
  </g>`
}

function leaf(x: number, y: number, s: number, r: number, fill: string) {
  return `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})'><path d='M0-8Q6-3 0 8-6-3 0-8z' fill='${fill}'/><path d='M0-6V9' stroke='${fill}' stroke-width='.8' opacity='.6'/></g>`
}

function star(x: number, y: number, s: number, r: number, c: Palette) {
  const p = 'M0-20L5.9-8.1 19-6.2 9.5 3.1 11.8 16.2 0 10 -11.8 16.2 -9.5 3.1 -19-6.2 -5.9-8.1z'
  return `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})' stroke-linejoin='round'>
    <path d='${p}' fill='${c.star}' stroke='${c.edge}' stroke-width='1.4'/>
    <path d='${p}' transform='scale(.78)' fill='none' stroke='${c.stitch}' stroke-width='1.3' stroke-dasharray='2.6 2.2' stroke-linecap='round'/>
  </g>`
}

function flower(x: number, y: number, s: number, r: number, c: Palette) {
  const petals = Array.from({ length: 10 }, (_, i) => `<ellipse cy='-9' rx='3.2' ry='7' transform='rotate(${i * 36})'/>`).join('')
  return `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})' fill='none' stroke='${c.line}' stroke-width='1' stroke-linecap='round'>
    <path d='M0 14Q-2 30 6 44M2 26Q12 22 16 14Q8 16 2 26M-1 34Q-12 32-16 24Q-7 25-1 34'/>
    <g fill='${c.fill}'>${petals}</g>
    <circle r='4.5' fill='${c.line}'/>
    <circle r='7' stroke-dasharray='1 2'/>
  </g>`
}

function sprig(x: number, y: number, s: number, r: number, c: Palette) {
  const dots = [[0, -14], [4, -10], [-4, -9], [7, -4], [-7, -3]].map(([a, b]) => `<circle cx='${a}' cy='${b}' r='1.8' fill='${c.line}'/>`).join('')
  return `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})' stroke='${c.line}' fill='none' stroke-width='.9' stroke-linecap='round'>
    <path d='M0 14V-12M0 2L6-3M0 6L-6 1'/>${dots}
  </g>`
}

function cherries(x: number, y: number, s: number, r: number, c: Palette) {
  return `<g transform='translate(${x} ${y}) rotate(${r}) scale(${s})'>
    <path d='M-7 6Q-5-8 4-16M7 8Q6-6 4-16' fill='none' stroke='${c.stem}' stroke-width='1.6' stroke-linecap='round'/>
    <path d='M4-16Q12-20 16-13Q9-11 4-16z' fill='${c.leaf}'/>
    <circle cx='-7' cy='10' r='7' fill='${c.fruit}'/><circle cx='7' cy='12' r='7' fill='${c.fruit}'/>
    <circle cx='-9.5' cy='7.5' r='1.8' fill='#fff' opacity='.75'/><circle cx='4.5' cy='9.5' r='1.8' fill='#fff' opacity='.75'/>
  </g>`
}

export const THEMES: ThemeDef[] = [
  {
    id: 'tino', name: 'Tino', bg: '#00b894', accent: '#00a382', on: '#ffffff',
    colors: { tile: '#00aa88', coin: '#c8f2e7', check: '#00aa88' },
    tile: tinoTexture,
  },
  {
    id: 'ursinhos', name: 'Ursinhos', bg: '#7a4e32', accent: '#8b5a3c', on: '#ffffff',
    colors: { fur: '#b98458', inner: '#8a5a3a', muzzle: '#ecd3b2', ink: '#3a2416', blush: '#e89a8a', dot: '#9a6a46' },
    tile: (c) => svg(150, 150, bear(38, 44, 1, -8, c) + bear(112, 118, .8, 10, c) + heart(112, 36, 1.1, c.dot) + heart(34, 122, .9, c.dot) + `<circle cx='75' cy='80' r='2' fill='${c.dot}'/><circle cx='140' cy='70' r='1.6' fill='${c.dot}'/>`),
  },
  {
    id: 'raposinhas', name: 'Raposinhas', bg: '#c85a22', accent: '#d2601f', on: '#ffffff',
    colors: { fur: '#f19a4e', cheek: '#fff3e6', ink: '#3b1f12', leaf: '#f5c06f', leaf2: '#a8441a' },
    tile: (c) => svg(150, 150, fox(40, 46, 1, -6, c) + fox(112, 116, .78, 12, c) + leaf(118, 34, 1.3, 30, c.leaf) + leaf(30, 118, 1.1, -40, c.leaf2) + leaf(78, 84, .8, 70, c.leaf) + `<circle cx='142' cy='86' r='1.8' fill='${c.leaf}'/><circle cx='70' cy='14' r='1.4' fill='${c.leaf}'/>`),
  },
  {
    id: 'aconchego', name: 'Aconchego', bg: '#8f1f24', accent: '#b3262b', on: '#ffffff',
    colors: { band: '#f3e4cc', star: '#c0353a', edge: '#6e151a', stitch: '#f6e8d2' },
    tile: (c) => svg(160, 160, `
      <defs><pattern id='g' width='20' height='20' patternUnits='userSpaceOnUse'><rect width='10' height='20' fill='${c.band}' opacity='.16'/><rect width='20' height='10' fill='${c.band}' opacity='.16'/></pattern></defs>
      <rect width='160' height='160' fill='url(#g)'/>` + star(42, 46, 1.25, -12, c) + star(122, 122, .85, 14, c) + star(128, 30, .55, 8, c)),
  },
  {
    id: 'jardim', name: 'Jardim azul', bg: '#f4eee0', accent: '#2f54a6', on: '#1c2b57',
    colors: { line: '#3557a8', fill: '#dfe6f4' },
    tile: (c) => svg(170, 170, `<g opacity='.55'>` + flower(46, 40, 1.15, -10, c) + flower(128, 118, .9, 18, c) + sprig(128, 34, 1.1, 20, c) + sprig(40, 132, 1, -25, c) + `</g>`),
  },
  {
    id: 'cerejinhas', name: 'Cerejinhas', bg: '#f5f1e6', accent: '#c8323a', on: '#1c2b4a',
    colors: { check: '#a9c6e8', fruit: '#d33a3f', stem: '#7a5a2a', leaf: '#5d9a4a' },
    tile: (c) => svg(96, 96, `<rect width='48' height='48' fill='${c.check}' opacity='.4'/><rect x='48' y='48' width='48' height='48' fill='${c.check}' opacity='.4'/>` + cherries(72, 22, .95, 8, c) + cherries(24, 72, .85, -14, c)),
  },
]

export const themeById = (id: string | null | undefined) => THEMES.find((t) => t.id === id) ?? null
