import { Check, Lightbulb, Mic, Pencil, Target, Trash2, Upload } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { money, pct } from '../lib/format'
import { PRESET_COLORS, themeVars } from '../lib/theme'
import { Ring } from './charts'
import { CategoryIcon } from './icons'
import { Logo } from './ui'
import { THEMES } from '../lib/patterns'

/**
 * The tutorial's pages. Each step shows a small copy of a real screen (sample data only, nothing is saved) and
 * `tap` names the element (data-t) the finger presses on its way to the next step.
 */
export type Step = { text: string; tap?: string }
export type Page = { title: string; why: string; steps: Step[]; view: (step: number) => ReactNode }

const CATS = {
  contas: { name: 'Contas', icon: '🏠', color: '#257de0', total: 620, limit: 900 },
  mercado: { name: 'Mercado', icon: '🛒', color: '#00b894', total: 240, limit: 400 },
  lazer: { name: 'Saídas/Lazer', icon: '🎉', color: '#f2a600', total: 132, limit: 150 },
  transporte: { name: 'Transporte', icon: '🚌', color: '#008a17', total: 90, limit: 180 },
}
type CatKey = keyof typeof CATS
const Icon = ({ c, size = 34 }: { c: CatKey; size?: number }) => <CategoryIcon icon={CATS[c].icon} color={CATS[c].color} size={size} />

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Text that types itself, then stays. */
function Typed({ children: text }: { children: string }) {
  const [n, setN] = useState(() => (reduced() ? text.length : 0))
  useEffect(() => {
    if (n >= text.length) return
    const id = setTimeout(() => setN(n + 1), n ? 85 : 500)
    return () => clearTimeout(id)
  }, [n, text])
  return <>{text.slice(0, n)}{n < text.length && <i className="tu-caret" />}</>
}

const TABS = ['Painel', 'Gastos', 'Plano', 'Fechamento', 'Metas']

function Screen({ tab, children, y = 0, modal, style, dark, flash }: { tab?: string; children?: ReactNode; y?: number; modal?: ReactNode; style?: CSSProperties; dark?: boolean; flash?: string }) {
  return (
    <div className={'tu-screen' + (dark ? ' tu-dark' : '')} style={style}>
      <div className="tu-top">
        <span className={'tu-brand' + (tab === 'Perfil' ? ' on' : '')} data-t="logo"><Logo size={26} />Tino</span>
        <span className="tu-avatar">A</span>
      </div>
      <div className="tu-tabs">
        {TABS.map((t) => <span key={t} data-t={'tab-' + t} className={(t === tab ? 'on' : '') + (t === flash ? ' flash' : '')}>{t}</span>)}
      </div>
      <div className="tu-body"><div className="tu-scroll" style={{ transform: `translateY(${-y}px)` }}>{children}</div></div>
      <span className={'tu-fab' + (flash === 'fab' ? ' flash' : '')} data-t="fab">+ Gasto</span>
      {modal && <div className="tu-cover">{modal}</div>}
    </div>
  )
}

function Sheet({ title, children, y = 0 }: { title: string; children: ReactNode; y?: number }) {
  const outer = useRef<HTMLDivElement>(null)
  const [max, setMax] = useState(0)
  // never scrolls past the end of the form
  useLayoutEffect(() => setMax(Math.max(0, (outer.current?.firstElementChild as HTMLElement).offsetHeight - outer.current!.clientHeight)))
  return (
    <div className="tu-sheet" ref={outer}><div className="tu-sheet-in" style={{ transform: `translateY(${-Math.min(y, max)}px)` }}><strong className="tu-h">{title}</strong>{children}</div></div>
  )
}
const Field = ({ label, t, on, children }: { label: string; t?: string; on?: boolean; children: ReactNode }) => (
  <div className="tu-field"><span>{label}</span><div className={'tu-input' + (on ? ' on' : '')} data-t={t}>{children}</div></div>
)
const Btn = ({ t, ghost, children }: { t?: string; ghost?: boolean; children: ReactNode }) => <span className={'tu-btn' + (ghost ? ' ghost' : '')} data-t={t}>{children}</span>
const Tick = ({ on, t, children }: { on?: boolean; t?: string; children: ReactNode }) => (
  <div className="tu-check"><i data-t={t} className={on ? 'on' : ''}>{on && <Check size={13} strokeWidth={3} />}</i>{children}</div>
)
const Month = () => <div className="tu-month"><b data-t="prev">‹</b><strong>Este mês</strong><b data-t="next">›</b></div>

