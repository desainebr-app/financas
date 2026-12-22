import { Pause, Play, RotateCcw } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { onBack } from '../lib/native'
import { PAGES } from './tutorialPages'

const W = 340
const H = 430

/** Silent guided tour: one page per subject, each playing by itself. Skippable at any moment. */
export function Tutorial({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0)
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const page = PAGES[i]
  const last = i === PAGES.length - 1
  const ended = step === page.steps.length - 1
  const title = useRef<HTMLHeadingElement>(null)

  const go = (n: number) => { setI(n); setStep(0) }
  useEffect(() => title.current?.focus({ preventScroll: true }), [i])

  // long enough to read the sentence and follow the finger
  useEffect(() => {
    if (!playing || ended) return
    const id = setTimeout(() => setStep(step + 1), Math.max(page.steps[step].tap ? 2700 : 2200, 1300 + page.steps[step].text.length * 45))
    return () => clearTimeout(id)
  }, [playing, ended, i, step])

  useEffect(() => onBack(() => {
    if (i === 0) return false
    go(i - 1)
    return true
  }), [i])

  function control() {
    if (ended) { setStep(0); setPlaying(true) } else setPlaying(!playing)
  }
  const label = ended ? 'Ver de novo' : playing ? 'Pausar' : 'Continuar'
  const ControlIcon = ended ? RotateCcw : playing ? Pause : Play

  return (
    <main className="tour" aria-label="Tutorial do Tino">
      <div className="tour-in">
        <div className="tour-head">
          <span className="small muted">{i + 1} de {PAGES.length}</span>
          <div className="tour-bar" aria-hidden><div style={{ width: `${((i + 1) / PAGES.length) * 100}%` }} /></div>
          <button className="link tour-skip" onClick={onDone}>Pular tutorial</button>
        </div>
        <h1 ref={title} tabIndex={-1}>{page.title}</h1>
        <Stage key={i} tap={page.steps[step].tap} step={step}>{page.view(step)}</Stage>
        <div className="tour-step">
          <p aria-live="polite">{page.steps[step].text}</p>
          <div className="tour-play">
            <button className="icon-btn" onClick={control} aria-label={label} title={label}><ControlIcon size={19} strokeWidth={1.75} /></button>
            {page.steps.map((_, k) => (
              <button key={k} className={'tour-dot' + (k <= step ? ' on' : '')} aria-label={`Passo ${k + 1}`} aria-current={k === step ? 'step' : undefined} onClick={() => { setStep(k); setPlaying(false) }} />
            ))}
          </div>
        </div>
        <p className="tour-why"><strong>Como isso ajuda:</strong> {page.why}</p>
        <div className="tour-nav">
          <button className="btn ghost" disabled={i === 0} onClick={() => go(i - 1)}>Voltar</button>
          <button className="btn primary" onClick={() => (last ? onDone() : go(i + 1))}>{last ? 'Começar a usar' : 'Próximo'}</button>
        </div>
      </div>
    </main>
  )
}

/** Fits the sample screen in the space left and moves the finger to whatever is being tapped. */
function Stage({ tap, step, children }: { tap?: string; step: number; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)
  const [finger, setFinger] = useState<{ x: number; y: number; press: boolean } | null>(null)

  useLayoutEffect(() => {
    const el = box.current!
    const fit = () => setScale(Math.min(el.clientWidth / W, el.clientHeight / H, 1.35))
    fit()
    const o = new ResizeObserver(fit)
    o.observe(el)
    return () => o.disconnect()
  }, [])

  useEffect(() => {
    setFinger((f) => f && { ...f, press: false })
    if (!tap) { setFinger(null); return }
    // wait for the screen to finish scrolling before aiming
    const aim = setTimeout(() => {
      const target = inner.current?.querySelector(`[data-t="${tap}"]`)?.getBoundingClientRect()
      const r = inner.current?.getBoundingClientRect()
      if (!target || !r || !scale) return
      // just below small targets, so their label stays readable
      const y = target.height < 60 * scale ? (target.bottom - r.top) / scale + 5 : (target.top + target.height * 0.62 - r.top) / scale
      setFinger({ x: (target.left + target.width / 2 - r.left) / scale, y: Math.min(y, H - 19), press: false })
    }, 900)
    const press = setTimeout(() => setFinger((f) => f && { ...f, press: true }), 1750)
    return () => { clearTimeout(aim); clearTimeout(press) }
  }, [tap, step, scale])

  return (
    <div className="tour-stage" ref={box}>
      <div style={{ width: W * scale, height: H * scale }}>
        <div className="tour-scale" ref={inner} inert aria-hidden style={{ width: W, height: H, transform: `scale(${scale})` }}>
          {children}
          {finger && <i className={'tu-finger' + (finger.press ? ' press' : '')} style={{ left: finger.x, top: finger.y }} />}
        </div>
      </div>
    </div>
  )
}
