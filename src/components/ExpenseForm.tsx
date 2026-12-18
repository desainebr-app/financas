import { useState, type FormEvent } from 'react'
import { supabase, type Category, type Expense, type PaymentMethod } from '../lib/supabase'
import { PAYMENT_LABEL, monthOf, round2, shiftDate, today, firstDay } from '../lib/format'
import { parseSpoken } from '../lib/voice'
import { FileImport } from './FileImport'
import { VoiceInput } from './VoiceInput'
import { Modal, MoneyInput, moneyStr, parseMoney } from './ui'

type Props = {
  categories: Category[]
  expense?: Expense
  defaultDate?: string
  onClose: () => void
  onSaved: () => void
}

export function ExpenseForm({ categories, expense, defaultDate, onClose, onSaved }: Props) {
  const editing = !!expense
  const [amount, setAmount] = useState(moneyStr(expense?.amount))
  const [categoryId, setCategoryId] = useState(expense?.category_id ?? categories[0]?.id ?? '')
  const [description, setDescription] = useState(expense?.description.replace(/ \(\d+\/\d+\)$/, '') ?? '')
  const [date, setDate] = useState(expense?.spent_on ?? defaultDate ?? today())
  const [method, setMethod] = useState<PaymentMethod>(expense?.payment_method ?? 'pix')
  const [installments, setInstallments] = useState(1)
  const [recurring, setRecurring] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [mode, setMode] = useState<'digitar' | 'falar' | 'arquivo'>('digitar')
  const [spokenMsg, setSpokenMsg] = useState<string | null>(null)

  function fillFromSpeech(text: string) {
    const s = parseSpoken(text, categories)
    const other = categories.find((c) => /outr[oa]s/i.test(c.name))
    const category = s.categoryId ?? other?.id
    // every phrase describes one whole expense, so nothing is left over from the previous one
    setAmount(s.amount ? s.amount.toFixed(2).replace('.', ',') : '')
    if (category) setCategoryId(category)
    setDescription(s.description)
    setDate(s.date ?? defaultDate ?? today())
    setMethod(s.method ?? 'pix')
    setInstallments(s.installments)
    setRecurring(false)
    setErr(null)
    const missing = [!s.amount && 'o valor', !s.categoryId && 'a categoria'].filter(Boolean).join(' e ')
    setSpokenMsg(missing ? `Não entendi ${missing}. Complete abaixo.` : 'Preenchido! Confira e toque em Salvar.')
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const value = parseMoney(amount)
    if (!(value > 0)) return setErr('Informe um valor maior que zero.')
    setBusy(true)
    setErr(null)
    let error
    if (editing) {
      const suffix = expense!.installment_total ? ` (${expense!.installment_number}/${expense!.installment_total})` : ''
      ;({ error } = await supabase
        .from('expenses')
        .update({ amount: value, category_id: categoryId, description: description + suffix, spent_on: date, payment_method: method })
        .eq('id', expense!.id))
    } else if (method === 'credito' && installments > 1) {
      // split into N monthly installments; the last one absorbs rounding cents
      const group = crypto.randomUUID()
      const each = round2(value / installments)
      const rows = Array.from({ length: installments }, (_, i) => ({
        category_id: categoryId,
        amount: i === installments - 1 ? round2(value - each * (installments - 1)) : each,
        description: `${description || 'Compra parcelada'} (${i + 1}/${installments})`,
        spent_on: shiftDate(date, i),
        payment_method: method,
        installment_group: group,
        installment_number: i + 1,
        installment_total: installments,
      }))
      ;({ error } = await supabase.from('expenses').insert(rows))
    } else if (recurring) {
      const { data, error: e1 } = await supabase
        .from('recurring_expenses')
        .insert({ category_id: categoryId, amount: value, description, payment_method: method, day: Math.min(Number(date.slice(8, 10)), 28), start_month: firstDay(monthOf(date)) })
        .select()
        .single()
      error = e1
      if (!e1) {
        const res = await supabase.from('expenses').insert({ category_id: categoryId, amount: value, description, spent_on: date, payment_method: method, recurring_id: data.id })
        error = res.error
      }
    } else {
      ;({ error } = await supabase.from('expenses').insert({ category_id: categoryId, amount: value, description, spent_on: date, payment_method: method }))
    }
    setBusy(false)
    if (error) return setErr(error.message)
    onSaved()
    onClose()
  }

  return (
    <Modal title={editing ? 'Editar gasto' : 'Novo gasto'} onClose={onClose}>
      {!editing && (
        <div className="modes" role="group" aria-label="Como registrar">
          {([['digitar', 'Digitar'], ['falar', 'Falar'], ['arquivo', 'Arquivo']] as const).map(([k, label]) => (
            <button type="button" key={k} className={mode === k ? 'on' : ''} aria-pressed={mode === k} onClick={() => setMode(k)}>{label}</button>
          ))}
        </div>
      )}
      {mode === 'arquivo' && <FileImport categories={categories} onSaved={onSaved} onClose={onClose} />}
      {mode !== 'arquivo' && <form className="stack" onSubmit={submit}>
        {mode === 'falar' && <VoiceInput onText={fillFromSpeech} />}
        {mode === 'falar' && spokenMsg && <div className="notice ok" role="status">{spokenMsg}</div>}
        <label>
          Valor
          <MoneyInput value={amount} onChange={setAmount} autoFocus />
        </label>
        <fieldset>
          <legend>Categoria</legend>
          <div className="chips">
            {categories.map((c) => (
              <button type="button" key={c.id} className={'chip' + (c.id === categoryId ? ' on' : '')} onClick={() => setCategoryId(c.id)}>
                <span className="dot" style={{ background: c.color }} />
                {c.icon} {c.name}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          Descrição
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex.: almoço com a turma" />
        </label>
        <div className="row2">
          <label>
            Data
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
          <label>
            Pagamento
            <select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {Object.entries(PAYMENT_LABEL).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </label>
        </div>
        {!editing && method === 'credito' && (
          <label>
            Parcelas
            <select value={installments} onChange={(e) => setInstallments(Number(e.target.value))}>
              {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? 'À vista' : `${n}x de ${(parseMoney(amount) / n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`}
                </option>
              ))}
            </select>
            {installments > 1 && <span className="hint">Cada parcela aparece no mês em que vai cair.</span>}
          </label>
        )}
        {!editing && !(method === 'credito' && installments > 1) && (
          <label className="check">
            <input type="checkbox" checked={recurring} onChange={(e) => setRecurring(e.target.checked)} />
            Repetir todo mês (ex.: aluguel, mensalidade, assinatura)
          </label>
        )}
        {err && <div className="notice err">{err}</div>}
        <button className="btn primary" disabled={busy || !categoryId}>{busy ? 'Salvando…' : 'Salvar gasto'}</button>
      </form>}
    </Modal>
  )
}
