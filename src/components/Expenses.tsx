import { Pencil, SearchX, Trash2 } from 'lucide-react'
import { CategoryIcon } from './icons'
import { useState } from 'react'
import { supabase, type Expense } from '../lib/supabase'
import type { MonthData } from '../lib/data'
import { PAYMENT_LABEL, dateLabel, money, round2 } from '../lib/format'
import { ExpenseForm } from './ExpenseForm'
import { Empty } from './ui'

export function Expenses({ data, reload, filter, setFilter }: { data: MonthData; reload: () => void; filter: string; setFilter: (id: string) => void }) {
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<Expense | null>(null)
  const cat = new Map(data.categories.map((c) => [c.id, c]))

  const list = data.expenses.filter(
    (e) => (!filter || e.category_id === filter) && (!q || e.description.toLowerCase().includes(q.toLowerCase()) || cat.get(e.category_id)?.name.toLowerCase().includes(q.toLowerCase())),
  )
  const total = round2(list.reduce((s, e) => s + e.amount, 0))

  async function remove(e: Expense) {
    if (e.installment_group) {
      const all = confirm(`"${e.description}" é uma compra parcelada.\n\nOK = apagar TODAS as parcelas\nCancelar = escolher apagar só esta`)
      if (all) await supabase.from('expenses').delete().eq('installment_group', e.installment_group)
      else if (confirm('Apagar só esta parcela?')) await supabase.from('expenses').delete().eq('id', e.id)
      else return
    } else if (e.recurring_id) {
      if (!confirm(`"${e.description || 'Gasto'}" se repete todo mês.\nApagar vai também parar a repetição nos próximos meses. Continuar?`)) return
      await supabase.from('recurring_expenses').update({ active: false }).eq('id', e.recurring_id)
      await supabase.from('expenses').delete().eq('id', e.id)
    } else {
      if (!confirm(`Apagar "${e.description || 'gasto'}" de ${money(e.amount)}?`)) return
      await supabase.from('expenses').delete().eq('id', e.id)
    }
    reload()
  }

  return (
    <div className="stack">
      <div className="toolbar">
        <input className="search" placeholder="Buscar gasto…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">Todas as categorias</option>
          {data.categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>
      <div className="card">
        {list.length === 0 ? (
          <Empty icon={SearchX} title="Nenhum gasto encontrado" />
        ) : (
          <>
            <ul className="expense-list">
              {list.map((e) => {
                const c = cat.get(e.category_id)
                return (
                  <li key={e.id}>
                    <CategoryIcon icon={c?.icon} color={c?.color} />
                    <div className="exp-main">
                      <strong>{e.description || c?.name}</strong>
                      <span className="small muted">
                        {dateLabel(e.spent_on)} · {c?.name} · {PAYMENT_LABEL[e.payment_method]}
                        {e.recurring_id && ' · mensal'}
                        {e.installment_total && ' · parcelado'}
                      </span>
                    </div>
                    <strong className="exp-value">{money(e.amount)}</strong>
                    <div className="exp-actions">
                      <button className="icon-btn" aria-label="Editar" onClick={() => setEditing(e)}><Pencil size={18} strokeWidth={1.5} /></button>
                      <button className="icon-btn" aria-label="Apagar" onClick={() => remove(e)}><Trash2 size={18} strokeWidth={1.5} /></button>
                    </div>
                  </li>
                )
              })}
            </ul>
            <div className="list-total">
              <span className="muted">{list.length} gasto{list.length === 1 ? '' : 's'}</span>
              <strong>{money(total)}</strong>
            </div>
          </>
        )}
      </div>
      {editing && <ExpenseForm categories={data.categories} expense={editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </div>
  )
}