function Kpis({ income, spent = 0, link = 'Editar renda' }: { income: number; spent?: number; link?: string }) {
  return (
    <div className="tu-kpis">
      <div className="tu-card"><small>Renda do mês</small><b key={income} className="tu-pop">{money(income)}</b><em data-t="renda">{link}</em></div>
      <div className="tu-card"><small>Total gasto</small><b>{money(spent)}</b></div>
      <div className="tu-card"><small>Saldo restante</small><b>{money(income - spent)}</b></div>
      <div className="tu-card"><small>Renda já usada</small><b>{income ? pct(spent / income) : '—'}</b><div className="meter"><div style={{ width: `${income ? (spent / income) * 100 : 0}%` }} /></div></div>
    </div>
  )
}

const Rings = ({ over }: { over?: boolean }) => (
  <>
    <strong className="tu-h on-page">Por categoria</strong>
    <div className="tu-kpis">
      {(Object.keys(CATS) as CatKey[]).map((k) => {
        const passed = over && k === 'lazer'
        const c = passed ? { ...CATS[k], total: 172 } : CATS[k]
        const p = c.total / c.limit
        return (
          <div key={k} className="tu-card tu-ring" data-t={'ring-' + k}>
            <Ring value={p} color={passed ? 'var(--critical)' : p >= 0.8 ? 'var(--warning)' : c.color} size={74}><Icon c={k} size={22} /><strong className="small">{pct(p)}</strong></Ring>
            <b>{c.name}</b><small>{money(c.total)} de {money(c.limit)}</small>
            {p >= 0.8 && <span className={'badge ' + (passed ? 'crit' : 'warn')}>{passed ? 'Passou do limite' : 'Perto do limite'}</span>}
          </div>
        )
      })}
    </div>
  </>
)

const Modes = ({ on }: { on: number }) => <div className="tu-modes">{['Digitar', 'Falar', 'Arquivo'].map((m, i) => <span key={m} data-t={'modo-' + i} className={i === on ? 'on' : ''}>{m}</span>)}</div>

const ROWS: { d: string; c: CatKey; date: string; pay: string; v: number }[] = [
  { d: 'Feira', c: 'mercado', date: '13/12', pay: 'Pix', v: 86 },
  { d: 'Pizza', c: 'lazer', date: '12/12', pay: 'Crédito', v: 92 },
  { d: 'Compra do mês', c: 'mercado', date: '06/12', pay: 'Débito', v: 154 },
  { d: 'Passagens', c: 'transporte', date: '03/12', pay: 'Pix', v: 90 },
]
function ExpenseRows({ only, q, search, filter = 'Todas as categorias' }: { only?: CatKey; q?: string; search?: ReactNode; filter?: string }) {
  const list = ROWS.filter((r) => (!only || r.c === only) && (!q || r.d === q))
  return (
    <>
      <div className="tu-input" data-t="busca">{search ?? <span className="muted">Buscar gasto…</span>}</div>
      <div className="tu-input" data-t="filtro">{filter}<span className="tu-arrow">▾</span></div>
      <div className="tu-card tu-list">
        {list.map((r, i) => (
          <div key={r.d} className="tu-row">
            <Icon c={r.c} /><span className="tu-main"><b>{r.d}</b><small>{r.date} · {r.pay}</small></span><b>{money(r.v)}</b>
            <Pencil size={16} strokeWidth={1.5} data-t={i ? undefined : 'lapis'} /><Trash2 size={16} strokeWidth={1.5} data-t={i ? undefined : 'lixeira'} />
          </div>
        ))}
        <div className="row-between small"><span className="muted">{list.length} gasto{list.length === 1 ? '' : 's'}</span><b>{money(list.reduce((s, r) => s + r.v, 0))}</b></div>
      </div>
    </>
  )
}

function ProfileDemo({ s }: { s: number }) {
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().toLowerCase()
  const i = accent === PRESET_COLORS[0] ? 1 : 0
  const pick = PRESET_COLORS[i]
  const themed = s === 6
  const changed = s >= 3 && !themed
  const dark = s === 4 || s === 5
  const own = themed ? (themeVars(pick, false, 'ursinhos') as CSSProperties) : changed ? (themeVars(pick, dark, null) as CSSProperties) : undefined
  if (s === 0) return <Screen tab="Painel"><Month /><Kpis income={1600} spent={1082} /></Screen>
  return (
    <Screen tab="Perfil" y={s >= 2 ? 92 : 0} style={own} dark={dark}>
      <div className="tu-card tu-col">
        <strong className="tu-h">Meu perfil</strong>
        <div className="tu-row"><span className="tu-avatar lg">A</span><Btn ghost t="foto">Colocar foto</Btn></div>
        <Field label="Nome">{s === 1 ? <Typed>Ana</Typed> : 'Ana'}</Field>
        <div className="tu-field"><span>Cor do meu app</span>
          <div className="tu-colors">{PRESET_COLORS.map((c, k) => <i key={c} data-t={k === i ? 'cor' : undefined} style={{ background: c }} className={(changed ? k === i : c === accent) ? 'on' : ''} />)}<i className="mais">+</i></div>
        </div>
        <div className="tu-field"><span>Temas</span>
          <div className="tu-themes">{THEMES.slice(0, 4).map((t) => { const v = themeVars(t.accent, false, t.id); return <i key={t.id} data-t={t.id === 'ursinhos' ? 'tema' : undefined} className={themed && t.id === 'ursinhos' ? 'on' : ''} style={{ background: `${v['--page']} ${v['--page-pattern']}` }} /> })}</div>
        </div>
        <Tick on={dark} t="escuro">Modo escuro</Tick>
        <Btn t="salvar">Salvar perfil</Btn>
        {s === 5 && <div className="notice ok tu-pop">Perfil salvo.</div>}
      </div>
    </Screen>
  )
}

