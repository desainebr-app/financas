import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Alert } from '../lib/plan'
import { firstDay, money, pct } from '../lib/format'

/**
 * Overspending warnings. They stay on screen until the user confirms; the acknowledgement is stored per month and level, so it stays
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

/** Centred over a blurred page; only the confirm button closes it. */
export function AlertDialog({ alerts, onAck }: { alerts: Alert[]; onAck: (a: Alert) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  const over = alerts.some((a) => a.level === 'passou')
  return (
    <dialog
      ref={ref}
      className="alert-dialog card no-print"
      aria-labelledby="alert-title"
      onKeyDown={(e) => e.key === 'Escape' && e.preventDefault()}
      onCancel={(e) => e.preventDefault()}
      onClose={() => ref.current?.showModal()}
    >
      <h2 id="alert-title">{over ? 'Você passou do limite' : 'Você está perto do limite'}</h2>
      <div className="alerts">
        {alerts.map((a) => {
          const of = a.source === 'limite' ? 'do limite' : 'do sugerido'
          return (
            <div key={a.categoryId + a.level} className={'alert-item blink ' + a.level}>
              <div className="alert-text">
                <strong>{a.name}: {a.level === 'passou' ? `passou ${money(a.spent - a.cap)} ${of}` : `já usou ${pct(a.spent / a.cap)} ${of}`}</strong>
                <span className="small">
                  {money(a.spent)} de {money(a.cap)}. {a.level === 'passou' ? 'Segure os gastos aqui até o fim do mês.' : 'Vá com calma até o fim do mês.'}
                </span>
              </div>
            </div>
          )
        })}
      </div>
      <button className="btn primary" onClick={() => alerts.forEach(onAck)}>OK, entendi</button>
    </dialog>
  )
}
