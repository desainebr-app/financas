import { ReceiptText, Trash2 } from 'lucide-react'
import { CategoryIcon } from './icons'
import { useMemo, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { EXTRA_INCOME, type MonthData } from '../lib/data'
import { savePayday, type Payday } from '../lib/payday'
import { addMonths, firstDay, money, monthKey, monthOf, monthShort, pct, round2 } from '../lib/format'
import { categoryStats, type CategoryStat } from '../lib/insights'
import { Donut, MonthBars, Ring } from './charts'
import { Empty, Modal, MoneyInput, moneyStr, parseMoney, PaydayField } from './ui'

const WARN = 'var(--warning)'
const CRIT = 'var(--critical)'

type SortKey = 'name' | 'total' | 'limit' | 'share' | 'diff'

export function Dashboard({ ym, data, reload, blinking, onOpenCategory, onAddExpense, payday, onPayday }: { payday: Payday; onPayday: (p: Payday) => void; ym: string; data: MonthData; reload: () => void; blinking: Set<string>; onOpenCategory: (id: string) => void; onAddExpense: () => void }) {
  const [editIncome, setEditIncome] = useState(false)
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: 'total', asc: false })

  const income = round2(data.incomes.reduce((s, i) => s + i.amount, 0))
  const total = round2(data.expenses.reduce((s, e) => s + e.amount, 0))
  const balance = round2(income - total)
  const stats = useMemo(() => categoryStats(ym, data.categories, data.history), [ym, data])
  const used = stats.filter((s) => s.total > 0)

  const months = Array.from({ length: 6 }, (_, i) => addMonths(ym, i - 5)).map((m) => ({
    label: monthShort(m),
    total: round2(data.history.filter((e) => monthOf(e.spent_on) === m).reduce((s, e) => s + e.amount, 0)),
    income: round2(data.incomeHistory.filter((x) => monthKey(x.month) === m).reduce((s, x) => s + x.amount, 0)),
    current: m === ym,
  }))

  const rows = [...stats].sort((a, b) => {
    const v = (s: CategoryStat) =>
      sort.key === 'name' ? s.name : sort.key === 'limit' ? (s.limit ?? -1) : sort.key === 'share' ? s.total : sort.key === 'diff' ? s.total - s.prev : s.total
    const x = v(a)
    const y = v(b)
    const r = typeof x === 'string' ? x.localeCompare(y as string) : (x as number) - (y as number)
    return sort.asc ? r : -r
  })
  const th = (key: SortKey, label: string, cls = '') => (
    <th className={cls}>
      <button className="th-btn" onClick={() => setSort((s) => ({ key, asc: s.key === key ? !s.asc : key === 'name' }))}>
        {label} {sort.key === key ? (sort.asc ? '▲' : '▼') : ''}
      </button>
    </th>
  )

  return (
    <div className="stack-lg">
      <section className="kpis">
        <div className="card kpi">
          <span className="muted">Renda do mês</span>
          <strong>{money(income)}</strong>
          <button className="link small" onClick={() => setEditIncome(true)}>{data.incomes.length ? 'Editar renda' : '+ Adicionar renda'}</button>
        </div>
        <div className="card kpi">
          <span className="muted">Total gasto</span>
          <strong>{money(total)}</strong>
          <span className="small muted">{data.expenses.length} lançamento{data.expenses.length === 1 ? '' : 's'}</span>
        </div>
        <div className="card kpi">
          <span className="muted">Saldo restante</span>
          <strong className={balance < 0 ? 'neg' : ''}>{money(balance)}</strong>
          <span className="small muted">{balance < 0 ? 'gastou mais do que ganhou' : 'disponível'}</span>
          {balance < 0 && !payday.day && data.incomes.length > 0 && <button className="link small" onClick={() => setEditIncome(true)}>Recebe em outro dia do mês?</button>}
        </div>
        <div className="card kpi">
          <span className="muted">Renda já usada</span>
          <div className="kpi-meter">
            <strong>{income ? pct(total / income) : '—'}</strong>
            <div className="meter"><div style={{ width: `${Math.min(100, income ? (total / income) * 100 : 0)}%`, background: total > income ? CRIT : 'var(--accent)' }} /></div>
          </div>
        </div>
      </section>

      {!data.expenses.length && (
        <div className="card">
          <Empty icon={ReceiptText} title="Nenhum gasto neste mês ainda">
            Registre o primeiro gasto e os gráficos aparecem aqui.
          </Empty>
          <div className="center"><button className="btn primary" onClick={onAddExpense}>+ Registrar gasto</button></div>
        </div>
      )}

      <section>
        <h2 className="section-title">Por categoria</h2>
        <div className="rings">
          {stats.map((s) => {
            const ofLimit = s.limit ? s.total / s.limit : null
            const ofIncome = income ? s.total / income : 0
            const status = ofLimit == null ? null : ofLimit > 1 ? 'crit' : ofLimit >= 0.8 ? 'warn' : null
            return (
              <button key={s.id} className={'card ring-card' + (blinking.has(s.id) ? ' blink-card' : '')} onClick={() => onOpenCategory(s.id)} title="Ver gastos desta categoria">
                <Ring value={ofLimit ?? ofIncome} color={status === 'crit' ? CRIT : status === 'warn' ? WARN : s.color}>
                  <CategoryIcon icon={s.icon} color={s.color} size={32} />
                  <strong>{pct(ofLimit ?? ofIncome)}</strong>
                </Ring>
                <div className="ring-name">{s.name}</div>
                <div className="ring-value">{money(s.total)}</div>
                <div className="small muted">
                  {s.limit ? `de ${money(s.limit)} (limite)` : `${pct(ofIncome)} da renda`}
                </div>
                {status && <span className={'badge ' + status}>{status === 'crit' ? 'Passou do limite' : 'Perto do limite'}</span>}
              </button>
            )
          })}
        </div>
      </section>

      {used.length > 0 && (
        <section className="grid-2">
          <div className="card">
            <h2 className="section-title">Para onde foi o dinheiro</h2>
            <div className="donut-wrap">
              <Donut total={total} slices={used.sort((a, b) => b.total - a.total).map((s) => ({ id: s.id, label: s.name, value: s.total, color: s.color }))} />
              <ul className="legend-list">
                {used.map((s) => (
                  <li key={s.id}>
                    <i className="sw" style={{ background: s.color }} />
                    <span>{s.name}</span>
                    <span className="muted">{pct(s.total / total)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="card">
            <h2 className="section-title">Últimos 6 meses</h2>
            <MonthBars months={months} />
          </div>
        </section>
      )}

      <section className="card">
        <h2 className="section-title">Tabela do mês</h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                {th('name', 'Categoria')}
                {th('total', 'Gasto', 'num')}
                {th('limit', 'Limite', 'num')}
                {th('share', '% da renda', 'num')}
                {th('diff', 'vs. mês anterior', 'num')}
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const diff = s.total - s.prev
                return (
                  <tr key={s.id} onClick={() => onOpenCategory(s.id)} className="clickable">
                    <td><i className="sw" style={{ background: s.color }} /> {s.name}</td>
                    <td className="num">{money(s.total)}</td>
                    <td className="num">{s.limit ? money(s.limit) : <span className="muted">—</span>}</td>
                    <td className="num">{income ? pct(s.total / income) : '—'}</td>
                    <td className="num">
                      {s.prev || s.total ? (
                        <span className={diff > 0 ? 'up' : diff < 0 ? 'down' : 'muted'}>
                          {diff > 0 ? '▲ ' : diff < 0 ? '▼ ' : ''}{money(Math.abs(diff))}
                        </span>
                      ) : <span className="muted">—</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <td>Total</td>
                <td className="num">{money(total)}</td>
                <td />
                <td className="num">{income ? pct(total / income) : '—'}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {editIncome && <IncomeEditor ym={ym} data={data} payday={payday} onPayday={onPayday} onClose={() => setEditIncome(false)} onSaved={reload} />}
    </div>
  )
}

function IncomeEditor({ ym, data, payday, onPayday, onClose, onSaved }: { payday: Payday; onPayday: (p: Payday) => void; ym: string; data: MonthData; onClose: () => void; onSaved: () => void }) {
  const [rows, setRows] = useState(
    data.incomes.length ? data.incomes.map((i) => ({ id: i.id as string | undefined, source: i.source, amount: moneyStr(i.amount) })) : [{ id: undefined, source: 'Salário', amount: '' }],
  )
  const [extra, setExtra] = useState('')
  const [pay, setPay] = useState(payday)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const base = round2(rows.reduce((s, r) => s + (parseMoney(r.amount) || 0), 0))
  const more = parseMoney(extra) || 0

  async function save(e: FormEvent) {
    e.preventDefault()
    if (extra && !(parseMoney(extra) >= 0)) return setErr('Confira o valor a mais.')
    const clean = rows.filter((r) => r.source.trim() || r.amount)
    if (clean.some((r) => !(parseMoney(r.amount) >= 0))) return setErr('Confira os valores.')
    setBusy(true)
    const keep = new Set(clean.map((r) => r.id).filter(Boolean))
    const removed = data.incomes.filter((i) => !keep.has(i.id)).map((i) => i.id)
    if (removed.length) await supabase.from('incomes').delete().in('id', removed)
    for (const r of clean) {
      const row = { month: firstDay(ym), source: r.source.trim() || 'Renda', amount: parseMoney(r.amount) }
      const { error } = r.id ? await supabase.from('incomes').update(row).eq('id', r.id) : await supabase.from('incomes').insert(row)
      if (error) { setBusy(false); return setErr(error.message) }
    }
    if (more > 0) {
      const { error } = await supabase.from('incomes').insert({ month: firstDay(ym), source: EXTRA_INCOME, amount: round2(more) })
      if (error) { setBusy(false); return setErr(error.message) }
    }
    const moved = pay.day !== payday.day || pay.fromPayday !== payday.fromPayday
    if (moved && !(await savePayday(pay))) { setBusy(false); return setErr('A renda foi salva, mas o dia não. Tente de novo.') }
    onSaved()
    onClose()
    if (moved) onPayday(pay)
  }

  return (
    <Modal title="Renda do mês" onClose={onClose}>
      <form className="stack" onSubmit={save}>
        {data.incomes.length > 0 && (
          <div className="extra-income">
            <label>
              Recebeu um valor a mais?
              <MoneyInput value={extra} onChange={setExtra} required={false} autoFocus />
            </label>
            <span className="hint" role="status">
              {more > 0 ? <>{money(base)} + {money(more)} = <strong>{money(base + more)}</strong></> : 'Escreva só o valor extra. O Tino soma à sua renda deste mês.'}
            </span>
          </div>
        )}
        <p className="muted small" style={{ margin: 0 }}>{data.incomes.length ? 'Sua renda. ' : ''}O próximo mês já começa com estes valores, menos a renda extra.</p>
        {rows.map((r, i) => (
          <div className="income-row" key={i}>
            <input value={r.source} placeholder="Fonte" onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, source: e.target.value } : x)))} />
            <MoneyInput value={r.amount} onChange={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, amount: v } : x)))} />
            <button type="button" className="icon-btn" aria-label="Remover" onClick={() => setRows(rows.filter((_, j) => j !== i))}><Trash2 size={18} strokeWidth={1.5} /></button>
          </div>
        ))}
        <button type="button" className="btn ghost" onClick={() => setRows([...rows, { id: undefined, source: '', amount: '' }])}>+ Outra fonte de renda</button>
        <PaydayField value={pay} onChange={setPay} />
        {err && <div className="notice err">{err}</div>}
        <button className="btn primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button>
      </form>
    </Modal>
  )
}
