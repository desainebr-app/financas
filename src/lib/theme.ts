import { setBars } from './native'
import { logoTexture, themeById } from './patterns'

let activeTheme: string | null = null
let activeTexture = true
/** The illustrated theme in use, or null for a plain colour. */
export const getTheme = () => activeTheme
export const setTheme = (id: string | null) => { activeTheme = themeById(id)?.id ?? null }
/** The Tino texture over a plain colour. Each person turns it on; the login page, which belongs to nobody, always has it. */
export const getTexture = () => activeTexture
export const setTexture = (on: boolean) => { activeTexture = on }
/** Loads the person's theme: their account remembers it, this device too. */
export function loadTheme(uid: string, fromAccount: unknown, texture?: unknown) {
  setTexture(typeof texture === 'boolean' ? texture : localStorage.getItem('tino-texture-' + uid) === '1')
  const local = localStorage.getItem('tino-theme-' + uid)
  setTheme(typeof fromAccount === 'string' ? fromAccount : fromAccount === null ? null : local)
}
export function saveTheme(uid: string, id: string | null, texture: boolean) {
  setTheme(id)
  setTexture(texture)
  localStorage.setItem('tino-texture-' + uid, texture ? '1' : '0')
  localStorage.setItem('tino-theme-' + uid, id ?? '')
  import('./supabase').then(({ supabase }) => supabase.auth.updateUser({ data: { theme: id, texture } })).catch(() => {})
}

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
export function themeVars(color: string, dark: boolean, themeId: string | null = activeTheme, texture = activeTexture): Record<string, string> {
  const t = themeById(themeId)
  if (t) color = t.accent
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
  const on = (c: string) => (contrast(c, '#ffffff') >= contrast(c, '#111111') ? '#ffffff' : '#111111')
  let page: string, onPage: string, pattern: string
  if (t) {
    // illustrated theme: in dark mode the drawing sinks into a deep version of its own colour
    page = dark ? (t.on === '#ffffff' ? mix(t.bg, '#0f1013', 0.72) : mix(t.accent, '#0f1013', 0.8)) : t.bg
    onPage = dark ? '#ffffff' : t.on
    const colors = dark ? Object.fromEntries(Object.entries(t.colors).map(([k, v]) => [k, mix(v, page, 0.6)])) : t.colors
    pattern = t.tile(colors)
  } else {
    page = dark ? mix(color, '#0f1013', 0.65) : color
    onPage = on(page)
    pattern = texture ? logoTexture(oneToneUp(page)) : 'none'
  }
  return { '--accent': color, '--on-accent': on(color), '--accent-text': textAccent, '--logo-check': check, '--page': page, '--on-page': onPage, '--page-pattern': pattern, '--page-halo': t ? `0 0 3px ${page}, 0 0 8px ${page}, 0 0 16px ${page}` : 'none' }
}

/** Applies the user's chosen colour to the whole app. */
export function applyTheme(color: string, dark: boolean, themeId: string | null = activeTheme) {
  const root = document.documentElement
  setBars(dark)
  root.dataset.theme = dark ? 'dark' : 'light'
  const vars = themeVars(color, dark, themeId)
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', vars['--page'])
}

function mix(a: string, b: string, t: number) {
  const ra = hexToRgb(a)
  const rb = hexToRgb(b)
  return '#' + ra.map((v, i) => Math.round(v + (rb[i] - v) * t).toString(16).padStart(2, '0')).join('')
}

/** The same hue one step stronger: a little deeper, or a little lighter when the colour is already very dark. */
function oneToneUp(hex: string) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255)
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
  const l = (max + min) / 2
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  const h = d === 0 ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  const l2 = l < 0.3 ? l + 0.09 : l - 0.08
  const a = s * Math.min(l2, 1 - l2)
  const ch = (n: number) => { const k = (n + h * 2) % 12; return Math.round((l2 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0') }
  return '#' + ch(0) + ch(8) + ch(4)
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

export const PRESET_COLORS = ['#257de0', '#00b894', '#f2a600', '#f47230', '#e24d8b', '#111827']
