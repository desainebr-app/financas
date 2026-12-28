import { Logo } from './ui'
import { useState, type FormEvent } from 'react'
import { siteUrl } from '../lib/native'
import { supabase } from '../lib/supabase'

type Mode = 'entrar' | 'criar' | 'esqueci'

const ERROS: Record<string, string> = {
  'Invalid login credentials': 'Email ou senha incorretos.',
  'Email not confirmed': 'Confirme seu email antes de entrar (veja sua caixa de entrada).',
  'User already registered': 'Já existe uma conta com esse email.',
}

/** Each browser words a lost connection its own way: "Load failed", "Failed to fetch"… */
const explain = (e: { name?: string; message: string }) =>
  ERROS[e.message] ?? (e.name === 'AuthRetryableFetchError' ? 'O Tino está fora do ar ou você está sem internet. Tente de novo em alguns minutos.' : e.message)

export function Auth() {
  const [mode, setMode] = useState<Mode>('entrar')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    let error = null
    if (mode === 'entrar') {
      ;({ error } = await supabase.auth.signInWithPassword({ email, password }))
    } else if (mode === 'criar') {
      const res = await supabase.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: siteUrl() } })
      error = res.error
      if (!error && !res.data.session) setMsg({ ok: true, text: 'Conta criada! Enviamos um link de confirmação para o seu email.' })
    } else {
      ;({ error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: siteUrl() }))
      if (!error) setMsg({ ok: true, text: 'Se o email estiver cadastrado, você vai receber um link para criar uma nova senha.' })
    }
    if (error) setMsg({ ok: false, text: explain(error) })
    setBusy(false)
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card card">
        <div className="brand"><Logo />Tino</div>
        <h1>{mode === 'entrar' ? 'Entrar' : mode === 'criar' ? 'Criar conta' : 'Recuperar senha'}</h1>
        <p className="muted">
          {mode === 'esqueci' ? 'Informe seu email para receber o link.' : 'Organize sua renda e seus gastos do mês.'}
        </p>
        <form onSubmit={submit} className="stack">
          {mode === 'criar' && (
            <label>
              Seu nome
              <input value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
            </label>
          )}
          <label>
            Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          </label>
          {mode !== 'esqueci' && (
            <label>
              Senha
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                autoComplete={mode === 'criar' ? 'new-password' : 'current-password'}
              />
              {mode === 'criar' && <span className="hint">Mínimo de 6 caracteres.</span>}
            </label>
          )}
          {msg && <div className={msg.ok ? 'notice ok' : 'notice err'}>{msg.text}</div>}
          <button className="btn primary" disabled={busy}>
            {busy ? 'Aguarde…' : mode === 'entrar' ? 'Entrar' : mode === 'criar' ? 'Criar conta' : 'Enviar link'}
          </button>
        </form>
        <div className="auth-links">
          {mode !== 'entrar' && <button className="link" onClick={() => { setMode('entrar'); setMsg(null) }}>Já tenho conta</button>}
          {mode !== 'criar' && <button className="link" onClick={() => { setMode('criar'); setMsg(null) }}>Criar conta</button>}
          {mode !== 'esqueci' && <button className="link" onClick={() => { setMode('esqueci'); setMsg(null) }}>Esqueci minha senha</button>}
        </div>
      </div>
    </div>
  )
}

export function NewPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [err, setErr] = useState<string | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase.auth.updateUser({ password })
    if (error) setErr(error.message)
    else onDone()
  }
  return (
    <div className="auth-wrap">
      <form className="auth-card card stack" onSubmit={submit}>
        <h1>Nova senha</h1>
        <label>
          Digite a nova senha
          <input type="password" minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
        </label>
        {err && <div className="notice err">{err}</div>}
        <button className="btn primary">Salvar senha</button>
      </form>
    </div>
  )
}
