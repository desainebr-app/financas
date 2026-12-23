import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { isChristmas, isNewYear } from './src/lib/season'

/** The date in Brazil, wherever the site is built. */
const brazil = () => new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }))

/**
 * The installed icon comes from the manifest, which the phone reads by itself: scripts on the page cannot dress it.
 * So the seasonal icon is chosen when the site is built, and deploy.yml builds it again on the days it changes.
 */
export function seasonIcon(day = brazil()): string | null {
  if (isChristmas(day)) return 'icone-natal'
  // drawn in advance up to 2030
  if (isNewYear(day) && day.getFullYear() <= 2030) return `icone-ano-novo-${day.getFullYear()}`
  return null
}

function seasonManifest(): Plugin {
  let out = 'dist'
  return {
    name: 'season-manifest',
    apply: 'build',
    configResolved(c) { out = c.build.outDir },
    async closeBundle() {
      const icon = seasonIcon()
      if (!icon) return
      const { readFile, writeFile } = await import('node:fs/promises')
      const file = `${out}/manifest.webmanifest`
      const manifest = JSON.parse(await readFile(file, 'utf8'))
      manifest.icons = [
        { src: `./${icon}.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: `./${icon}-mask.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ]
      await writeFile(file, JSON.stringify(manifest, null, 2))
    },
  }
}

export default defineConfig({ base: './', plugins: [react(), seasonManifest()] })
