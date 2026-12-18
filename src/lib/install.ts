type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let saved: InstallEvent | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  saved = e as InstallEvent
  notify()
})
window.addEventListener('appinstalled', () => {
  saved = null
  notify()
})

export const subscribeInstall = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
export const canInstall = () => !!saved
export async function install() {
  const e = saved
  if (!e) return
  saved = null
  await e.prompt()
  notify()
}
export const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (/mac/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
