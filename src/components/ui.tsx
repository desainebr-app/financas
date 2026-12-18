import { useEffect, type ReactNode } from 'react'
import { PRESET_COLORS } from '../lib/theme'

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

export function Empty({ icon, title, children }: { icon: string; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <strong>{title}</strong>
      {children && <p className="muted">{children}</p>}
    </div>
  )
}
