import { Sparkles, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import type { Profile } from '../lib/supabase'
import type { Payday } from '../lib/payday'
import { currentMonth, rangeLabel } from '../lib/format'
import { PRESET_COLORS, themeVars } from '../lib/theme'
import { THEMES } from '../lib/patterns'
import { HAT, isChristmas, isNewYear, newYearGlasses, SILVER, SILVER_CHECK } from '../lib/season'

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal card" role="dialog" aria-modal aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar">✕</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="color-picker">
      {PRESET_COLORS.map((c) => (
        <button
          type="button"
          key={c}
          className={'swatch' + (c.toLowerCase() === value.toLowerCase() ? ' on' : '')}
          style={{ background: c }}
          onClick={() => onChange(c)}
          aria-label={`Cor ${c}`}
        />
      ))}
      <label className="swatch custom" title="Escolher qualquer cor">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Escolher qualquer cor" />
        <span>+</span>
      </label>
    </div>
  )
}

export function MoneyInput({ value, onChange, autoFocus, required = true }: { value: string; onChange: (v: string) => void; autoFocus?: boolean; required?: boolean }) {
  return (
    <div className="money-input">
      <span>R$</span>
      <input inputMode="decimal" placeholder="0,00" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d,.]/g, ''))} autoFocus={autoFocus} required={required} />
    </div>
  )
}

/** "1.234,56" or "1234.56" -> 1234.56 */
export function parseMoney(v: string) {
  const s = v.trim()
  if (!s) return NaN
  const normalized = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s
  return Number(normalized)
}
export const moneyStr = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','))

/** Which day the salary comes in, and whether the month is counted from it. */
export function PaydayField({ value, onChange }: { value: Payday; onChange: (p: Payday) => void }) {
  const { day, fromPayday } = value
  const before = day === 1 ? 31 : (day ?? 1) - 1
  return (
    <div className="payday">
      <label>Dia em que você recebe
        <select value={day ?? ''} onChange={(e) => { const d = Number(e.target.value) || null; onChange({ day: d, fromPayday: !!d && d > 1 }) }}>
          <option value="">Não informar</option>
          {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>Dia {i + 1}</option>)}
        </select>
      </label>
      {day != null && day > 1 && (
        <fieldset>
          <legend>Contar meus gastos</legend>
          <label className="check"><input type="radio" name="conta" checked={fromPayday} onChange={() => onChange({ day, fromPayday: true })} />Do dia {day} ao dia {before}</label>
          <label className="check"><input type="radio" name="conta" checked={!fromPayday} onChange={() => onChange({ day, fromPayday: false })} />Do dia 1 ao fim do mês</label>
          <span className="hint" role="status">
            {fromPayday ? <>Seu mês agora: <strong>{rangeLabel(currentMonth(day), day)}</strong>. Os gastos de antes ficam no mês anterior.</> : 'O mês segue o calendário, mesmo recebendo no meio dele.'}
          </span>
        </fieldset>
      )}
    </div>
  )
}

export function Empty({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon"><Icon size={36} strokeWidth={1.25} aria-hidden /></div>
      <strong>{title}</strong>
      {children && <p className="muted">{children}</p>}
    </div>
  )
}

export function Logo({ size = 26 }: { size?: number }) {
  const party = isNewYear()
  const extras = party ? newYearGlasses() : isChristmas() ? HAT : ''
  return (
    // an even shadow on all four sides, so the icon never melts into a page of its own colour
    <svg className="logo" width={size} height={size} viewBox="0 0 112 112" aria-hidden style={{ filter: `drop-shadow(0 0 ${size * 0.055}px rgb(0 0 0 / 0.32))` }}>
      {party && <g dangerouslySetInnerHTML={{ __html: SILVER }} />}
      <rect width="112" height="112" rx="26" fill={party ? 'url(#tino-silver)' : 'var(--accent)'} />
      {/* the coin slides down a little to leave room for the glasses */}
      <g transform={party ? 'translate(0 14)' : undefined}>
        <circle cx="56" cy="56" r="34" fill="#fff" />
        <path d={party ? 'M41 64l11 11 20-23' : 'M41 57l11 11 20-23'} fill="none" stroke={party ? SILVER_CHECK : 'var(--logo-check)'} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      {extras && <g className="season" dangerouslySetInnerHTML={{ __html: extras }} />}
    </svg>
  )
}

export function Avatar({ profile, size }: { profile: Pick<Profile, 'name' | 'avatar'>; size: number }) {
  const style = { width: size, height: size, fontSize: size * 0.42 }
  return profile.avatar
    ? <img className="avatar" src={profile.avatar} alt="" style={style} />
    : <span className="avatar" style={style} aria-hidden>{(profile.name || '?').trim()[0]?.toUpperCase()}</span>
}

/** Illustrated themes, each tile showing its own pattern, plus a teaser for themes still to come. */
/** Only for plain colours: an illustrated theme already brings its own drawing. */
export function TextureOption({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="check">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      Colocar textura
    </label>
  )
}

export function ThemePicker({ value, onChange, dark }: { value: string | null; onChange: (id: string) => void; dark: boolean }) {
  const [soon, setSoon] = useState(false)
  return (
    <div className="stack">
      <div className="theme-picker">
        {THEMES.map((t) => {
          const v = themeVars(t.accent, dark, t.id)
          return (
            <button type="button" key={t.id} className={'theme-tile' + (value === t.id ? ' on' : '')} aria-pressed={value === t.id} onClick={() => onChange(t.id)}>
              <span className="theme-art" style={{ background: `${v['--page']} ${v['--page-pattern']}` }} />
              <span className="theme-name">{t.name}</span>
            </button>
          )
        })}
        <button type="button" className="theme-tile more" onClick={() => setSoon(true)}>
          <span className="theme-art"><Sparkles size={22} strokeWidth={1.6} /></span>
          <span className="theme-name">Mais temas</span>
        </button>
      </div>
      {soon && <p className="hint" role="status">Novos temas estão a caminho. Fique de olho por aqui!</p>}
    </div>
  )
}
