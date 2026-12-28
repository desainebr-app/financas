import { useEffect, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { isNative, siteUrl } from '../lib/native'
import { supabase, type Profile } from '../lib/supabase'
import { applyTheme, getTexture, getTheme, PRESET_COLORS, saveTheme, setTexture, setTheme } from '../lib/theme'
import { firstDay, currentMonth, setStartDay } from '../lib/format'
import { savePayday, startDayOf, type Payday } from '../lib/payday'
import { canInstall, install, isInstalled, isIOS, subscribeInstall } from '../lib/install'
import { Avatar, ColorPicker, MoneyInput, parseMoney, PaydayField, TextureOption, ThemePicker } from './ui'

export function Settings({ profile, email, onSaved, onTutorial, children }: { profile: Profile; email: string; onSaved: (p: Profile) => void; onTutorial: () => void; children?: ReactNode }) {
  const [name, setName] = useState(profile.name ?? '')
  const [color, setColor] = useState(profile.theme_color)
  const [dark, setDark] = useState(profile.dark_mode)
  const [theme, setThemeId] = useState(getTheme())
  const [texture, setTex] = useState(getTexture())
  const [msg, setMsg] = useState<string | null>(null)

  const preview = (c: string, d: boolean, t: string | null = theme) => { setTheme(t); applyTheme(c, d) }
  const pickColor = (c: string) => { setColor(c); setThemeId(null); preview(c, dark, null) }
  const pickTexture = (on: boolean) => { setTex(on); setTexture(on); applyTheme(color, dark) }
  const pickTheme = (t: string) => { setThemeId(t); preview(color, dark, t) }

  async function save(e: FormEvent) {
    e.preventDefault()
    const { data, error } = await supabase.from('profiles').update({ name, theme_color: color, dark_mode: dark }).eq('id', profile.id).select().single()
    if (!error) saveTheme(profile.id, theme, texture)
    setMsg(error ? error.message : 'Perfil salvo.')
    if (data) onSaved(data as Profile)
  }

  return (
    <div className="stack-lg narrow">
      <form className="card stack" onSubmit={save}>
        <h2 className="section-title">Meu perfil</h2>
        <PhotoField profile={profile} onSaved={onSaved} />
        <label>Nome<input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <fieldset>
          <legend>Cor do meu app</legend>
          <ColorPicker value={theme ? '' : color} onChange={pickColor} />
          <span className="hint">Use o "+" para escolher qualquer cor.</span>
          {!theme && <TextureOption on={texture} onChange={pickTexture} />}
        </fieldset>
        <fieldset>
          <legend>Temas</legend>
          <ThemePicker value={theme} onChange={pickTheme} dark={dark} />
        </fieldset>
        <label className="check">
          <input type="checkbox" checked={dark} onChange={(e) => { setDark(e.target.checked); preview(color, e.target.checked) }} />
          Modo escuro
        </label>
        <button className="btn primary">Salvar perfil</button>
      </form>
      {msg && <div className="notice ok" role="status">{msg}</div>}
      <section className="card row-between">
        <div className="exp-main"><strong>Como usar o Tino</strong><span className="small muted">O passo a passo de cada parte do app.</span></div>
        <button className="btn ghost" onClick={onTutorial}>Ver tutorial</button>
      </section>
      {children}
      <EmailCard email={email} />
      <PasswordCard email={email} />
      <EmailUpdates profile={profile} onSaved={onSaved} />
      <InstallCard />
      <Privacy />
    </div>
  )
}

async function squarePhoto(file: File) {
  const bmp = await createImageBitmap(file)
  const side = Math.min(bmp.width, bmp.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 320
  canvas.getContext('2d')!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 320, 320)
  return canvas.toDataURL('image/jpeg', 0.82)
}

function PhotoField({ profile, onSaved }: { profile: Profile; onSaved: (p: Profile) => void }) {
  const [err, setErr] = useState<string | null>(null)
  async function store(avatar: string | null) {
    setErr(null)
    const { error } = await supabase.from('profiles').update({ avatar }).eq('id', profile.id)
    if (error) setErr('Não consegui salvar a foto. Tente de novo.')
    else onSaved({ ...profile, avatar })
  }
  async function pick(file: File | undefined) {
    if (!file) return
    try {
      await store(await squarePhoto(file))
    } catch {
      setErr('Não consegui abrir essa foto. Tente uma em JPG ou PNG.')
    }
  }
  return (
    <div className="photo-row">
      <Avatar profile={profile} size={76} />
      <div className="stack" style={{ gap: 8 }}>
        <label className="btn ghost small photo-pick">
          {profile.avatar ? 'Trocar foto' : 'Colocar foto'}
          <input type="file" accept="image/*" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        {profile.avatar && <button type="button" className="link small" onClick={() => store(null)}>Remover foto</button>}
        {err && <span className="hint" role="alert">{err}</span>}
      </div>
    </div>
  )
}

/** The new password is only accepted after the current one is checked; whoever forgot it gets a link by email. */
function PasswordCard({ email }: { email: string }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const fail = (text: string) => { setBusy(false); setMsg({ ok: false, text }) }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setMsg(null)
    if (next !== again) return fail('As duas senhas novas estão diferentes.')
    if (next === current) return fail('A nova senha precisa ser diferente da atual.')
    setBusy(true)
    const { error: wrong } = await supabase.auth.signInWithPassword({ email, password: current })
    if (wrong) return fail(wrong.status === 400 ? 'Senha atual incorreta.' : 'Não consegui confirmar agora. Tente de novo em alguns minutos.')
    const { error } = await supabase.auth.updateUser({ password: next })
    if (error) return fail(error.code === 'weak_password' ? 'Essa senha é fraca. Tente uma mais longa.' : 'Não consegui trocar a senha. Tente de novo.')
    setBusy(false)
    setCurrent('')
    setNext('')
    setAgain('')
    setMsg({ ok: true, text: 'Senha alterada.' })
  }
  async function forgot() {
    setMsg(null)
    setBusy(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: siteUrl() })
    if (error) return fail(error.status === 429 ? 'Muitos emails enviados agora. Tente de novo em uma hora.' : 'Não consegui enviar o email. Tente de novo.')
    setBusy(false)
    setMsg({ ok: true, text: `Enviamos um link para ${email}. Abra para criar uma nova senha.` })
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <h2 className="section-title" style={{ margin: 0 }}>Trocar senha</h2>
      <label>Senha atual<input type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" /></label>
      <label>Nova senha<input type="password" minLength={6} required value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" /></label>
      <label>Repita a nova senha<input type="password" minLength={6} required value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" /></label>
      {msg && <div className={'notice ' + (msg.ok ? 'ok' : 'err')} role="status">{msg.text}</div>}
      <button className="btn ghost" disabled={busy}>{busy ? 'Aguarde…' : 'Alterar senha'}</button>
      <button type="button" className="link small center" disabled={busy} onClick={forgot}>Esqueci minha senha atual</button>
    </form>
  )
}

