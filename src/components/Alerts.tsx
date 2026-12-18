import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Alert } from '../lib/plan'
import { firstDay, money, pct } from '../lib/format'

/**
 * Blinking overspending warnings. Each one keeps blinking until the user taps
 * "OK, vi"; the acknowledgement is stored per month and level, so it stays
 * quiet on every device until the category reaches the next level.
 */
export function useAcks(ym: string) {
  const [acks, setAcks] = useState<Set<string> | null>(null)
  useEffect(() => {
    setAcks(null)
    supabase
      .from('alert_acks')
      .select('category_id, level')
      .eq('month', firstDay(ym))
      .then(({ data }) => setAcks(new Set((data ?? []).map((a) => `${a.category_id}:${a.level}`))))
  }, [ym])

  const ack = async (a: Alert) => {
    setAcks((s) => new Set([...(s ?? []), `${a.categoryId}:${a.level}`]))
    await supabase.from('alert_acks').upsert({ month: firstDay(ym), category_id: a.categoryId, level: a.level }, { onConflict: 'user_id,month,category_id,level', ignoreDuplicates: true })
  }
  return { acks, ack }
}

export function AlertBanner({ alerts, onAck, onOpen }: { alerts: Alert[]; onAck: (a: Alert) => void; onOpen: (categoryId: string) => void }) {
  const [all, setAll] = useState(false)
  if (!alerts.length) return null
  const shown = all ? alerts : alerts.slice(0, 2)
  return (
    <div className="alerts no-print" role="alert">
      {shown.map((a) => {
        const of = a.source === 'limite' ? 'do limite' : 'do sugerido'
        return (
          <div key={a.categoryId + a.level} className={'alert-item blink ' + a.level}>
            <button className="alert-text" onClick={() => onOpen(a.categoryId)}>
              <strong>
                {a.level === 'passou' ? '⛔' : '⚠️'} {a.name}: {a.level === 'passou' ? `passou ${money(a.spent - a.cap)} ${of}` : `já usou ${pct(a.spent / a.cap)} ${of}`}
              </strong>
              <span className="small">
                {money(a.spent)} de {money(a.cap)}. {a.level === 'passou' ? 'Segure os gastos aqui até o fim do mês.' : 'Vá com calma até o fim do mês.'}
              </span>
            </button>
            <button className="btn small alert-ok" onClick={() => onAck(a)}>OK, vi</button>
          </div>
        )
      })}
      {alerts.length > 2 && (
        <button className="link small" onClick={() => setAll(!all)}>{all ? 'Mostrar menos' : `+ ${alerts.length - 2} aviso${alerts.length - 2 === 1 ? '' : 's'}`}</button>
      )}
    </div>
  )
}
