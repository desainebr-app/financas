import { useRef, useState } from 'react'
import { supabase, type Category, type PaymentMethod } from '../lib/supabase'
import { PAYMENT_LABEL, money, shiftDate } from '../lib/format'
import { norm } from '../lib/voice'
import { parseScan, readFile, type Scan } from '../lib/scan'
import { parseMoney } from './ui'

type Row = { on: boolean; description: string; amount: string; date: string; categoryId: string; installment: { number: number; total: number } | null; duplicate: boolean }
const base = (s: string) => norm(s).replace(/ \(\d+\/\d+\)$/, '').trim()
const key = (date: string, amount: number, description: string) => `${date}|${amount.toFixed(2)}|${base(description)}`

export function FileImport({ categories, onSaved, onClose }: { categories: Category[]; onSaved: () => void; onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [kind, setKind] = useState<Scan['kind'] | null>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [method, setMethod] = useState<PaymentMethod>('credito')
  const [future, setFuture] = useState(true)
  const [saved, setSaved] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const fallback = categories.find((c) => /outr[oa]s/i.test(c.name))?.id ?? categories[0]?.id ?? ''

  async function pick(files: FileList | null) {
    if (!files?.length) return
    setErr(null)
    setRows([])
    setKind(null)
    try {
      const scans: Scan[] = []
      const list = Array.from(files)
      for (const [i, f] of list.entries()) {
        const prefix = list.length > 1 ? `Arquivo ${i + 1} de ${list.length}: ` : ''
        scans.push(parseScan(await readFile(f, (m) => setStatus(prefix + m)), categories))
      }
      const items = scans.flatMap((s) => s.items)
      if (!items.length) return setErr('Não encontrei gastos nesse arquivo. Tente uma imagem mais nítida, sem cortes, ou digite o gasto.')
      const from = items.reduce((a, i) => (i.date < a ? i.date : a), items[0].date)
      const { data, error } = await supabase.from('expenses').select('spent_on, amount, description').gte('spent_on', from)
      if (error) throw error
      const known = new Set((data ?? []).map((e) => key(e.spent_on, Number(e.amount), e.description)))
      setSaved(known)
      setKind(scans.some((s) => s.kind === 'fatura') ? 'fatura' : 'nota')
      setMethod(scans.find((s) => s.method)?.method ?? 'pix')
      setRows(items.map((i) => {
        const duplicate = known.has(key(i.date, i.amount, i.description))
        return { on: !duplicate, duplicate, description: i.description, amount: i.amount.toFixed(2).replace('.', ','), date: i.date, categoryId: i.categoryId ?? fallback, installment: i.installment }
      }))
    } catch (e) {
      setErr(e instanceof Error && e.message ? e.message : 'Não consegui ler esse arquivo.')
    } finally {
      setStatus(null)
      if (input.current) input.current.value = ''
    }
  }

  const patch = (i: number, p: Partial<Row>) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...p } : r)))
  const chosen = rows.filter((r) => r.on)
  const hasFuture = chosen.some((r) => r.installment && r.installment.number < r.installment.total)

  async function save() {
    if (chosen.some((r) => !(parseMoney(r.amount) > 0) || !r.date)) return setErr('Confira os valores e as datas marcados.')
    setBusy(true)
    setErr(null)
    const out = chosen.flatMap((r) => {
      const amount = parseMoney(r.amount)
      const one = { category_id: r.categoryId, amount, payment_method: method }
      if (!r.installment) return [{ ...one, description: r.description, spent_on: r.date, installment_group: null as string | null, installment_number: null as number | null, installment_total: null as number | null }]
      const { number, total } = r.installment
      const group = crypto.randomUUID()
      return Array.from({ length: future ? total - number + 1 : 1 }, (_, k) => ({
        ...one,
        description: `${r.description} (${number + k}/${total})`,
        spent_on: shiftDate(r.date, k),
        installment_group: group as string | null,
        installment_number: (number + k) as number | null,
        installment_total: total as number | null,
      })).filter((x, k) => k === 0 || !saved.has(key(x.spent_on, x.amount, x.description)))
    })
    const { error } = await supabase.from('expenses').insert(out)
    setBusy(false)
    if (error) return setErr(error.message)
    onSaved()
    onClose()
  }

  return (
    <div className="stack">
      <input ref={input} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => pick(e.target.files)} />
      {!rows.length && (
        <button type="button" className="drop" disabled={!!status} onClick={() => input.current?.click()}>
          <strong>{status ?? 'Escolher foto, print ou PDF'}</strong>
          <span className="hint">{status ? 'Na primeira vez pode demorar um pouco mais.' : 'Fatura do cartão ou nota fiscal. A leitura é feita no seu aparelho.'}</span>
        </button>
      )}
      {err && <div className="notice err" role="alert">{err}</div>}
      {rows.length > 0 && (
        <>
          <div className="notice ok">
            {kind === 'fatura' ? `Encontrei ${rows.length} gasto${rows.length > 1 ? 's' : ''}.` : 'Li a sua nota.'} Confira antes de salvar: a leitura pode errar.
          </div>
          <label>
            Pagamento
            <select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {Object.entries(PAYMENT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <ul className="scan-list">
            {rows.map((r, i) => (
              <li key={i} className={r.on ? '' : 'off'}>
                <div className="scan-top">
                  <input type="checkbox" checked={r.on} onChange={(e) => patch(i, { on: e.target.checked })} aria-label={`Incluir ${r.description}`} />
                  <input value={r.description} onChange={(e) => patch(i, { description: e.target.value })} aria-label="Descrição" />
                </div>
                <div className="scan-fields">
                  <input inputMode="decimal" value={r.amount} onChange={(e) => patch(i, { amount: e.target.value.replace(/[^\d,.]/g, '') })} aria-label="Valor" />
                  <input type="date" value={r.date} onChange={(e) => patch(i, { date: e.target.value })} aria-label="Data" />
                  <select value={r.categoryId} onChange={(e) => patch(i, { categoryId: e.target.value })} aria-label="Categoria">
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
                  </select>
                </div>
                {r.installment && <span className="hint">Parcela {r.installment.number} de {r.installment.total}</span>}
                {r.duplicate && <span className="hint">Parece que você já registrou este.</span>}
              </li>
            ))}
          </ul>
          {hasFuture && (
            <label className="check">
              <input type="checkbox" checked={future} onChange={(e) => setFuture(e.target.checked)} />
              Lançar também as próximas parcelas nos meses certos
            </label>
          )}
          <button type="button" className="btn primary" disabled={busy || !chosen.length} onClick={save}>
            {busy ? 'Salvando…' : `Salvar ${chosen.length} gasto${chosen.length === 1 ? '' : 's'} (${money(chosen.reduce((s, r) => s + (parseMoney(r.amount) || 0), 0))})`}
          </button>
          <button type="button" className="btn ghost" onClick={() => setRows([])}>Enviar outro arquivo</button>
        </>
      )}
    </div>
  )
}