function ExpenseDemo({ s }: { s: number }) {
  if (s === 0) return <Screen tab="Painel"><Month /><Kpis income={1600} /></Screen>
  if (s === 6) return <Screen tab="Painel"><Month /><Kpis income={1600} spent={45} /></Screen>
  return (
    <Screen tab="Painel" modal={
      <Sheet title="Novo gasto" y={s >= 4 ? 190 : s >= 3 ? 90 : 0}>
        <Modes on={0} />
        <Field label="Valor" on={s === 1}>R$ {s === 1 ? <Typed>45,00</Typed> : '45,00'}</Field>
        <Field label="Categoria" t="categoria" on={s === 2}>{s >= 3 ? 'Mercado' : 'Escolha uma categoria'}<span className="tu-arrow">▾</span></Field>
        {s === 2 && <div className="tu-options tu-pop">{['Contas', 'Mercado', 'Saídas/Lazer', 'Transporte', 'Outros'].map((o) => <span key={o} data-t={'op-' + o} className={o === 'Mercado' ? 'on' : ''}>{o}</span>)}</div>}
        <Field label="Descrição" on={s === 3}>{s === 3 ? <Typed>Feira da semana</Typed> : s > 3 ? 'Feira da semana' : <span className="muted">Ex.: almoço com a turma</span>}</Field>
        <div className="tu-two"><Field label="Data">Hoje</Field><Field label="Pagamento" t="pagamento">Pix<span className="tu-arrow">▾</span></Field></div>
        <Tick t="repetir">Repetir todo mês</Tick>
        <Btn t="salvar">Salvar gasto</Btn>
      </Sheet>
    } />
  )
}

function VoiceDemo({ s }: { s: number }) {
  return (
    <Screen tab="Painel" modal={
      <Sheet title="Novo gasto">
        <Modes on={s >= 4 ? 2 : s >= 1 ? 1 : 0} />
        {s === 0 && <><Field label="Valor">R$ <span className="muted">0,00</span></Field><Field label="Categoria">Escolha uma categoria<span className="tu-arrow">▾</span></Field></>}
        {(s === 1 || s === 2) && (
          <>
            <span className={'tu-btn tu-mic' + (s === 2 ? ' on' : '')} data-t="mic"><Mic size={18} strokeWidth={1.75} />{s === 2 ? 'Ouvindo…' : 'Falar o gasto'}</span>
            <p className="tu-quote">{s === 2 ? <Typed>gastei 45 reais no mercado no pix</Typed> : '“gastei 45 reais no mercado no pix”'}</p>
          </>
        )}
        {s === 3 && (
          <div className="tu-col tu-pop">
            <div className="notice ok small">Preenchido! Confira e toque em Salvar.</div>
            <Field label="Valor">R$ 45,00</Field><Field label="Categoria">Mercado<span className="tu-arrow">▾</span></Field><Field label="Pagamento">Pix<span className="tu-arrow">▾</span></Field>
            <Btn t="salvar">Salvar gasto</Btn>
          </div>
        )}
        {s === 4 && <div className="tu-drop" data-t="arquivo"><Upload size={24} strokeWidth={1.5} /><b>Escolher foto, print ou PDF</b><small>Recibo, comprovante ou fatura</small></div>}
        {s === 5 && (
          <div className="tu-col tu-pop">
            <div className="notice ok small">Encontrei 3 gastos. Confira antes de salvar.</div>
            {[['Supermercado', 128.4], ['Cinema', 54], ['Padaria', 23.5]].map(([n, v]) => <Tick on key={n}><span className="tu-main"><b>{n}</b></span><b>{money(v as number)}</b></Tick>)}
            <Btn>Salvar 3 gastos</Btn>
          </div>
        )}
      </Sheet>
    } />
  )
}

