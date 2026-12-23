/** Tino wears a Santa hat from 1 to 26 December, every year, by the date on the person's device. */
export const isChristmas = (d = new Date()) => d.getMonth() === 11 && d.getDate() <= 26

/** The hat, drawn over the 112 x 112 icon: it sits on the top left corner and its tip falls away from the name. */
export const HAT = `<g transform="rotate(-13 34 8)">
<path d="M2 6C6-24 24-42 44-40 60-37 68-18 70 6Z" fill="#d8232f"/>
<path d="M44-40C24-46-4-38-13-16L0-9C8-22 22-28 36-26Z" fill="#b81824"/>
<circle cx="-9" cy="-9" r="11" fill="#fff" stroke="#d9dee6" stroke-width="2"/>
<rect x="-6" y="0" width="84" height="20" rx="10" fill="#fff" stroke="#d9dee6" stroke-width="2"/></g>`

/** New Year: from 00:00 on 1 January to the end of 3 January. */
export const isNewYear = (d = new Date()) => d.getMonth() === 0 && d.getDate() <= 3

/** Silver for the icon itself. The ids repeat when the icon is drawn twice on a page, always with the same colours. */
export const SILVER = `<defs><linearGradient id="tino-silver" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f6f9"/><stop offset=".35" stop-color="#b4bbc6"/><stop offset=".55" stop-color="#e6e9ee"/><stop offset="1" stop-color="#8d96a4"/></linearGradient><linearGradient id="tino-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe89a"/><stop offset=".5" stop-color="#f0b92e"/><stop offset="1" stop-color="#c98a0c"/></linearGradient></defs>`
export const SILVER_CHECK = '#6f7988'

/** Golden party glasses with the year split between the lenses (20 | 27), worn like on a face: the arms hold on to the sides of the icon. */
export function newYearGlasses(d = new Date()) {
  const y = String(d.getFullYear())
  const lens = (x: number, t: string) => `<rect x="${x}" y="13" width="43" height="38" rx="14" fill="#17181c" stroke="url(#tino-gold)" stroke-width="6"/><text x="${x + 21.5}" y="42" text-anchor="middle" textLength="32" lengthAdjust="spacingAndGlyphs" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="28" fill="#ffd860">${t}</text>`
  const arm = (side: string) => `<path ${side} d="M11 25H1Q-4 25-4 30V38" fill="none" stroke="#a86f08" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><path ${side} d="M11 24H1Q-4 24-4 29V37" fill="none" stroke="#f0b92e" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`
  return `${arm('')}${arm('transform="matrix(-1 0 0 1 112 0)"')}<path d="M51 26Q56 20 61 26" fill="none" stroke="url(#tino-gold)" stroke-width="6" stroke-linecap="round"/>${lens(9, y.slice(0, 2))}${lens(60, y.slice(2))}`
}

/** What the browser tab icon wears today. Outside the seasons the plain file is used. */
export function dressTabIcon() {
  const party = isNewYear()
  if (!party && !isChristmas()) return
  const check = party ? SILVER_CHECK : '#00b894'
  const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${party ? '-10 -10 132 132' : '-24 -46 158 158'}">${party ? SILVER : ''}<rect width="112" height="112" rx="26" fill="${party ? 'url(#tino-silver)' : '#00b894'}"/><circle cx="56" cy="${party ? 70 : 56}" r="34" fill="#fff"/><path d="M41 ${party ? 78 : 57}l11 11 20-23" fill="none" stroke="${check}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>${party ? newYearGlasses() : HAT}</svg>`
  document.querySelector('link[rel="icon"]')?.setAttribute('href', 'data:image/svg+xml,' + encodeURIComponent(icon))
}
