import { ChevronRight, Lightbulb, PartyPopper, SendHorizontal, TriangleAlert } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { MonthData } from '../lib/data'
import { money, pct } from '../lib/format'
import { num, supabase, type Goal } from '../lib/supabase'
import { AI_ON, askTino, buildFacts, ideasFor, topicPlan, TOPICS, type Facts, type GoTab, type Msg, type TopicId } from '../lib/tino'
import { Logo, Modal } from './ui'

const EXAMPLES = ['Quanto ainda posso gastar?', 'Onde gasto mais?', 'Posso comprar algo de R$ 200?']
const FIRST_IDEAS = 4

export function Assistant({ data, msgs, setMsgs, onGo }: { data: MonthData; msgs: Msg[]; setMsgs: (f: (m: Msg[]) => Msg[]) => void; onGo: (tab: GoTab) => void }) {
  const [goals, setGoals] = useState<Goal[]>([])
  const [open, setOpen] = useState<TopicId | null>(null)
  const [all, setAll] = useState(false)
  useEffect(() => {
    supabase.from('goals').select('*').order('created_at').then(({ data }) => setGoals(num(data as Goal[], ['target', 'saved'])))
  }, [])
  const facts = useMemo(() => buildFacts(data, goals), [data, goals])
  const ideas = useMemo(() => ideasFor(facts), [facts])

  return (
    <div className="stack-lg">
      <Chat facts={facts} msgs={msgs} setMsgs={setMsgs} onTopic={setOpen} />

      <section className="card">
        <h2 className="section-title">Planos rápidos</h2>
        <div className="topics">
          {TOPICS.map((t) => (
            <button key={t.id} type="button" className="topic" onClick={() => setOpen(t.id)}>
              <span>{t.title}</span>
              <ChevronRight size={18} strokeWidth={1.75} aria-hidden />
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2 className="section-title">Ideias para você</h2>
        <ul className="tips">
          {(all ? ideas : ideas.slice(0, FIRST_IDEAS)).map((t) => {
            const Icon = t.tone === 'alerta' ? TriangleAlert : t.tone === 'parabens' ? PartyPopper : Lightbulb
            return (
              <li key={t.title + t.text} className={'tip ' + t.tone}>
                <Icon className="tip-icon" size={20} strokeWidth={1.5} aria-hidden />
                <div>{t.title && <strong>{t.title}</strong>}<p className={t.title ? undefined : 'only'}>{t.text}</p></div>
              </li>
            )
          })}
        </ul>
        {ideas.length > FIRST_IDEAS && <button className="link more-ideas" onClick={() => setAll(!all)}>{all ? 'Ver menos' : `Ver mais ${ideas.length - FIRST_IDEAS}`}</button>}
      </section>

      {open && <TopicSheet id={open} facts={facts} onClose={() => setOpen(null)} onGo={onGo} />}
    </div>
  )
}

function Chat({ facts, msgs, setMsgs, onTopic }: { facts: Facts; msgs: Msg[]; setMsgs: (f: (m: Msg[]) => Msg[]) => void; onTopic: (t: TopicId) => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight })
  }, [msgs, busy])

  async function ask(q: string) {
    q = q.trim()
    if (!q || busy) return
    setText('')
    setBusy(true)
    setMsgs((m) => [...m, { from: 'eu', text: q }])
    // a short pause, so an answer computed on the device does not blink in
    const [r] = await Promise.all([askTino(q, msgs, facts), new Promise((ok) => setTimeout(ok, 450))])
    setMsgs((m) => [...m, { from: 'tino', ...r }])
    setBusy(false)
  }

  return (
    <section className="card chat">
      <div className="chat-head">
        <Logo size={44} />
        <div>
          <h2 className="section-title">Pergunte ao Tino</h2>
          <p className="muted small">Respondo com base no que você registrou.</p>
        </div>
      </div>
      {(msgs.length > 0 || busy) && (
        <div className="chat-list" ref={list} role="log" aria-live="polite">
          {msgs.map((m, i) => (
            <div key={i} className={'bubble ' + m.from}>
              {m.text}
              {m.topic && <button type="button" className="link" onClick={() => onTopic(m.topic!)}>Ver o plano</button>}
            </div>
          ))}
          {busy && <div className="bubble tino typing" aria-label="Tino está respondendo"><i /><i /><i /></div>}
        </div>
      )}
      {msgs.length === 0 && !busy && (
        <div className="chat-examples">
          {EXAMPLES.map((e) => <button key={e} type="button" onClick={() => ask(e)}>{e}</button>)}
        </div>
      )}
      <form className="chat-form" onSubmit={(e: FormEvent) => { e.preventDefault(); ask(text) }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={400} placeholder="Escreva sua pergunta" aria-label="Sua pergunta para o Tino" enterKeyHint="send" />
        <button className="btn primary" disabled={busy || !text.trim()} aria-label="Enviar pergunta"><SendHorizontal size={20} strokeWidth={1.75} /></button>
      </form>
      {AI_ON && <p className="hint">Sua pergunta e um resumo dos seus números vão para a IA da Anthropic, sem nome nem email. Ela pode errar: confira antes de decidir.</p>}
    </section>
  )
}

function TopicSheet({ id, facts, onClose, onGo }: { id: TopicId; facts: Facts; onClose: () => void; onGo: (tab: GoTab) => void }) {
  const p = topicPlan(id, facts)
  return (
    <Modal title={TOPICS.find((t) => t.id === id)!.title} onClose={onClose}>
      <div className="stack">
        <p className="topic-intro">{p.intro}</p>
        {p.rule && <RuleBars facts={facts} />}
        <ol className="topic-steps">
          {p.steps.map((s) => <li key={s.title}><div><strong>{s.title}</strong><p>{s.text}</p></div></li>)}
        </ol>
        <button className="btn primary" onClick={() => { onClose(); onGo(p.go.tab) }}>{p.go.label}</button>
      </div>
    </Modal>
  )
}

/** The 50/30/20 split in money, with how much of each part this month already used. */
const short = (v: number) => money(v).replace(/,00$/, '')
function RuleBars({ facts }: { facts: Facts }) {
  const { income, stats } = facts.now
  const spent = (b: 'necessidade' | 'desejo') => stats.filter((s) => s.bucket === b).reduce((t, s) => t + s.total, 0)
  const parts = [
    { name: 'Necessidades', share: 0.5, used: spent('necessidade') },
    { name: 'Desejos', share: 0.3, used: spent('desejo') },
    { name: 'Guardar', share: 0.2, used: null },
  ]
  return (
    <div className="rule-parts">
      {parts.map((p) => {
        const cap = income * p.share
        const over = p.used != null && income > 0 && p.used > cap
        return (
          <div key={p.name} style={{ flexGrow: p.share * 10 }}>
            <span className="small">{p.name}</span>
            <strong>{income ? short(cap) : pct(p.share)}</strong>
            {income > 0 && <span className="small muted">{pct(p.share)} da renda</span>}
            {income > 0 && p.used != null && <div className="meter"><div style={{ width: `${Math.min(100, (p.used / cap) * 100)}%`, background: over ? 'var(--warning)' : undefined }} /></div>}
            {income > 0 && p.used != null && <span className="small muted">usou {short(p.used)}</span>}
          </div>
        )
      })}
    </div>
  )
}
