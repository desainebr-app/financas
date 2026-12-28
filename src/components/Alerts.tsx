import { OctagonAlert, PartyPopper, Target, TriangleAlert, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { chime } from '../lib/sound'
import { supabase, type Goal } from '../lib/supabase'
import { goalMessage } from '../lib/goalAlerts'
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
function Popup({ tone, icon: Icon, name, title, children, onOk }: { tone: 'perto' | 'passou' | 'meta'; icon: LucideIcon; name: string; title: string; children: ReactNode; onOk: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) {
      d.showModal()
      chime(tone === 'passou')
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={'alert-dialog no-print ' + tone}
      aria-labelledby="alert-title"
      onKeyDown={(e) => e.key === 'Escape' && e.preventDefault()}
      onCancel={(e) => e.preventDefault()}
      onClose={() => ref.current?.showModal()}
    >
      <span className="alert-icon" aria-hidden><Icon size={26} strokeWidth={1.75} /></span>
      <h2 id="alert-title" tabIndex={-1} autoFocus style={{ outline: "none" }}>{name}</h2>
      <strong>{title}</strong>
      <p>{children}</p>
      <button className="btn alert-ok" onClick={onOk}>OK, entendi</button>
    </dialog>
  )
}

export function AlertDialog({ alert: a, onAck }: { alert: Alert; onAck: (a: Alert) => void }) {
  const over = a.level === 'passou'
  const of = a.source === 'limite' ? 'do limite' : 'do sugerido'
  return (
    <Popup tone={a.level} icon={over ? OctagonAlert : TriangleAlert} name={a.name} title={over ? `Passou ${money(a.spent - a.cap)} ${of}` : `Já usou ${pct(a.spent / a.cap)} ${of}`} onOk={() => onAck(a)}>
      {money(a.spent)} de {money(a.cap)}. {over ? 'Segure os gastos aqui até o fim do mês.' : 'Vá com calma até o fim do mês.'}
    </Popup>
  )
}

export function GoalDialog({ goal, onOk }: { goal: Goal; onOk: () => void }) {
  const m = goalMessage(goal)
  return <Popup tone="meta" icon={m.done ? PartyPopper : Target} name={goal.name} title={m.title} onOk={onOk}>{m.text}</Popup>
}
