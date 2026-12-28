import { useEffect, useMemo, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { ChevronRight } from 'lucide-react'
import { supabase, num, type Category, type Expense, type Goal, type Income, type Profile } from './lib/supabase'
import { applyTheme, loadTheme, setTexture, setTheme } from './lib/theme'
import { useMonthData } from './lib/data'
import { addMonths, currentMonth, endOf, firstDay, periodLabel, periodOf, setStartDay, spanLabel, startOf, today, type Period } from './lib/format'
import { readPayday, startDayOf, type Payday } from './lib/payday'
import { dueGoals, loadGoalAlerts, setGoalAlert } from './lib/goalAlerts'
import { buildReport } from './lib/insights'
import { Avatar, Logo } from './components/ui'
import { Auth, NewPassword } from './components/Auth'
import { Onboarding, Settings } from './components/Settings'
import { Dashboard } from './components/Dashboard'
import { Expenses } from './components/Expenses'
import { ExpenseForm } from './components/ExpenseForm'
import { Categories } from './components/Categories'
import { Goals } from './components/Goals'
import { Reports } from './components/Reports'
import { PlanView } from './components/PlanView'
import { Assistant } from './components/Assistant'
import { Tutorial } from './components/Tutorial'
import { AlertDialog, GoalDialog, useAcks } from './components/Alerts'
import { isNative, newerVersion, onBack, APK_URL } from './lib/native'
import { buildAlerts, buildPlan } from './lib/plan'
import type { Msg } from './lib/tino'

type Tab = 'painel' | 'gastos' | 'plano' | 'metas' | 'fechamento' | 'assistente' | 'perfil'
const TABS: { id: Tab; label: string }[] = [
  { id: 'painel', label: 'Painel' },
  { id: 'gastos', label: 'Gastos' },
  { id: 'plano', label: 'Plano' },
  { id: 'fechamento', label: 'Fechamento' },
  { id: 'metas', label: 'Metas' },
  { id: 'assistente', label: 'Assistente Tino' },
]

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [recovering, setRecovering] = useState(false)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [payday, setPaydayState] = useState<Payday>({ day: null, fromPayday: false })
  const setPayday = (p: Payday) => { setStartDay(startDayOf(p)); setPaydayState(p) }
  const [replay, setReplay] = useState(false)
  const [seenBy, setSeenBy] = useState<string | null>(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) {
      setProfile(null)
      setTheme(null)
      setTexture(true)
      applyTheme('#00b894', window.matchMedia('(prefers-color-scheme: dark)').matches)
      return
    }
    // the account is asked again because another device may have changed the payday
    Promise.all([supabase.from('profiles').select('*').eq('id', session.user.id).single(), supabase.auth.getUser()]).then(([{ data }, fresh]) => {
      if (data) {
        setPayday(readPayday((fresh.data.user ?? session.user).user_metadata))
        setProfile(data as Profile)
        loadTheme(session.user.id, session.user.user_metadata?.theme, session.user.user_metadata?.texture)
        applyTheme(data.theme_color, data.dark_mode)
      }
    })
  }, [session?.user.id])

  if (session === undefined) return <div className="loading">Carregando…</div>
  if (recovering && session) return <NewPassword onDone={() => setRecovering(false)} />
  if (!session) return <Auth />
  if (!profile) return <div className="loading">Carregando…</div>
  if (!profile.onboarded) return <Onboarding profile={profile} onDone={(p, pay) => { setPayday(pay); setProfile(p) }} />

  // shown once per person: the account remembers it, and this device too in case the connection fails
  const key = 'tino-tutorial-' + session.user.id
  const seen = seenBy === session.user.id || !!session.user.user_metadata?.tutorial_seen || !!localStorage.getItem(key)
  const finishTutorial = () => {
    setReplay(false)
    setSeenBy(session.user.id)
    if (seen) return
    localStorage.setItem(key, '1')
    supabase.auth.updateUser({ data: { tutorial_seen: true } }).catch(() => {})
  }
  if (!seen || replay) return <Tutorial onDone={finishTutorial} />
  return <Main key={startDayOf(payday)} payday={payday} onPayday={setPayday} profile={profile} email={session.user.email ?? ''} setProfile={setProfile} onTutorial={() => setReplay(true)} />
}

