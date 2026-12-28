import { Pencil, Target } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { supabase, num, type Goal } from '../lib/supabase'
import { money, pct, round2, today } from '../lib/format'
import { loadGoalAlerts, setGoalAlert, type GoalAlerts } from '../lib/goalAlerts'
import { GoalDialog } from './Alerts'
import { Empty, Modal, MoneyInput, moneyStr, parseMoney } from './ui'

export function Goals() {
  const [goals, setGoals] = useState<Goal[] | null>(null)
  const [editing, setEditing] = useState<Goal | 'new' | null>(null)
  const [deposit, setDeposit] = useState<Goal | null>(null)
  const [alerts, setAlerts] = useState<GoalAlerts | null>(null)
  const [reached, setReached] = useState<Goal | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const load = async () => {
    const { data } = await supabase.from('goals').select('*').order('created_at')
    setGoals(num(data as Goal[], ['target', 'saved']))
  }
  useEffect(() => {
    load()
    loadGoalAlerts().then(setAlerts).catch(() => {})
  }, [])

  async function toggle(g: Goal, on: boolean) {
    const before = alerts
    setErr(null)
    setAlerts((a) => { const n = { ...a }; if (on) n[g.id] = today(); else delete n[g.id]; return n })
    try {
      setAlerts(await setGoalAlert(g.id, on ? today() : null))
    } catch {
      setAlerts(before)
      setErr('Não consegui salvar o aviso. Tente de novo.')
    }
  }
  async function deposited(g: Goal) {
    await load()
    if (alerts?.[g.id]) setReached(g)
  }

  if (!goals) return <div className="loading">Carregando…</div>

  return (
    <div className="stack">
      <div className="card-head">
        <h2 className="section-title">Metas de economia</h2>
        <button className="btn primary" onClick={() => setEditing('new')}>+ Nova meta</button>
      </div>
      {err && <div className="notice err" role="alert">{err}</div>}
      {goals.length === 0 ? (
        <div className="card">
          <Empty icon={Target} title="Nenhuma meta ainda">Crie uma meta (viagem, reserva de emergência, notebook novo) e acompanhe quanto já guardou.</Empty>
        </div>
      ) : (
        <div className="goals">
          {goals.map((g) => {
            const p = g.saved / g.target
            const monthsLeft = g.deadline ? Math.max(1, Math.ceil((new Date(g.deadline).getTime() - Date.now()) / (30.44 * 864e5))) : null
            const perMonth = monthsLeft ? round2(Math.max(0, g.target - g.saved) / monthsLeft) : null
            return (
              <div key={g.id} className="card goal">
                <div className="row-between">
                  <strong>{g.name}</strong>
                  <button className="icon-btn" aria-label="Editar" onClick={() => setEditing(g)}><Pencil size={18} strokeWidth={1.5} /></button>
                </div>
                <div className="goal-values">
                  <span className="big">{money(g.saved)}</span>
                  <span className="muted">de {money(g.target)}</span>
                </div>
                <div className="meter lg"><div style={{ width: `${Math.min(100, p * 100)}%` }} /></div>
                <div className="row-between small">
                  <span>{p >= 1 ? 'Meta atingida!' : `${pct(p)} concluído`}</span>
                  {perMonth != null && p < 1 && <span className="muted">guarde {money(perMonth)}/mês</span>}
                </div>
                <button className="btn ghost" onClick={() => setDeposit(g)}>+ Guardar dinheiro</button>
                {p < 1 && (
                  <label className="check small">
                    <input type="checkbox" checked={!!alerts?.[g.id]} disabled={!alerts} onChange={(e) => toggle(g, e.target.checked)} />
                    Me avisar quanto falta
                  </label>
                )}
              </div>
            )
          })}
        </div>
      )}
      {editing && <GoalForm goal={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={load} />}
      {deposit && <DepositForm goal={deposit} onClose={() => setDeposit(null)} onSaved={deposited} />}
      {reached && <GoalDialog key={reached.id} goal={reached} onOk={() => setReached(null)} />}
    </div>
  )
}

function GoalForm({ goal, onClose, onSaved }: { goal: Goal | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(goal?.name ?? '')
  const [target, setTarget] = useState(moneyStr(goal?.target))
  const [saved, setSaved] = useState(moneyStr(goal?.saved ?? 0))
  const [deadline, setDeadline] = useState(goal?.deadline ?? '')
  const [err, setErr] = useState<string | null>(null)

  async function save(e: FormEvent) {
    e.preventDefault()
    const row = { name, target: parseMoney(target), saved: parseMoney(saved || '0'), deadline: deadline || null }
    if (!(row.target > 0) || !(row.saved >= 0)) return setErr('Confira os valores.')
    const { error } = goal ? await supabase.from('goals').update(row).eq('id', goal.id) : await supabase.from('goals').insert(row)
    if (error) return setErr(error.message)
    onSaved()
    onClose()
  }
  async function remove() {
    if (!goal || !confirm(`Apagar a meta "${goal.name}"?`)) return
    await supabase.from('goals').delete().eq('id', goal.id)
    setGoalAlert(goal.id, null).catch(() => {})
    onSaved()
    onClose()
  }

  return (
    <Modal title={goal ? 'Editar meta' : 'Nova meta'} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <label>Nome da meta<input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Ex.: Viagem de férias" autoFocus /></label>
        <label>Quanto quer juntar<MoneyInput value={target} onChange={setTarget} /></label>
        <label>Já guardado<MoneyInput value={saved} onChange={setSaved} /></label>
        <label>Prazo (opcional)<input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></label>
        {err && <div className="notice err">{err}</div>}
        <div className="row-between">
          {goal ? <button type="button" className="btn danger-ghost" onClick={remove}>Apagar</button> : <span />}
          <button className="btn primary">Salvar</button>
        </div>
      </form>
    </Modal>
  )
}

function DepositForm({ goal, onClose, onSaved }: { goal: Goal; onClose: () => void; onSaved: (g: Goal) => void }) {
  const [err, setErr] = useState(false)
  const [value, setValue] = useState('')
  async function save(e: FormEvent) {
    e.preventDefault()
    const v = parseMoney(value)
    if (!(v > 0)) return
    const saved = round2(goal.saved + v)
    const { error } = await supabase.from('goals').update({ saved }).eq('id', goal.id)
    if (error) return setErr(true)
    onSaved({ ...goal, saved })
    onClose()
  }
  return (
    <Modal title={`Guardar em "${goal.name}"`} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <label>Valor<MoneyInput value={value} onChange={setValue} autoFocus /></label>
        {err && <div className="notice err">Não consegui salvar. Tente de novo.</div>}
        <button className="btn primary">Guardar</button>
      </form>
    </Modal>
  )
}
