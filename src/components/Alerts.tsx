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

/** One warning at a time, centred over a blurred page; only its button closes it. */
export function AlertDialog({ alert: a, onAck }: { alert: Alert; onAck: (a: Alert) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  const over = a.level === 'passou'
  const of = a.source === 'limite' ? 'do limite' : 'do sugerido'
  return (
    <dialog
      ref={ref}
      className={'alert-dialog blink no-print ' + a.level}
      aria-labelledby="alert-title"
      onKeyDown={(e) => e.key === 'Escape' && e.preventDefault()}
      onCancel={(e) => e.preventDefault()}
      onClose={() => ref.current?.showModal()}
    >
      <h2 id="alert-title">{a.name}</h2>
      <strong>{over ? `Passou ${money(a.spent - a.cap)} ${of}` : `Já usou ${pct(a.spent / a.cap)} ${of}`}</strong>
      <p>{money(a.spent)} de {money(a.cap)}. {over ? 'Segure os gastos aqui até o fim do mês.' : 'Vá com calma até o fim do mês.'}</p>
      <button className="btn alert-ok" onClick={() => onAck(a)}>OK, entendi</button>
    </dialog>
  )
}