function PlanDemo({ s }: { s: number }) {
  const items: [CatKey, number, string][] = [['mercado', 380, 'Cerca de R$ 95 por semana'], ['lazer', 140, 'Cerca de R$ 35 por semana'], ['transporte', 160, 'Cerca de R$ 40 por semana']]
  return (
    <Screen tab={s === 0 ? 'Painel' : 'Plano'} y={s >= 2 ? 150 : 0}>
      {s === 0 ? <><Month /><Kpis income={1600} spent={1082} /></> : (
        <>
          <div className="tu-card tu-col"><strong className="tu-h">Plano de gastos</strong>
            <div className="tu-two"><span><small>Renda</small><b>{money(1600)}</b></span><span><small>Gastos sugeridos</small><b>{money(1360)}</b></span></div>
            <span><small>Dá para guardar</small><b className="good tu-big">{money(240)}</b></span>
          </div>
          <div className="tu-card tu-list">
            <div className="row-between"><strong className="tu-h">Quanto gastar</strong><Btn ghost t="todas">Usar todas como limite</Btn></div>
            {items.map(([c, v, r], i) => (
              <div key={c} className="tu-row"><Icon c={c} /><span className="tu-main"><b>{CATS[c].name}</b><small>{r}</small></span>
                <span className="tu-right"><b>{money(v)}</b>{s >= 4 || (s === 3 && !i) ? <small>é o seu limite</small> : <em data-t={i ? undefined : 'limite'}>usar como limite</em>}</span></div>
            ))}
          </div>
        </>
      )}
    </Screen>
  )
}

function AlertDemo({ s }: { s: number }) {
  const over = s === 2
  return (
    <Screen tab="Painel" y={s === 3 ? 150 : 0} modal={s < 3 && (
      <div key={String(over)} className={'tu-alert' + (over ? ' over' : '')}>
        <span>Saídas/Lazer</span><b>{over ? 'Passou R$ 22,00 do limite' : 'Já usou 88% do limite'}</b>
        <p>{over ? 'R$ 172,00 de R$ 150,00. Segure os gastos aqui até o fim do mês.' : 'R$ 132,00 de R$ 150,00. Vá com calma até o fim do mês.'}</p>
        <span className="tu-btn tu-ok" data-t="ok">OK, entendi</span>
      </div>
    )}><Rings over={s >= 2} /></Screen>
  )
}

function ReportDemo({ s }: { s: number }) {
  return (
    <Screen tab={s === 0 ? 'Painel' : 'Fechamento'} y={[0, 0, 140, 300, 0, 0][s]}>
      {s === 0 ? <><Month /><Kpis income={1600} spent={1082} /></> : (
        <>
          <div className="tu-card tu-col"><strong className="tu-h">Fechamento do mês</strong>
            <div className="tu-row"><Btn ghost t="csv">⬇ CSV</Btn><Btn ghost t="pdf">⬇ PDF</Btn><Btn t="fechar">Fechar mês</Btn></div>
            {s === 5 && <div className="notice ok small tu-pop">Mês fechado! O relatório ficou salvo no histórico.</div>}
          </div>
          <div className="tu-card tu-col"><strong className="tu-h">Ranking das categorias</strong>
            {(['contas', 'mercado', 'lazer', 'transporte'] as CatKey[]).map((k) => <div key={k}><div className="row-between small"><span>{CATS[k].name}</span><b>{money(CATS[k].total)}</b></div><div className="meter"><div style={{ width: `${(CATS[k].total / 620) * 100}%`, background: CATS[k].color }} /></div></div>)}
          </div>
          <div className="tu-card tu-col"><strong className="tu-h">Regra 50/30/20</strong>
            {([['Necessidades', 0.59, 0.5], ['Desejos', 0.08, 0.3], ['Poupança', 0.33, 0.2]] as const).map(([n, v, i]) => <div key={n}><div className="row-between small"><span>{n}</span><span><b>{pct(v)}</b> <small>/ {n === 'Poupança' ? 'mín.' : 'até'} {pct(i)}</small></span></div><div className="meter"><div style={{ width: pct(v), background: n === 'Necessidades' ? 'var(--warning)' : undefined }} /></div></div>)}
          </div>
          <div className="tu-card tu-col"><strong className="tu-h">Ideias para o próximo mês</strong>
            <div className="tu-row"><Lightbulb size={20} strokeWidth={1.5} /><span className="small">Reduza um pouco as saídas e guarde a diferença.</span></div>
          </div>
        </>
      )}
    </Screen>
  )
}

