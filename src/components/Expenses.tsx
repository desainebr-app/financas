import { Pencil, SearchX, Trash2 } from 'lucide-react'
import { CategoryIcon } from './icons'
import { useState, type ReactNode } from 'react'
import { supabase, type Expense } from '../lib/supabase'
import { usePeriodExpenses, type MonthData } from '../lib/data'
import { PAYMENT_LABEL, addMonths, currentMonth, dateLabel, getStartDay, money, monthOf, monthRange, monthShort, periodOf, round2, today, type Period } from '../lib/format'
import { ExpenseForm } from './ExpenseForm'
import { Empty } from './ui'

const SHOWN = 100

type Props = {
  ym: string
  data: MonthData
  reload: () => void
  filter: string
  setFilter: (id: string) => void
  period: Period | null
  setPeriod: (p: Period | null) => void
  onOpenMonth: (ym: string) => void
}

export function Expenses({ ym, data, reload, filter, setFilter, period, setPeriod, onOpenMonth }: Props) {
  const { rows, failed } = usePeriodExpenses(period, data)
  const [all, setAll] = useState(false)
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<Expense | null>(null)
  const cat = new Map(data.categories.map((c) => [c.id, c]))

  const source = period ? rows ?? [] : data.expenses
  const list = source.filter(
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
      <PeriodPicker ym={ym} period={period} onChange={(p) => { setPeriod(p); setAll(false) }} />
      <div className="toolbar">
        <input className="search" placeholder="Buscar gasto…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">Todas as categorias</option>
          {data.categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>
      {period && failed && <div className="notice err">Não consegui carregar esse período. Tente de novo.</div>}
      {period && !rows && !failed && <div className="loading">Carregando…</div>}
      {period && rows && list.length > 0 && (
        <PeriodSummary period={period} rows={rows} list={list} total={total} data={data} byCategory={!filter} onCategory={setFilter} onOpenMonth={onOpenMonth} />
      )}
      {(!period || rows) && <div className="card">
        {list.length === 0 ? (
          <Empty icon={SearchX} title="Nenhum gasto encontrado" />
        ) : (
          <>
            <ul className="expense-list">
              {(all || !period ? list : list.slice(0, SHOWN)).map((e) => {
                const c = cat.get(e.category_id)
                return (
                  <li key={e.id}>
                    <CategoryIcon icon={c?.icon} color={c?.color} />
                    <div className="exp-main">
                      <strong>{e.description || c?.name}</strong>
                      <span className="small muted">
                        {dateLabel(e.spent_on)}{period && '/' + e.spent_on.slice(2, 4)} · {c?.name} · {PAYMENT_LABEL[e.payment_method]}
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
            {period && !all && list.length > SHOWN && <button className="btn ghost show-all" onClick={() => setAll(true)}>Mostrar todos os {list.length}</button>}
            <div className="list-total">
              <span className="muted">{list.length} gasto{list.length === 1 ? '' : 's'}</span>
              <strong>{money(total)}</strong>
            </div>
          </>
        )}
      </div>}
      {editing && <ExpenseForm categories={data.categories} expense={editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </div>
  )
}

const KINDS: { id: Period['kind'] | 'mes'; label: string }[] = [
  { id: 'mes', label: 'Mês' },
  { id: 'semestre', label: 'Semestre' },
  { id: 'ano', label: 'Ano' },
  { id: 'livre', label: 'Escolher' },
]

function PeriodPicker({ ym, period, onChange }: { ym: string; period: Period | null; onChange: (p: Period | null) => void }) {
  const kind = period?.kind ?? 'mes'
  // three years back, and one ahead for instalments still to come
  const months = monthRange(addMonths(currentMonth(), -36), addMonths(currentMonth(), 12)).reverse()
  const pick = (from: string, to: string) => onChange({ kind: 'livre', from: from < to ? from : to, to: from < to ? to : from })
  const Select = ({ label, value, set }: { label: string; value: string; set: (v: string) => void }) => (
    <label>{label}
      <select value={value} onChange={(e) => set(e.target.value)}>
        {(months.includes(value) ? months : [value, ...months]).map((m) => <option key={m} value={m}>{monthShort(m)}</option>)}
      </select>
    </label>
  )
  return (
    <div className="card period">
      <div className="seg" role="group" aria-label="Período">
        {KINDS.map((k) => (
          <button key={k.id} type="button" className={kind === k.id ? 'on' : ''} aria-pressed={kind === k.id} onClick={() => onChange(k.id === 'mes' ? null : periodOf(k.id, ym))}>{k.label}</button>
        ))}
      </div>
      {period && getStartDay() > 1 && <span className="hint">Cada mês começa no dia {getStartDay()}, quando você recebe.</span>}
      {period?.kind === 'livre' && (
        <div className="period-range">
          {Select({ label: 'De', value: period.from, set: (v) => pick(v, period.to) })}
          {Select({ label: 'Até', value: period.to, set: (v) => pick(period.from, v) })}
        </div>
      )}
    </div>
  )
}

function Bar({ label, value, max, color, onClick }: { label: string; value: number; max: number; color?: string; onClick: () => void }): ReactNode {
  return (
    <li>
      <button className="link" onClick={onClick}>{label}</button>
      <div className="meter"><div style={{ width: `${max ? (value / max) * 100 : 0}%`, background: color }} /></div>
      <strong>{money(value)}</strong>
    </li>
  )
}

function PeriodSummary({ period, rows, list, total, data, byCategory, onCategory, onOpenMonth }: { period: Period; rows: Expense[]; list: Expense[]; total: number; data: MonthData; byCategory: boolean; onCategory: (id: string) => void; onOpenMonth: (ym: string) => void }) {
  const add = (xs: Expense[]) => round2(xs.reduce((s, e) => s + e.amount, 0))
  const now = currentMonth()
  const later = add(list.filter((e) => e.spent_on > today()))
  // the average starts at the first month with any record and leaves out months still to come
  const first = rows.reduce((m, e) => (monthOf(e.spent_on) < m ? monthOf(e.spent_on) : m), period.to)
  const lived = monthRange(first, period.to < now ? period.to : now)
  const months = monthRange(first, period.to).map((m) => ({ m, value: add(list.filter((e) => monthOf(e.spent_on) === m)) })).filter((x) => x.m <= now || x.value > 0)
  const top = months.reduce((a, b) => (b.value > a.value ? b : a))
  const average = lived.length ? add(list.filter((e) => monthOf(e.spent_on) <= now)) / lived.length : null
  const cats = data.categories.map((c) => ({ c, value: add(list.filter((e) => e.category_id === c.id)) })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value)
  return (
    <>
      <section className="kpis period-kpis">
        <div className="card kpi"><span className="muted">Total no período</span><strong>{money(total)}</strong>
          {later > 0 && <span className="small muted">{money(later)} ainda vão vencer</span>}
        </div>
        <div className="card kpi"><span className="muted">Média por mês</span><strong>{average == null ? '—' : money(average)}</strong></div>
        <div className="card kpi"><span className="muted">Mês com mais gasto</span><strong>{monthShort(top.m)}</strong><span className="small muted">{money(top.value)}</span></div>
      </section>
      <section className={byCategory ? 'grid-2' : ''}>
        <div className="card">
          <h2 className="section-title">Mês a mês</h2>
          <ol className="ranking by-month">{months.map((x) => <Bar key={x.m} label={monthShort(x.m)} value={x.value} max={top.value} onClick={() => onOpenMonth(x.m)} />)}</ol>
        </div>
        {byCategory && (
          <div className="card">
            <h2 className="section-title">Por categoria</h2>
            <ol className="ranking">{cats.map((x) => <Bar key={x.c.id} label={x.c.name} value={x.value} max={cats[0].value} color={x.c.color} onClick={() => onCategory(x.c.id)} />)}</ol>
          </div>
        )}
      </section>
    </>
  )
}