/** At the start of a new month, closes last month automatically if it had activity. */
async function autoCloseLastMonth(): Promise<string | null> {
  const prev = addMonths(currentMonth(), -1)
  const { data: existing } = await supabase.from('monthly_reports').select('id').eq('month', firstDay(prev)).maybeSingle()
  if (existing) return null
  const from = startOf(addMonths(prev, -3))
  const [c, i, e] = await Promise.all([
    supabase.from('categories').select('*'),
    supabase.from('incomes').select('*').eq('month', firstDay(prev)),
    supabase.from('expenses').select('*').gte('spent_on', from).lte('spent_on', endOf(prev)),
  ])
  const history = num(e.data as Expense[], ['amount'])
  if (!history.some((x) => x.spent_on >= startOf(prev))) return null
  const report = buildReport(prev, num(c.data as Category[], ['monthly_limit']), num(i.data as Income[], ['amount']), history)
  const { error } = await supabase.from('monthly_reports').insert({ month: firstDay(prev), data: report })
  return error ? null : prev
}

function Main({ payday, onPayday, profile, email, setProfile, onTutorial }: { payday: Payday; onPayday: (p: Payday) => void; profile: Profile; email: string; setProfile: (p: Profile) => void; onTutorial: () => void }) {
  const [tab, setTab] = useState<Tab>('painel')
  const [ym, setYm] = useState(currentMonth())
  const [filter, setFilter] = useState('')
  const [period, setPeriod] = useState<Period | null>(null)
  const [due, setDue] = useState<Goal[]>([])
  const [adding, setAdding] = useState(false)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [closedNotice, setClosedNotice] = useState<string | null>(null)
  const { data, error, reload } = useMonthData(ym)
  const { acks, ack } = useAcks(ym)

  const plan = useMemo(
    () => data && buildPlan(ym, data.incomes.reduce((t, i) => t + i.amount, 0), data.categories, data.history),
    [ym, data],
  )
  // warnings only matter while the month is still running
  const pending = useMemo(
    () => (plan && data && acks && ym === currentMonth() ? buildAlerts(ym, plan, data.expenses).filter((a) => !acks.has(`${a.categoryId}:${a.level}`)) : []),
    [plan, data, acks, ym],
  )
  // the assistant always talks about the month that is running
  const go = (t: Tab) => { if (t === 'assistente') setYm(currentMonth()); setTab(t); window.scrollTo({ top: 0 }) }
  const nav = useRef<HTMLElement>(null)
  useEffect(() => {
    const n = nav.current, on = n?.querySelector<HTMLElement>('.tab.on')
    if (n && on) n.scrollTo({ left: on.offsetLeft - n.offsetLeft - (n.clientWidth - on.offsetWidth) / 2, behavior: 'smooth' })
  }, [tab])
  const openCategory = (id: string) => { setPeriod(null); setFilter(id); setTab('gastos') }
  const several = tab === 'gastos' ? period : null
  const step = (n: number) => {
    if (several && several.kind !== 'livre') setPeriod(periodOf(several.kind, addMonths(several.from, n * (several.kind === 'ano' ? 12 : 6))))
    else setYm(addMonths(ym, n))
  }
  const atToday = several ? several.kind === 'livre' || periodOf(several.kind, currentMonth()).from === several.from : ym === currentMonth()

  useEffect(() => {
    autoCloseLastMonth().then(setClosedNotice)
  }, [])

  // goals whose reminder the person switched on, at most once a week each
  useEffect(() => {
    loadGoalAlerts().then(async (alerts) => {
      if (!Object.keys(alerts).length) return
      const { data } = await supabase.from('goals').select('*').order('created_at')
      setDue(dueGoals(num(data as Goal[], ['target', 'saved']), alerts))
    }).catch(() => {})
  }, [])
  const seenGoal = (g: Goal) => { setDue((d) => d.filter((x) => x.id !== g.id)); setGoalAlert(g.id, today()).catch(() => {}) }

  useEffect(() => onBack(() => {
    if (tab === 'painel') return false
    setTab('painel')
    return true
  }), [tab])

  const [update, setUpdate] = useState<string | null>(null)
  useEffect(() => {
    if (isNative) newerVersion().then((v) => setUpdate(v?.version ?? null)).catch(() => {})
  }, [])

  const showsMonth = tab === 'painel' || tab === 'gastos' || tab === 'plano' || tab === 'fechamento'
  const defaultDate = ym === currentMonth() ? undefined : startOf(ym)

  return (
    <div className="app">
      <header className="topbar">
        <button className={'brand brand-btn' + (tab === 'perfil' ? ' on' : '')} onClick={() => setTab('perfil')} aria-label="Tino: abrir meu perfil"><Logo size={32} />Tino</button>
        <nav className="tabs" aria-label="Seções" ref={nav}>
          {TABS.map((t) => (
            <button key={t.id} className={'tab' + (tab === t.id ? ' on' : '')} onClick={() => go(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
        <div className="user">
          <span className="muted small hide-sm">Olá, {profile.name || email}</span>
          <button className="avatar-btn" onClick={() => setTab('perfil')} aria-label="Abrir meu perfil"><Avatar profile={profile} size={34} /></button>
          <button className="btn ghost small" onClick={() => supabase.auth.signOut()}>Sair</button>
        </div>
      </header>

      <main className="content">
        {update && (
          <div className="notice ok row-between">
            <span>Há uma versão nova do Tino ({update}).</span>
            <button className="link" onClick={() => window.open(APK_URL, '_blank')}>Atualizar</button>
          </div>
        )}
        {closedNotice && (
          <div className="notice ok row-between no-print">
            <span>O relatório de {spanLabel(closedNotice)} está pronto. As ideias para este mês estão no Assistente Tino.</span>
            <span>
              <button className="link" onClick={() => { setYm(closedNotice); setTab('fechamento'); setClosedNotice(null) }}>Ver relatório</button>
              <button className="icon-btn" aria-label="Fechar aviso" onClick={() => setClosedNotice(null)}>✕</button>
            </span>
          </div>
        )}

        {showsMonth && (
          <div className="month-bar">
            {several?.kind !== 'livre' && <button className="icon-btn lg" onClick={() => step(-1)} aria-label={several ? 'Período anterior' : 'Mês anterior'}>‹</button>}
            <h1>{several ? periodLabel(several) : spanLabel(ym)}</h1>
            {several?.kind !== 'livre' && <button className="icon-btn lg" onClick={() => step(1)} aria-label={several ? 'Próximo período' : 'Próximo mês'}>›</button>}
            {!atToday && <button className="link small" onClick={() => (several ? setPeriod(periodOf(several.kind, currentMonth())) : setYm(currentMonth()))}>voltar para hoje</button>}
          </div>
        )}

        {error && <div className="notice err">Erro ao carregar: {error}</div>}
        {!data && (showsMonth || tab === 'assistente') && <div className="loading">Carregando…</div>}

        {data && tab === 'painel' && (
          <button className="card ask-tino no-print" onClick={() => go('assistente')}>
            <Logo size={36} />
            <span><strong>Pergunte ao Tino</strong><span className="small muted">Dúvidas, planos e ideias para guardar mais</span></span>
            <ChevronRight size={20} strokeWidth={1.75} aria-hidden />
          </button>
        )}
        {data && tab === 'painel' && (
          <Dashboard payday={payday} onPayday={onPayday} ym={ym} data={data} reload={reload} blinking={new Set(pending.map((a) => a.categoryId))} onAddExpense={() => setAdding(true)} onOpenCategory={openCategory} />
        )}
        {data && tab === 'gastos' && <Expenses ym={ym} data={data} reload={reload} filter={filter} setFilter={setFilter} period={period} setPeriod={setPeriod} onOpenMonth={(m) => { setPeriod(null); setYm(m); window.scrollTo({ top: 0 }) }} />}
        {plan && tab === 'plano' && <PlanView ym={ym} plan={plan} reload={reload} />}
        {data && tab === 'fechamento' && <Reports ym={ym} data={data} setYm={setYm} />}
        {tab === 'metas' && <Goals />}
        {data && tab === 'assistente' && ym === currentMonth() && <Assistant data={data} msgs={msgs} setMsgs={setMsgs} onGo={go} />}
        {tab === 'perfil' && (
          <Settings profile={profile} email={email} onSaved={setProfile} onTutorial={onTutorial}>
            {data && <Categories categories={data.categories} recurring={data.recurring} reload={reload} />}
          </Settings>
        )}
      </main>

      {data && tab !== 'assistente' && (
        <button className="fab no-print" onClick={() => setAdding(true)} aria-label="Registrar gasto">
          + <span className="fab-label">Gasto</span>
        </button>
      )}
      {pending.length > 0 && !adding && <AlertDialog key={pending[0].categoryId + pending[0].level} alert={pending[0]} onAck={ack} />}
      {pending.length === 0 && due.length > 0 && data && !adding && <GoalDialog key={due[0].id} goal={due[0]} onOk={() => seenGoal(due[0])} />}
      {adding && data && <ExpenseForm categories={data.categories} defaultDate={defaultDate} onClose={() => setAdding(false)} onSaved={reload} />}
    </div>
  )
}
