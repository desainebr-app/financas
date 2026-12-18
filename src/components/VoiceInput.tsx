import { useEffect, useRef, useState } from 'react'

type Recognition = {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}
const w = window as unknown as Record<string, (new () => Recognition) | undefined>
const Recognizer = w.SpeechRecognition ?? w.webkitSpeechRecognition

/** Microphone button; where speech recognition is missing or blocked, a text box takes dictation from the keyboard. */
export function VoiceInput({ onText }: { onText: (text: string) => void }) {
  const [listening, setListening] = useState(false)
  const [heard, setHeard] = useState('')
  const [typing, setTyping] = useState(!Recognizer)
  const [typed, setTyped] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const rec = useRef<Recognition | null>(null)

  useEffect(() => () => {
    if (rec.current) {
      rec.current.onend = null
      rec.current.abort()
    }
  }, [])

  function listen() {
    if (!Recognizer) return
    if (listening) return rec.current?.stop()
    const r = new Recognizer()
    let text = ''
    let failed = false
    r.lang = 'pt-BR'
    r.interimResults = true
    r.continuous = false
    r.onresult = (e) => {
      text = Array.from(e.results, (x) => x[0].transcript).join(' ')
      setHeard(text)
    }
    r.onerror = (e) => {
      failed = true
      if (e.error === 'no-speech') setMsg('Não ouvi nada. Toque e fale de novo.')
      else if (e.error === 'aborted') setMsg(null)
      else {
        setTyping(true)
        setMsg(e.error === 'not-allowed' ? 'O microfone está bloqueado para este app. Libere nos ajustes do navegador ou use o campo abaixo.' : 'A fala não está disponível aqui. Use o campo abaixo.')
      }
    }
    r.onend = () => {
      setListening(false)
      if (text.trim()) onText(text.trim())
      else if (!failed) setMsg('Não ouvi nada. Toque e fale de novo.')
    }
    rec.current = r
    setHeard('')
    setMsg(null)
    try {
      r.start()
      setListening(true)
    } catch {
      setTyping(true)
      setMsg('A fala não está disponível aqui. Use o campo abaixo.')
    }
  }

  const fill = () => typed.trim() && onText(typed.trim())

  return (
    <div className="voice">
      {Recognizer && (
        <button type="button" className={'voice-btn' + (listening ? ' on' : '')} onClick={listen} aria-pressed={listening}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
          </svg>
          {listening ? 'Ouvindo… toque para parar' : 'Falar o gasto'}
        </button>
      )}
      <span className="hint" aria-live="polite">{heard ? `“${heard}”` : 'Ex.: “gastei 45 reais no mercado ontem no pix”'}</span>
      {msg && <span className="hint" role="status">{msg}</span>}
      {typing && (
        <div className="voice-text">
          <input value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); fill() } }} placeholder="Toque aqui e use o microfone do teclado" aria-label="Descreva o gasto" />
          <button type="button" className="btn ghost" onClick={fill}>Preencher</button>
        </div>
      )}
    </div>
  )
}
