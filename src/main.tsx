import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import './lib/install'
import { isNative } from './lib/native'
import { dressTabIcon } from './lib/season'

dressTabIcon()

createRoot(document.getElementById('root')!).render(<App />)

if (import.meta.env.PROD && !isNative && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {})
