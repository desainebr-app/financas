/** Tino wears a Santa hat from 1 to 26 December, every year, by the date on the person's device. */
export const isChristmas = (d = new Date()) => d.getMonth() === 11 && d.getDate() <= 26

/** The hat, drawn over the 112 x 112 icon: it sits on the top left corner and its tip falls away from the name. */
export const HAT = `<g transform="rotate(-13 34 8)">
<path d="M2 6C6-24 24-42 44-40 60-37 68-18 70 6Z" fill="#d8232f"/>
<path d="M44-40C24-46-4-38-13-16L0-9C8-22 22-28 36-26Z" fill="#b81824"/>
<circle cx="-9" cy="-9" r="11" fill="#fff" stroke="#d9dee6" stroke-width="2"/>
<rect x="-6" y="0" width="84" height="20" rx="10" fill="#fff" stroke="#d9dee6" stroke-width="2"/></g>`

/** Browser tab icon with the hat, only during the season. */
export function dressTabIcon() {
  if (!isChristmas()) return
  const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-24 -46 158 158"><rect width="112" height="112" rx="26" fill="#00b894"/><circle cx="56" cy="56" r="34" fill="#fff"/><path d="M41 57l11 11 20-23" fill="none" stroke="#00b894" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>${HAT}</svg>`
  document.querySelector('link[rel="icon"]')?.setAttribute('href', 'data:image/svg+xml,' + encodeURIComponent(icon))
}