/** Changing the address asks for the current password, then for confirmation by email. */
function EmailCard({ email }: { email: string }) {
  const [next, setNext] = useState('')
  const [password, setPassword] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setMsg(null)
    if (!confirming) {
      if (next.trim().toLowerCase() === email.toLowerCase()) return setMsg({ ok: false, text: 'Esse já é o seu email.' })
      return setConfirming(true)
    }
    setBusy(true)
    const { error: wrong } = await supabase.auth.signInWithPassword({ email, password })
    if (wrong) {
      setBusy(false)
      return setMsg({ ok: false, text: wrong.status === 400 ? 'Senha incorreta.' : 'Não consegui confirmar agora. Tente de novo em alguns minutos.' })
    }
    const { error } = await supabase.auth.updateUser({ email: next.trim() }, { emailRedirectTo: siteUrl() })
    setBusy(false)
    if (error) return setMsg({ ok: false, text: error.status === 429 ? 'Muitos emails enviados agora. Tente de novo em uma hora.' : 'Não consegui trocar o email. Confira o endereço e tente de novo.' })
    setMsg({ ok: true, text: `Falta confirmar: abra os links que enviamos para ${email} e para ${next.trim()}. Até lá, continue entrando com o email atual.` })
    setConfirming(false)
    setPassword('')
    setNext('')
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <h2 className="section-title" style={{ margin: 0 }}>Trocar email</h2>
      <p className="muted" style={{ margin: 0 }}>Email atual: {email}</p>
      {confirming ? (
        <>
          <div className="notice ok">Trocar para <strong>{next.trim()}</strong>? Digite sua senha para confirmar.</div>
          <label>Senha atual<input type="password" required autoFocus value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></label>
          <div className="row-between">
            <button type="button" className="btn ghost" onClick={() => { setConfirming(false); setPassword(''); setMsg(null) }}>Cancelar</button>
            <button className="btn primary" disabled={busy}>{busy ? 'Enviando…' : 'Confirmar troca'}</button>
          </div>
        </>
      ) : (
        <>
          <label>Novo email<input type="email" required value={next} onChange={(e) => setNext(e.target.value)} autoComplete="email" /></label>
          <button className="btn ghost">Trocar email</button>
        </>
      )}
      {msg && <div className={'notice ' + (msg.ok ? 'ok' : 'err')} role="status">{msg.text}</div>}
    </form>
  )
}