function GoalsDemo({ s }: { s: number }) {
  const saved = s >= 5 ? 200 : 50
  return (
    <Screen tab={s === 0 ? 'Painel' : 'Metas'} modal={
      s === 2 ? <Sheet title="Nova meta"><Field label="Nome da meta"><Typed>Viagem de férias</Typed></Field><Field label="Quanto quer juntar">R$ 1.000,00</Field><Field label="Já guardado">R$ 50,00</Field><Field label="Prazo (opcional)">Daqui a 5 meses</Field><Btn t="salvar">Salvar</Btn></Sheet>
      : s === 4 ? <Sheet title="Guardar em “Viagem de férias”"><Field label="Valor" on>R$ <Typed>150,00</Typed></Field><Btn t="guardar">Guardar</Btn></Sheet> : undefined
    }>
      {s === 0 ? <><Month /><Kpis income={1600} spent={1082} /></> : (
        <>
          <div className="row-between"><strong className="tu-h on-page">Metas de economia</strong><span className="tu-btn inv" data-t="nova">+ Nova meta</span></div>
          {s <= 2 ? <div className="tu-card tu-col tu-empty"><Target size={32} strokeWidth={1.25} /><b>Nenhuma meta ainda</b></div> : (
            <div className="tu-card tu-col"><b>Viagem de férias</b><span><b className="tu-big tu-pop" key={saved}>{money(saved)}</b> <small>de {money(1000)}</small></span>
              <div className="meter lg"><div style={{ width: `${saved / 10}%` }} /></div>
              <div className="row-between small"><span>{saved / 10}% concluído</span><small>guarde {money((1000 - saved) / 5)}/mês</small></div>
              <Btn ghost t="depositar">+ Guardar dinheiro</Btn></div>
          )}
        </>
      )}
    </Screen>
  )
}

function CategoriesDemo({ s }: { s: number }) {
  const list: CatKey[] = ['contas', 'mercado', 'lazer', 'transporte']
  return (
    <Screen tab={s === 0 ? 'Painel' : 'Perfil'} modal={(s === 2 || s === 3) && (
      <Sheet title="Nova categoria" y={s === 3 ? 60 : 0}>
        <Field label="Nome">{s === 2 ? <Typed>Pet</Typed> : 'Pet'}</Field>
        <div className="tu-field"><span>Ícone</span><div className="tu-row">{['🐶', '🎁', '📚', '🎮', '☕'].map((i, k) => <CategoryIcon key={i} icon={i} color={k ? '#8a8f98' : '#e24d8b'} size={40} />)}</div></div>
        <div className="tu-field"><span>Cor</span><div className="tu-colors">{PRESET_COLORS.slice(0, 8).map((c) => <i key={c} style={{ background: c }} className={c === '#e24d8b' ? 'on' : ''} />)}</div></div>
        <Field label="Limite mensal (opcional)" on={s === 3}>R$ {s === 3 ? <Typed>120,00</Typed> : <span className="muted">0,00</span>}</Field>
        <Btn t="salvar">Salvar</Btn>
      </Sheet>
    )}>
      {s === 0 ? <><Month /><Kpis income={1600} spent={1082} /></> : s === 5 ? (
        <>
          {[['Trocar email', 'Pede a senha e uma confirmação'], ['Trocar senha', 'Mínimo de 6 letras ou números'], ['Avisos por email', 'Só chegam se você marcar'], ['Instalar o Tino', 'Coloca o ícone na tela do celular'], ['Privacidade', 'Cada pessoa vê só os próprios dados']].map(([a, b]) => <div key={a} className="tu-card tu-main"><b>{a}</b><small>{b}</small></div>)}
        </>
      ) : (
        <div className="tu-card tu-list">
          <div className="row-between"><strong className="tu-h">Categorias</strong><Btn t="nova">+ Nova categoria</Btn></div>
          {list.map((k, i) => <div key={k} className="tu-row"><Icon c={k} /><span className="tu-main"><b>{CATS[k].name}</b><small>limite {money(CATS[k].limit)}</small></span><Pencil size={16} strokeWidth={1.5} data-t={i ? undefined : 'lapis'} /></div>)}
          {s === 4 && <div className="tu-row tu-pop"><CategoryIcon icon="🐶" color="#e24d8b" size={34} /><span className="tu-main"><b>Pet</b><small>limite {money(120)}</small></span><Pencil size={16} strokeWidth={1.5} /></div>}
        </div>
      )}
    </Screen>
  )
}

const HABITS = [['Anote na hora', 'Falar leva poucos segundos'], ['Olhe o Painel toda semana', 'Veja quanto ainda resta'], ['Guarde assim que receber', 'Coloque o valor em Metas'], ['Leia o Fechamento', 'Ajuste os limites do mês seguinte']]

