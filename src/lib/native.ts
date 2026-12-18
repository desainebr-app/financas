import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { App } from '@capacitor/app'

/** True inside the Android app, false on the website. */
export const isNative = Capacitor.isNativePlatform()

const PUBLIC_URL = 'https://desainebr-app.github.io/financas/'
/** Address used in emails: inside the app the current address only exists on the phone. */
export const siteUrl = () => (isNative ? PUBLIC_URL : window.location.origin + window.location.pathname)
export const APK_URL = PUBLIC_URL + 'tino.apk'

export function setBars(dark: boolean) {
  if (isNative) SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {})
}

/** Back button: closes what is open, then returns to the first tab, then leaves the app. */
export function onBack(goBack: () => boolean) {
  if (!isNative) return () => {}
  const handle = App.addListener('backButton', () => {
    if (document.querySelector('dialog[open]')) return // warnings need to be confirmed
    const close = document.querySelector<HTMLButtonElement>('.modal .icon-btn')
    if (close) close.click()
    else if (!goBack()) App.minimizeApp()
  })
  return () => void handle.then((h) => h.remove())
}

type Version = { version: string; code: number }
/** The published Android version, or null when there is none (or no connection). */
export async function publishedVersion(): Promise<Version | null> {
  try {
    const r = await fetch((isNative ? PUBLIC_URL : './') + 'versao.json', { cache: 'no-store' })
    const v = r.ok ? await r.json() : null
    return typeof v?.code === 'number' ? v : null
  } catch {
    return null
  }
}
export async function newerVersion(): Promise<Version | null> {
  if (!isNative) return null
  const [mine, latest] = await Promise.all([App.getInfo(), publishedVersion()])
  return latest && latest.code > Number(mine.build) ? latest : null
}

/** Saves a text file: download in the browser, share sheet in the app. */
export async function saveText(name: string, text: string, type: string) {
  if (!isNative) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([text], { type }))
    a.download = name
    a.click()
    return
  }
  const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
  const { Share } = await import('@capacitor/share')
  const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 })
  await Share.share({ title: name, files: [uri] }).catch(() => {}) // closing the share sheet rejects
}

/** Listens once with the phone's own speech recognition. */
export async function listenNative(): Promise<string> {
  const { SpeechRecognition } = await import('@capacitor-community/speech-recognition')
  if (!(await SpeechRecognition.available()).available) throw new Error('service-not-allowed')
  if ((await SpeechRecognition.requestPermissions()).speechRecognition !== 'granted') throw new Error('not-allowed')
  try {
    return (await SpeechRecognition.start({ language: 'pt-BR', maxResults: 1, partialResults: false, popup: false })).matches?.[0] ?? ''
  } catch (e) {
    const m = e instanceof Error ? e.message : ''
    throw new Error(/no match|no speech|understand/i.test(m) ? 'no-speech' : 'unavailable')
  }
}
export async function stopNative() {
  const { SpeechRecognition } = await import('@capacitor-community/speech-recognition')
  await SpeechRecognition.stop()
}
