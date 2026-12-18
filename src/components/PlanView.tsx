import { Banknote, Lightbulb } from 'lucide-react'
import { CategoryIcon } from './icons'
import { useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Plan } from '../lib/plan'
import { money, monthLabel, pct } from '../lib/format'
import { Empty } from './ui'

export function PlanView({ ym, plan, reload }: { ym: string; plan: Plan; reload: () => void }) {
  const [busy, setBusy] = useState(false)
  const withSuggestion = plan.items.filter((i) => i.suggested > 0)

  async function useAsLimit(ids: string[]) {
    setBusy(true)
    await Promise.all(
      plan.items.filter((i) => ids.includes(i.id) && i.suggested > 0).map((i) => supabase.from('categories').update({ monthly_limit: i.suggested }).eq('id', i.id)),
    )
    setBusy(false)
    reload()
  }

  if (!plan.income) {
    return (
      <div className="card">
        <Empty icon={Banknote} title="Cadastre sua renda primeiro">No Painel, toque em "Adicionar renda". O plano usa a renda para calcular quanto dá para gastar em cada categoria.</Empty>
      </div>
    )
  }

  return (
    <div className="stack-lg">
      <section className="card plan-head">
        <div>
          <h2 className="section-title">Plano de gastos para {monthLabel(ym)}</h2>
          <p className="muted small">Calculado a partir da sua média dos últimos 3 meses e da regra 50/30/20.</p>
        </div>
        <div className="plan-sums">
          <div><span className="muted small">Renda</span><strong>{money(plan.income)}</strong></div>
          <div><span className="muted small">Gastos sugeridos</span><strong>{money(plan.totalSuggested)}</strong></div>
          <div><span className="muted small">Dá para guardar</span><strong className="good">{money(plan.saving)} <span className="small">({pct(plan.savingRate)})</span></strong></div>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h2 className="section-title">Quanto gastar em cada categoria</h2>
          {withSuggestion.length > 0 && (
            <button className="btn ghost small" disabled={busy} onClick={() => useAsLimit(withSuggestion.map((i) => i.id))}>Usar todas como limite</button>
          )}
        </div>
        <ul className="plan-list">
          {plan.items.map((i) => {
            const same = i.limit != null && Math.abs(i.limit - i.suggested) < 1
            return (
              <li key={i.id}>
                <CategoryIcon icon={i.icon} color={i.color} />
                <div className="exp-main">
                  <strong>{i.name}</strong>
                  <span className="small plan-rhythm">{i.rhythm}</span>
                  <span className="small muted">{i.why}{i.recent > 0 && ` Sua média: ${money(i.recent)}/mês.`}</span>
                </div>
                <div className="plan-value">
                  <strong>{i.suggested ? money(i.suggested) : '—'}</strong>
                  {i.suggested > 0 && (same ? <span className="small muted">é o seu limite</span> : (
                    <button className="link small" disabled={busy} onClick={() => useAsLimit([i.id])}>usar como limite</button>
                  ))}
                </div>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="card">
        <h2 className="section-title">Ideias para guardar dinheiro</h2>
        <ul className="tips">
          {plan.ideas.map((t, k) => (
            <li key={k} className="tip">
              <Lightbulb className="tip-icon" size={20} strokeWidth={1.5} aria-hidden />
              <p style={{ margin: 0, color: 'var(--text)' }}>{t}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