const OLD: Page[] = [
  {
    title: 'Conheça o Tino',
    why: 'Quando você vê para onde o dinheiro vai, fica mais fácil decidir onde cortar.',
    steps: [
      { text: 'O Tino junta sua renda, seus gastos e suas metas em um só lugar.' },
      { text: 'Para navegar, toque nos nomes do alto. O Painel mostra o resumo do mês.', tap: 'tab-Painel' },
      { text: 'Gastos guarda cada compra. Plano sugere quanto gastar.', tap: 'tab-Gastos' },
      { text: 'Fechamento é o relatório do mês. Metas é o que você quer juntar.', tap: 'tab-Fechamento' },
      { text: 'O botão + Gasto está em todas as telas.', tap: 'fab' },
    ],
    view: (s) => s === 0 ? <div className="tu-screen tu-hello"><Logo size={110} /><b>Tino</b><span>Seu dinheiro organizado</span></div>
      : <Screen tab="Painel" flash={['', 'Painel', 'Gastos', 'Fechamento', 'fab'][s]}><Month /><Kpis income={1600} spent={1082} /></Screen>,
  },
  {
    title: 'Deixe com a sua cara',
    why: 'Um app do seu jeito dá mais vontade de abrir, e abrir sempre é o que mantém as contas em dia.',
    steps: [
      { text: 'Toque no símbolo do Tino para abrir o seu Perfil.', tap: 'logo' },
      { text: 'Escreva seu nome e, se quiser, coloque uma foto.', tap: 'foto' },
      { text: 'Escolha a cor do app. No + você encontra qualquer outra.', tap: 'cor' },
      { text: 'A cor muda na hora. Marque Modo escuro se preferir.', tap: 'escuro' },
      { text: 'Gostou? Toque em Salvar perfil.', tap: 'salvar' },
      { text: 'Pronto. Dá para mudar quando quiser.' },
      { text: 'Ou escolha um tema ilustrado.', tap: 'tema' },
    ],
    view: (s) => <ProfileDemo s={s} />,
  },
  {
    title: 'Adicione sua renda do mês',
    why: 'Com a renda certa, o Tino calcula quanto sobra e quanto dá para guardar.',
    steps: [
      { text: 'No Painel, toque em + Adicionar renda.', tap: 'renda' },
      { text: 'Escreva quanto você ganha por mês.' },
      { text: 'Toque em Salvar.', tap: 'salvar' },
      { text: 'Pronto! O próximo mês já começa com esse valor.' },
    ],
    view: (s) => (
      <Screen tab="Painel" modal={(s === 1 || s === 2) && <Sheet title="Renda do mês"><Field label="Fonte">Salário</Field><Field label="Valor" on={s === 1}>R$ {s === 1 ? <Typed>1.600,00</Typed> : '1.600,00'}</Field><Btn ghost>+ Outra fonte de renda</Btn><Btn t="salvar">Salvar</Btn></Sheet>}>
        <Month /><Kpis income={s === 3 ? 1600 : 0} link={s === 3 ? 'Editar renda' : '+ Adicionar renda'} />
      </Screen>
    ),
  },
  {
    title: 'Recebeu um valor a mais?',
    why: 'Anotar o extra evita que ele suma sem você perceber. Que tal guardar uma parte?',
    steps: [
      { text: 'Sua renda é R$ 1.600 e entraram mais R$ 150. Toque em Editar renda.', tap: 'renda' },
      { text: 'Escreva só o valor a mais: 150.' },
      { text: 'O Tino faz a soma. Toque em Salvar.', tap: 'salvar' },
      { text: 'Renda atualizada para R$ 1.750. O extra vale só para este mês.' },
      { text: 'Se o dinheiro entra todo mês, use + Outra fonte de renda.', tap: 'fonte' },
    ],
    view: (s) => (
      <Screen tab="Painel" modal={[1, 2, 4].includes(s) && (
        <Sheet title="Renda do mês" y={s === 4 ? 40 : 0}>
          <Field label="Recebeu um valor a mais?" on={s === 1}>R$ {s === 1 ? <Typed>150</Typed> : s === 2 ? '150' : <span className="muted">0,00</span>}</Field>
          {s === 2 && <div className="tu-sum tu-pop">R$ 1.600 + R$ 150 = <b>R$ 1.750</b></div>}
          <div className="tu-two"><div className="tu-input">Salário</div><div className="tu-input">R$ 1.600</div></div>
          <Btn ghost t="fonte">+ Outra fonte de renda</Btn><Btn t="salvar">Salvar</Btn>
        </Sheet>
      )}><Month /><Kpis income={s >= 3 ? 1750 : 1600} /></Screen>
    ),
  },
  {
    title: 'Registre um gasto',
    why: 'Os gastos pequenos são os que mais passam despercebidos. Anote todos, até o cafezinho.',
    steps: [
      { text: 'Toque em + Gasto, em qualquer tela.', tap: 'fab' },
      { text: 'Escreva o valor e toque em Categoria.', tap: 'categoria' },
      { text: 'Escolha uma categoria da lista.', tap: 'op-Mercado' },
      { text: 'A descrição é opcional, mas ajuda a lembrar depois.' },
      { text: 'Escolha o pagamento. No Crédito, dá para dividir em parcelas.', tap: 'pagamento' },
      { text: 'Aluguel ou assinatura? Marque Repetir todo mês. Depois, salve.', tap: 'salvar' },
      { text: 'O total gasto e o saldo mudam na hora.' },
    ],
    view: (s) => <ExpenseDemo s={s} />,
  },
  {
    title: 'Fale ou envie um arquivo',
    why: 'Quanto mais rápido for anotar, menos gastos você esquece.',
    steps: [
      { text: 'Está com pressa? Toque em Falar.', tap: 'modo-1' },
      { text: 'Toque no microfone.', tap: 'mic' },
      { text: 'Diga o valor, onde gastou e como pagou.' },
      { text: 'O Tino preenche tudo. Confira e salve.', tap: 'salvar' },
      { text: 'Em Arquivo, envie um print, uma foto ou o PDF da fatura.', tap: 'arquivo' },
      { text: 'Ele lista os gastos que achou. Confira, porque a leitura pode errar.' },
    ],
    view: (s) => <VoiceDemo s={s} />,
  },
  {
    title: 'Painel',
    why: 'Olhar o saldo antes de comprar evita gastar o que já está comprometido.',
    steps: [
      { text: 'Aqui você vê a renda, o total gasto, o saldo e quanto da renda já usou.' },
      { text: 'As setas mudam o mês.', tap: 'prev' },
      { text: 'Cada círculo é uma categoria. Ele enche conforme você gasta.' },
      { text: 'Toque em uma categoria para ver os gastos dela.', tap: 'ring-mercado' },
      { text: 'A lista já abre filtrada.' },
    ],
    view: (s) => s === 4 ? <Screen tab="Gastos"><Month /><ExpenseRows only="mercado" filter="Mercado" /></Screen>
      : <Screen tab="Painel" y={s >= 2 ? 218 : 0}><Month /><Kpis income={1600} spent={1082} /><Rings /></Screen>,
  },
  {
    title: 'Gastos',
    why: 'Rever a lista uma vez por semana mostra compras repetidas e assinaturas esquecidas.',
    steps: [
      { text: 'Toque em Gastos para ver tudo o que você anotou no mês.', tap: 'tab-Gastos' },
      { text: 'Procure pelo nome na busca.', tap: 'busca' },
      { text: 'Ou escolha uma categoria para filtrar.', tap: 'filtro' },
      { text: 'O lápis corrige um gasto.', tap: 'lapis' },
      { text: 'A lixeira apaga. O Tino sempre pergunta antes.', tap: 'lixeira' },
    ],
    view: (s) => s === 0 ? <Screen tab="Painel"><Month /><Kpis income={1600} spent={1082} /></Screen>
      : <Screen tab="Gastos"><Month /><ExpenseRows q={s === 2 ? 'Pizza' : undefined} search={s === 2 ? <Typed>Pizza</Typed> : undefined} only={s >= 3 ? 'mercado' : undefined} filter={s >= 3 ? 'Mercado' : undefined} /></Screen>,
  },
  {
    title: 'Plano',
    why: 'Com um valor definido para cada categoria, você separa o que vai guardar antes de gastar.',
    steps: [
      { text: 'Toque em Plano para ver quanto gastar em cada categoria.', tap: 'tab-Plano' },
      { text: 'No alto aparece quanto dá para guardar neste mês.' },
      { text: 'Gostou de uma sugestão? Toque em usar como limite.', tap: 'limite' },
      { text: 'Ou aceite todas de uma vez.', tap: 'todas' },
      { text: 'Pronto: agora o Tino acompanha esses limites.' },
    ],
    view: (s) => <PlanDemo s={s} />,
  },
  {
    title: 'Avisos de limite',
    why: 'O aviso chega antes de o dinheiro acabar, quando ainda dá tempo de segurar.',
    steps: [
      { text: 'Ao chegar em 80% do limite, o Tino avisa.' },
      { text: 'O aviso só sai quando você toca em OK, entendi.', tap: 'ok' },
      { text: 'Se passar do limite, ele avisa de novo.', tap: 'ok' },
      { text: 'No Painel, a categoria fica marcada.' },
    ],
    view: (s) => <AlertDemo s={s} />,
  },
  {
    title: 'Fechamento',
    why: 'Comparar os meses mostra o que funcionou e onde dá para economizar no próximo.',
    steps: [
      { text: 'Toque em Fechamento para ver o relatório do mês.', tap: 'tab-Fechamento' },
      { text: 'CSV abre em planilha. PDF serve para guardar ou imprimir.', tap: 'csv' },
      { text: 'O ranking mostra onde você mais gastou.' },
      { text: 'A regra 50/30/20 compara: necessidades, desejos e o que você guarda.' },
      { text: 'No fim do mês, toque em Fechar mês.', tap: 'fechar' },
      { text: 'Se esquecer, o Tino fecha sozinho quando o mês vira.' },
    ],
    view: (s) => <ReportDemo s={s} />,
  },
  {
    title: 'Metas',
    why: 'Guardar um pouco por mês, com um objetivo, é mais fácil do que esperar sobrar.',
    steps: [
      { text: 'Toque em Metas para juntar dinheiro para algo.', tap: 'tab-Metas' },
      { text: 'Toque em + Nova meta.', tap: 'nova' },
      { text: 'Dê um nome, o valor e, se quiser, um prazo. Depois, salve.', tap: 'salvar' },
      { text: 'Com prazo, o Tino mostra quanto guardar por mês. Guardou? Toque no botão.', tap: 'depositar' },
      { text: 'Escreva o valor guardado.', tap: 'guardar' },
      { text: 'A barra enche até você chegar lá. O Tino só anota: o dinheiro continua com você.' },
    ],
    view: (s) => <GoalsDemo s={s} />,
  },
  {
    title: 'Categorias e Perfil',
    why: 'Categorias com o seu jeito de gastar deixam os números mais claros.',
    steps: [
      { text: 'As categorias ficam no Perfil. Toque no símbolo do Tino.', tap: 'logo' },
      { text: 'Toque em + Nova categoria.', tap: 'nova' },
      { text: 'Escolha o nome, o ícone e a cor.' },
      { text: 'Coloque um limite mensal para receber avisos. Depois, salve.', tap: 'salvar' },
      { text: 'O lápis muda o nome, a cor ou o limite de qualquer categoria.', tap: 'lapis' },
      { text: 'No Perfil você também troca email e senha e instala o app.' },
    ],
    view: (s) => <CategoriesDemo s={s} />,
  },
  {
    title: 'Faça seu dinheiro render mais',
    why: 'Comece pequeno. O hábito de anotar vale mais do que acertar tudo no primeiro mês.',
    steps: HABITS.map(([a, b]) => ({ text: `${a}. ${b}.` })),
    view: (s) => (
      <div className="tu-screen tu-habits"><strong className="tu-h on-page">Sua rotina com o Tino</strong>
        {HABITS.map(([a, b], i) => <div key={a} className={'tu-card tu-row' + (i <= s ? ' in' : '')}><span className="tu-num">{i < s ? <Check size={16} strokeWidth={3} /> : i + 1}</span><span className="tu-main"><b>{a}</b><small>{b}</small></span></div>)}
      </div>
    ),
  },
]