/** Opt-in only: nothing is sent to anyone who has not ticked this. */
function EmailUpdates({ profile, onSaved }: { profile: Profile; onSaved: (p: Profile) => void }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  async function change(on: boolean) {
    setBusy(true)
    const { error } = await supabase.from('profiles').update({ email_updates: on, email_updates_at: new Date().toISOString() }).eq('id', profile.id)
    setBusy(false)
    if (error) return setMsg('Não consegui salvar. Tente de novo.')
    onSaved({ ...profile, email_updates: on })
    setMsg(on ? 'Pronto! Você vai receber as novidades por email.' : 'Pronto! Você não vai receber novidades por email.')
  }
  return (
    <section className="card stack">
      <h2 className="section-title" style={{ margin: 0 }}>Avisos por email</h2>
      <label className="check">
        <input type="checkbox" checked={profile.email_updates} disabled={busy} onChange={(e) => change(e.target.checked)} />
        Quero receber avisos e novidades do Tino por email
      </label>
      <span className="hint" role="status">{msg ?? 'Você pode desligar quando quiser. Emails de senha e de confirmação da conta chegam sempre.'}</span>
    </section>
  )
}

function Privacy() {
  return (
    <section className="card stack privacy">
      <h2 className="section-title" style={{ margin: 0 }}>Privacidade</h2>
      <p>Cada pessoa vê só os próprios dados no Tino. Eles não são vendidos nem usados para anúncios.</p>
      <details>
        <summary>Ler o aviso de privacidade</summary>
        <h3>O que fica guardado</h3>
        <p>Nome, email, foto (se você colocar), cor, renda, dia em que recebe, gastos, limites, metas, avisos que você ligou e relatórios. A senha é guardada de forma codificada e ninguém consegue lê-la.</p>
        <h3>Para que serve</h3>
        <p>Para mostrar suas contas, calcular sugestões e avisos e manter seu acesso. Novidades por email só são enviadas se você marcar essa opção.</p>
        <h3>Onde fica</h3>
        <p>No Supabase, serviço de banco de dados, em servidores em São Paulo. Quem administra o Tino tem acesso técnico ao banco para manter o serviço funcionando.</p>
        <h3>Voz e arquivos</h3>
        <p>O Tino não grava sua voz. Para virar texto, a fala pode ser processada pelo serviço do seu navegador ou celular, como Google ou Apple. Fotos, prints e PDFs de gastos são lidos no seu aparelho e não são guardados: ficam só os gastos que você salvar.</p>
        <h3>Assistente Tino</h3>
        <p>As respostas são calculadas no seu aparelho com os números que você registrou. A conversa não é guardada: some quando você fecha o app.</p>
        <h3>Seus direitos</h3>
        <p>Pela Lei Geral de Proteção de Dados (LGPD), você pode ver, corrigir, exportar e pedir a exclusão dos seus dados. Você corrige e apaga gastos no próprio app e exporta em Fechamento. Para excluir a conta, fale com quem administra o Tino.</p>
        <p className="hint">Atualizado em 28 de dezembro de 2026.</p>
      </details>
      <p className="hint">© 2026 Tino. Todos os direitos reservados.</p>
    </section>
  )
}

