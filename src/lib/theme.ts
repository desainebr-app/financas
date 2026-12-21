import { setBars } from './native'

function hexToRgb(hex: string) {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function luminance(hex: string) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (l1 + 0.05) / (l2 + 0.05)
}

/**
 * The derived tones of the user's colour. Text on the accent switches between
 * black and white for legibility, and the accent used as text is
 * darkened/lightened until it reaches 4.5:1 on the surface.
 */
export function themeVars(color: string, dark: boolean): Record<string, string> {
  const surface = dark ? '#17181c' : '#ffffff'
  const towards = dark ? '#ffffff' : '#000000'
  let textAccent = color
  for (let i = 0; i < 10 && contrast(textAccent, surface) < 4.5; i++) {
    textAccent = mix(color, towards, (i + 1) * 0.1)
  }

  // the check sits on a white coin, so very light colours are darkened until visible
  let check = color
  for (let i = 0; i < 10 && contrast(check, '#ffffff') < 2.2; i++) check = mix(color, '#000000', (i + 1) * 0.1)

  // the page itself takes the chosen colour (deepened in dark mode); cards stay neutral
  const page = dark ? mix(color, '#0f1013', 0.65) : color
  const on = (c: string) => (contrast(c, '#ffffff') >= contrast(c, '#111111') ? '#ffffff' : '#111111')
  return { '--accent': color, '--on-accent': on(color), '--accent-text': textAccent, '--logo-check': check, '--page': page, '--on-page': on(page) }
}

/** Applies the user's chosen colour to the whole app. */
export function applyTheme(color: string, dark: boolean) {
  const root = document.documentElement
  setBars(dark)
  root.dataset.theme = dark ? 'dark' : 'light'
  const vars = themeVars(color, dark)
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', vars['--page'])
}

function mix(a: string, b: string, t: number) {
  const ra = hexToRgb(a)
  const rb = hexToRgb(b)
  return '#' + ra.map((v, i) => Math.round(v + (rb[i] - v) * t).toString(16).padStart(2, '0')).join('')
}

/** Colours of a category icon: soft tile with a stronger line, or solid tile with a white line when the colour is near black. */
export function iconTones(color: string) {
  if (luminance(color) < 0.03) return { tile: color, light: '#ffffff', dark: '#ffffff' }
  let light = mix(color, '#000000', 0.15)
  for (let i = 2; i < 9 && contrast(light, '#ffffff') < 3.6; i++) light = mix(color, '#000000', i * 0.1)
  let dark = color
  for (let i = 1; i < 9 && contrast(dark, '#17181c') < 4.5; i++) dark = mix(color, '#ffffff', i * 0.1)
  return { tile: `color-mix(in srgb, ${color} 18%, transparent)`, light, dark }
}

export const PRESET_COLORS = ['#6d5dfc', '#257de0', '#00b894', '#008a17', '#f2a600', '#f47230', '#ec4647', '#e24d8b', '#111827']
