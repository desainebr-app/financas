import { useState, type ReactNode } from 'react'
import { money, pct } from '../lib/format'

/** Single progress ring (one category). */
export function Ring({ value, color, size = 108, stroke = 10, children }: { value: number; color: string; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const shown = Math.max(0, Math.min(1, value))
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={stroke} />
        {shown > 0 && <circle
          className="ring-arc"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * shown} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />}
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  )
}

type Slice = { id: string; label: string; value: number; color: string }

/** Donut of the month's spending split; segments separated by a 2px surface gap. */
export function Donut({ slices, total, size = 190 }: { slices: Slice[]; total: number; size?: number }) {
  const [hover, setHover] = useState<string | null>(null)
  const stroke = 30
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const gap = slices.length > 1 ? 2 : 0
  let acc = 0
  const active = slices.find((s) => s.id === hover)
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Divisão dos gastos por categoria">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={stroke} />
        {slices.map((s) => {
          const len = total ? (s.value / total) * c : 0
          const dash = Math.max(0, len - gap)
          const el = (
            <circle
              key={s.id}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={hover === s.id ? stroke + 6 : stroke}
              strokeDasharray={`${dash} ${c - dash}`}
              strokeDashoffset={-acc}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              opacity={hover && hover !== s.id ? 0.35 : 1}
              onMouseEnter={() => setHover(s.id)}
              onMouseLeave={() => setHover(null)}
              style={{ transition: 'opacity .15s, stroke-width .15s', cursor: 'pointer' }}
            >
              <title>{`${s.label}: ${money(s.value)} (${pct(s.value / total)})`}</title>
            </circle>
          )
          acc += len
          return el
        })}
      </svg>
      <div className="ring-center">
        {active ? (
          <>
            <span className="muted small">{active.label}</span>
            <strong>{money(active.value)}</strong>
            <span className="muted small">{pct(active.value / total)} do total</span>
          </>
        ) : (
          <>
            <span className="muted small">Total gasto</span>
            <strong>{money(total)}</strong>
          </>
        )}
      </div>
    </div>
  )
}

/** Monthly totals as columns, with the income as a reference line. */
export function MonthBars({ months }: { months: { label: string; total: number; income: number; current: boolean }[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 560
  const H = 200
  const pad = { l: 8, r: 8, t: 16, b: 26 }
  const max = Math.max(1, ...months.map((m) => Math.max(m.total, m.income)))
  const slot = (W - pad.l - pad.r) / months.length
  const bw = Math.min(40, slot * 0.5)
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max)
  const h = hover != null ? months[hover] : null
  return (
    <div className="bars">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Gastos dos últimos 6 meses">
        <line x1={pad.l} x2={W - pad.r} y1={y(0)} y2={y(0)} stroke="var(--border)" />
        {months.map((m, i) => {
          const x = pad.l + slot * i + slot / 2
          const top = y(m.total)
          const height = y(0) - top
          return (
            <g key={m.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={x - slot / 2} y={pad.t} width={slot} height={H - pad.t - pad.b} fill="transparent" />
              {m.income > 0 && <line x1={x - bw / 2 - 6} x2={x + bw / 2 + 6} y1={y(m.income)} y2={y(m.income)} stroke="var(--text-2)" strokeWidth={2} strokeDasharray="4 3" />}
              {height > 0 && (
                <path
                  d={`M${x - bw / 2},${y(0)} V${top + Math.min(4, height)} Q${x - bw / 2},${top} ${x - bw / 2 + Math.min(4, height)},${top} H${x + bw / 2 - Math.min(4, height)} Q${x + bw / 2},${top} ${x + bw / 2},${top + Math.min(4, height)} V${y(0)} Z`}
                  fill="var(--accent)"
                  opacity={m.current || hover === i ? 1 : 0.55}
                />
              )}
              <text x={x} y={H - 8} textAnchor="middle" className="axis">
                {m.label}
              </text>
            </g>
          )
        })}
      </svg>
      {h && (
        <div className="tooltip" style={{ left: `${((hover! + 0.5) / months.length) * 100}%` }}>
          <strong>{h.label}</strong>
          <span>Gasto: {money(h.total)}</span>
          {h.income > 0 && <span>Renda: {money(h.income)}</span>}
        </div>
      )}
      <div className="legend small muted">
        <span><i className="sw" style={{ background: 'var(--accent)' }} /> Total gasto</span>
        <span><i className="sw dash" /> Renda</span>
      </div>
    </div>
  )
}