function InstallCard() {
  const ready = useSyncExternalStore(subscribeInstall, canInstall)
  if (isNative || isInstalled()) return null
  return (
    <section className="card stack">
      <h2 className="section-title" style={{ margin: 0 }}>Instalar o Tino</h2>
      {ready ? (
        <>
          <button className="btn primary" onClick={install}>Instalar aplicativo</button>
          <span className="hint">O Tino fica na tela inicial do celular e se atualiza sozinho.</span>
        </>
      ) : isIOS() ? (
        <p className="muted" style={{ margin: 0 }}>No Safari, toque em Compartilhar e depois em "Adicionar à Tela de Início".</p>
      ) : (
        <p className="muted" style={{ margin: 0 }}>No menu do navegador, escolha "Instalar aplicativo" ou "Adicionar à tela inicial".</p>
      )}
    </section>
  )
}

export function Onboarding({ profile, onDone }: { profile: Profile; onDone: (p: Profile, pay: Payday) => void }) {
  const [pay, setPay] = useState<Payday>({ day: null, fromPayday: false })
  const [step, setStep] = useState(0)
  const [name, setName] = useState(profile.name ?? '')
  const [income, setIncome] = useState('')
  const [color, setColor] = useState(PRESET_COLORS.includes(profile.theme_color.toLowerCase()) ? profile.theme_color : '#00b894')
  const [theme, setThemeId] = useState<string | null>(null)
  const [texture, setTex] = useState(false)
  const [busy, setBusy] = useState(false)
  const show = (c: string, t: string | null) => { setTheme(t); applyTheme(c, profile.dark_mode) }
  useEffect(() => { applyTheme(color, profile.dark_mode) }, [])

  async function finish() {
    setBusy(true)
    // if the day cannot be saved the app simply opens on calendar months
    const day = pay.day && (await savePayday(pay)) ? pay : { day: null, fromPayday: false }
    setStartDay(startDayOf(day))
    const v = parseMoney(income)
    if (v > 0) await supabase.from('incomes').insert({ month: firstDay(currentMonth()), source: 'Salário', amount: v })
    const { data } = await supabase.from('profiles').update({ name, theme_color: color, onboarded: true }).eq('id', profile.id).select().single()
    saveTheme(profile.id, theme, texture)
    onDone(data as Profile, day)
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
            <h1>Bem-vindo(a)!</h1>
            <p className="muted">Como você quer ser chamado(a)?</p>
            <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
          </>
        )}
        {step === 1 && (
          <>
            <h1>Quanto você ganha por mês?</h1>
            <p className="muted">Pode ser aproximado; depois dá para adicionar outras fontes de renda.</p>
            <MoneyInput value={income} onChange={setIncome} autoFocus required={false} />
            <PaydayField value={pay} onChange={setPay} />
          </>
        )}
        {step === 2 && (
          <>
            <h1>Escolha a cara do seu app</h1>
            <p className="muted">Uma cor ou um tema. Dá para trocar quando quiser em Perfil.</p>
            <ColorPicker value={theme ? '' : color} onChange={(c) => { setColor(c); setThemeId(null); show(c, null) }} />
            {!theme && <TextureOption on={texture} onChange={(on) => { setTex(on); setTexture(on); show(color, null) }} />}
            <ThemePicker value={theme} onChange={(t) => { setThemeId(t); show(color, t) }} dark={profile.dark_mode} />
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
