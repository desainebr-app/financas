import { useState, type FormEvent } from 'react'
import { supabase, type Profile } from '../lib/supabase'
import { applyTheme } from '../lib/theme'
import { firstDay, currentMonth } from '../lib/format'
import { ColorPicker, MoneyInput, parseMoney } from './ui'

export function Settings({ profile, email, onSaved }: { profile: Profile; email: string; onSaved: (p: Profile) => void }) {
  const [name, setName] = useState(profile.name ?? '')
  const [color, setColor] = useState(profile.theme_color)
  const [dark, setDark] = useState(profile.dark_mode)
  const [msg, setMsg] = useState<string | null>(null)
  const [pw, setPw] = useState('')

  const preview = (c: string, d: boolean) => applyTheme(c, d)

  async function save(e: FormEvent) {
    e.preventDefault()
    const { data, error } = await supabase.from('profiles').update({ name, theme_color: color, dark_mode: dark }).eq('id', profile.id).select().single()
    setMsg(error ? error.message : 'Preferências salvas.')
    if (data) onSaved(data as Profile)
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase.auth.updateUser({ password: pw })
    setMsg(error ? error.message : 'Senha alterada.')
    setPw('')
  }

  return (
    <div className="stack-lg narrow">
      <form className="card stack" onSubmit={save}>
        <h2 className="section-title">Seu perfil e aparência</h2>
        <label>Nome<input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>Email<input value={email} disabled /></label>
        <fieldset>
          <legend>Cor do seu sistema</legend>
          <ColorPicker value={color} onChange={(c) => { setColor(c); preview(c, dark) }} />
          <span className="hint">Use o "+" para escolher qualquer cor.</span>
        </fieldset>
        <label className="check">
          <input type="checkbox" checked={dark} onChange={(e) => { setDark(e.target.checked); preview(color, e.target.checked) }} />
          Modo escuro
        </label>
        <button className="btn primary">Salvar preferências</button>
      </form>
      <form className="card stack" onSubmit={changePassword}>
        <h2 className="section-title">Trocar senha</h2>
        <label>Nova senha<input type="password" minLength={6} required value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></label>
        <button className="btn ghost">Alterar senha</button>
      </form>
      {msg && <div className="notice ok">{msg}</div>}
    </div>
  )
}

export function Onboarding({ profile, onDone }: { profile: Profile; onDone: (p: Profile) => void }) {
  const [step, setStep] = useState(0)
  const [name, setName] = useState(profile.name ?? '')
  const [income, setIncome] = useState('')
  const [color, setColor] = useState(profile.theme_color)
  const [busy, setBusy] = useState(false)

  async function finish() {
    setBusy(true)
    const v = parseMoney(income)
    if (v > 0) await supabase.from('incomes').insert({ month: firstDay(currentMonth()), source: 'Salário', amount: v })
    const { data } = await supabase.from('profiles').update({ name, theme_color: color, onboarded: true }).eq('id', profile.id).select().single()
    onDone(data as Profile)
  }

  const next = (e: FormEvent) => {
    e.preventDefault()
    if (step < 2) setStep(step + 1)
    else finish()
  }

  return (
    <div className="auth-wrap">
      <form className="auth-card card stack" onSubmit={next}>
        <div className="steps">{[0, 1, 2].map((i) => <span key={i} className={i <= step ? 'on' : ''} />)}</div>
        {step === 0 && (
          <>
            <h1>Bem-vindo(a)! 👋</h1>
            <p className="muted">Como você quer ser chamado(a)?</p>
            <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
          </>
        )}
        {step === 1 && (
          <>
            <h1>Quanto você ganha por mês?</h1>
            <p className="muted">Pode ser aproximado; depois dá para adicionar outras fontes de renda.</p>
            <MoneyInput value={income} onChange={setIncome} autoFocus required={false} />
          </>
        )}
        {step === 2 && (
          <>
            <h1>Escolha a cor do seu sistema</h1>
            <p className="muted">Dá para trocar quando quiser em Ajustes.</p>
            <ColorPicker value={color} onChange={(c) => { setColor(c); applyTheme(c, profile.dark_mode) }} />
            <div className="preview-chip" style={{ background: color }}>Prévia</div>
          </>
        )}
        <div className="row-between">
          {step > 0 ? <button type="button" className="btn ghost" onClick={() => setStep(step - 1)}>Voltar</button> : <span />}
          <button className="btn primary" disabled={busy}>{step < 2 ? 'Continuar' : busy ? 'Preparando…' : 'Começar'}</button>
        </div>
      </form>
    </div>
  )
}
