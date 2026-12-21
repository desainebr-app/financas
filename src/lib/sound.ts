/**
 * A soft two-note chime made on the spot (no audio file). Browsers only allow sound after the person has touched
 * the page, so the first tap anywhere unlocks it; before that the warning simply appears in silence.
 */
let ctx: AudioContext | null = null

function context() {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  ctx ??= new AC()
  return ctx
}

if (typeof window !== 'undefined') {
  const unlock = () => {
    const c = context()
    if (c?.state === 'suspended') c.resume().catch(() => {})
  }
  window.addEventListener('pointerdown', unlock, { once: true, capture: true })
  window.addEventListener('keydown', unlock, { once: true, capture: true })
}

export function chime(urgent = false) {
  const c = context()
  if (!c) return
  if (c.state === 'suspended') c.resume().catch(() => {})
  const t0 = c.currentTime + 0.02
  const notes = urgent ? [659.25, 523.25] : [783.99, 1046.5] // E5→C5 when over the limit, G5→C6 when close
  notes.forEach((f, i) => {
    const start = t0 + i * 0.13
    for (const [mult, level] of [[1, 0.05], [2, 0.012]] as const) {
      const osc = c.createOscillator()
      const gain = c.createGain()
      osc.type = 'sine'
      osc.frequency.value = f * mult
      gain.gain.setValueAtTime(0, start)
      gain.gain.linearRampToValueAtTime(level, start + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.9)
      osc.connect(gain).connect(c.destination)
      osc.start(start)
      osc.stop(start + 0.95)
    }
  })
  // a short buzz on phones that allow it, for someone not looking at the screen
  navigator.vibrate?.(urgent ? [40, 60, 40] : 35)
}