/** Builds a page from steps of the longer demos: [demo, its step, new text]. */
function lesson(title: string, why: string, picks: [number, number, string][]): Page {
  return {
    title, why,
    steps: picks.map(([p, i, text]) => ({ text, tap: OLD[p].steps[i]?.tap })),
    view: (s) => { const [p, i] = picks[s]; return OLD[p].view(i) },
  }
}

// positions of the long demos in OLD
const PERFIL = 1, GASTO = 4, VOZ = 5, LISTA = 7, PLANO = 8, AVISO = 9, FECHA = 10, METAS = 11, CATS_ = 12, DICAS = 13

export const PAGES: Page[] = [
  lesson('Seu perfil', 'Um app do seu jeito dá vontade de abrir todo dia.', [
    [PERFIL, 0, 'Toque no símbolo do Tino.'],
    [PERFIL, 2, 'Escolha uma cor...'],
    [PERFIL, 6, '...ou um tema ilustrado.'],
    [PERFIL, 4, 'Salve. Muda na hora.'],
    [CATS_, 1, 'Aqui você cria categorias.'],
    [CATS_, 3, 'Dê um limite e receba avisos.'],
  ]),
  lesson('Gastos', 'Anote até o cafezinho: os gastos pequenos são os que somem.', [
    [GASTO, 0, 'Toque em + Gasto.'],
    [GASTO, 1, 'Valor e categoria.'],
    [GASTO, 5, 'Salve. Pronto!'],
    [VOZ, 0, 'Com pressa? Fale o gasto.'],
    [VOZ, 4, 'Ou envie o print da fatura.'],
    [LISTA, 0, 'Em Gastos fica tudo do mês.'],
    [LISTA, 3, 'O lápis corrige um gasto.'],
  ]),
  lesson('Plano e limites', 'Com um limite por categoria, você guarda antes de gastar.', [
    [PLANO, 0, 'O Plano sugere quanto gastar.'],
    [PLANO, 2, 'Use a sugestão como limite.'],
    [AVISO, 1, 'Perto do limite, o Tino avisa.'],
  ]),
  lesson('Fechamento', 'Comparar os meses mostra onde economizar.', [
    [FECHA, 0, 'O resumo do seu mês.'],
    [FECHA, 2, 'Veja onde mais gastou.'],
    [FECHA, 4, 'No fim do mês, feche.'],
  ]),
  lesson('Metas', 'Guardar com um objetivo é mais fácil.', [
    [METAS, 0, 'Junte dinheiro para algo.'],
    [METAS, 2, 'Nome, valor e prazo.'],
    [METAS, 3, 'Guardou? Anote aqui.'],
  ]),
  { ...OLD[DICAS], title: 'Dicas para render mais', why: 'Comece pequeno. O hábito vale mais que a perfeição.' },
]
