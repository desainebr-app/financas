import { buildReport, type ReportData, type Tip } from './insights'
import { buildPlan, type Plan } from './plan'
import { addMonths, currentMonth, endOf, getStartDay, money, monthKey, monthLabel, pct, rangeLabel, round2, startOf, today } from './format'
import type { Expense, Goal } from './supabase'
import type { MonthData } from './data'
import { norm } from './voice'

/** Everything the assistant knows about the person: only numbers already on their screen. */
export type Facts = { ym: string; daysLeft: number; now: ReportData; last: ReportData; plan: Plan; goals: Goal[]; history: Expense[] }

export function buildFacts(data: MonthData, goals: Goal[]): Facts {
  const ym = currentMonth()
  const prev = addMonths(ym, -1)
  const income = data.incomes.reduce((t, i) => t + i.amount, 0)
  return {
    ym,
    daysLeft: Math.round((Date.parse(endOf(ym)) - Date.parse(today())) / 864e5) + 1,
    now: buildReport(ym, data.categories, data.incomes, data.history),
    last: buildReport(prev, data.categories, data.incomeHistory.filter((i) => monthKey(i.month) === prev), data.history),
    plan: buildPlan(ym, income, data.categories, data.history),
    goals,
    history: data.history,
  }
}

/** What needs attention now, then what last month taught. A running month never gets a "you saved" message. */
export function ideasFor(f: Facts): Tip[] {
  const now = f.now.tips.filter((t) => t.tone === 'alerta')
  const month = monthLabel(f.last.month).split(' ')[0].toLowerCase()
  // tips about the month that ended say so
  const last = f.last.total > 0 && f.last.income > 0
    ? f.last.tips.map((t) => (t.tone === 'dica' ? t : { ...t, title: `${t.title} em ${month}`, text: t.text.replace(' antes de começar o próximo mês', '').replace('No próximo mês, defina', 'Defina') }))
    : f.now.tips.filter((t) => t.tone === 'dica')
  // the "set money aside" idea needs an income, and repeats the report's own tip when there is one
  const plan = f.plan.ideas.filter((t) => !t.startsWith('Assim que receber') || (f.now.income > 0 && !last.some((l) => l.title.startsWith('Guarde'))))
  const seen = new Set<string>()
  return [...now, ...last, ...plan.map((text): Tip => ({ tone: 'dica', title: '', text }))].filter((t) => {
    const key = t.title || t.text
    return !seen.has(key) && seen.add(key)
  })
}

const round5 = (v: number) => Math.max(5, Math.round(v / 5) * 5)

export type TopicId = 'guardar' | 'regra' | 'cortar' | 'reserva' | 'dividas' | 'cartao'
export type GoTab = 'painel' | 'plano' | 'metas' | 'perfil'
export type TopicPlan = { intro: string; steps: { title: string; text: string }[]; rule?: boolean; go: { tab: GoTab; label: string } }

export const TOPICS: { id: TopicId; title: string }[] = [
  { id: 'guardar', title: 'Como começar a guardar mais dinheiro?' },
  { id: 'regra', title: 'O que é a regra 50/30/20?' },
  { id: 'cortar', title: 'Onde posso cortar gastos?' },
  { id: 'reserva', title: 'Como montar uma reserva de emergência?' },
  { id: 'dividas', title: 'Como sair das dívidas?' },
  { id: 'cartao', title: 'Como controlar o cartão de crédito?' },
]

/** Usual month: the average of finished months, or this month when there is no history yet. */
const usual = (f: Facts) => f.now.avg3Total || f.now.total

/** What is usually spent on needs in a month. */
function needs(f: Facts) {
  const past = f.plan.items.filter((i) => i.bucket === 'necessidade').reduce((t, i) => t + i.recent, 0)
  return round2(past || f.now.stats.filter((s) => s.bucket === 'necessidade').reduce((t, s) => t + s.total, 0))
}

/** The wants that weigh the most, by the usual month. */
function wants(f: Facts) {
  const past = f.plan.items.filter((i) => i.bucket === 'desejo').map((i) => ({ name: i.name, value: i.recent, cut: Math.max(0, i.recent - i.suggested) }))
  const list = past.some((w) => w.value > 0) ? past : f.now.stats.filter((s) => s.bucket === 'desejo').map((s) => ({ name: s.name, value: s.total, cut: s.total * 0.15 }))
  return list.filter((w) => w.value > 0).sort((a, b) => b.value - a.value)
}

/** How much to set aside to begin with: small when the month closes tight, up to 20% when there is room. */
function firstStep(f: Facts) {
  const income = f.now.income
  const room = income ? 1 - usual(f) / income : 0
  return { value: round5(income * (room >= 0.2 ? 0.2 : room >= 0.1 ? 0.1 : 0.05)), rate: room >= 0.2 ? 0.2 : room >= 0.1 ? 0.1 : 0.05 }
}

export function topicPlan(id: TopicId, f: Facts): TopicPlan {
  const income = f.now.income
  const w = wants(f)
  const top = w[0]
  const first = firstStep(f)
  const noIncome = 'Cadastre sua renda no Painel e eu calculo os valores para você.'

  if (id === 'guardar') {
    return {
      intro: income ? `Com renda de ${money(income)}, ${first.rate < 0.2 ? `comece com ${money(first.value)} por mês e vá aumentando` : `dá para guardar ${money(first.value)} por mês`}.` : noIncome,
      rule: true,
      steps: [
        { title: 'Guarde no dia em que receber', text: income ? `Separe ${money(first.value)} (${pct(first.rate)} da renda) antes de gastar.` : 'Separe de 5% a 10% da renda antes de gastar.' },
        top ? { title: `Reduza ${top.name}`, text: `Você gasta cerca de ${money(top.value)} por mês. Cortar ${money(round5(top.cut))} já ajuda.` } : { title: 'Escolha um gasto para reduzir', text: 'Registre seus gastos por um mês e eu mostro qual pesa mais.' },
        { title: 'Dê um nome ao dinheiro', text: 'Crie uma meta com valor e prazo. Guardar com objetivo é mais fácil.' },
        ...(first.rate < 0.2 ? [{ title: 'Aumente aos poucos', text: `A cada dois meses, guarde mais um pouco até chegar a 20%${income ? ` (${money(income * 0.2)})` : ''}.` }] : []),
      ],
      go: { tab: 'metas', label: 'Criar uma meta' },
    }
  }
  if (id === 'regra') {
    const over = income ? [['necessidades', f.now.split.necessidades, 0.5], ['desejos', f.now.split.desejos, 0.3]].filter(([, v, max]) => (v as number) > (max as number)).map(([n]) => n) : []
    return {
      intro: 'Você divide a renda em três partes: 50% para necessidades, 30% para desejos e 20% para guardar.',
      rule: true,
      steps: [
        { title: 'Necessidades: até 50%', text: `Moradia, mercado, transporte, saúde e contas.${income ? ` Para você, até ${money(income * 0.5)}.` : ''}` },
        { title: 'Desejos: até 30%', text: `Lazer, roupas, delivery e assinaturas.${income ? ` Para você, até ${money(income * 0.3)}.` : ''}` },
        { title: 'Guardar: pelo menos 20%', text: `Reserva, metas e pagamento de dívidas.${income ? ` Para você, ${money(income * 0.2)}.` : ''}` },
        { title: over.length ? `Este mês, atenção com ${over.join(' e ')}` : 'Use como referência', text: over.length ? 'Você já passou da parte ideal. Segure esses gastos até o mês virar.' : 'Se o aluguel ou as contas pesam mais, ajuste as partes. O importante é guardar um pouco sempre.' },
      ],
      go: { tab: 'plano', label: 'Ver meu plano' },
    }
  }
  if (id === 'cortar') {
    const cuts = w.filter((x) => x.cut >= 5).slice(0, 3)
    const sum = cuts.reduce((t, x) => t + x.cut, 0)
    return {
      intro: cuts.length ? `Dá para liberar cerca de ${money(round5(sum))} por mês mexendo só nos desejos.` : 'Ainda não tenho gastos suficientes para apontar cortes. Enquanto isso, comece por aqui.',
      steps: [
        ...cuts.map((x) => ({ title: `${x.name}: menos ${money(round5(x.cut))}`, text: `Você gasta cerca de ${money(x.value)} por mês. Tente ficar em ${money(Math.max(0, x.value - round5(x.cut)))}.` })),
        { title: 'Cancele o que não usa', text: 'Olhe as assinaturas do cartão e corte as que você não abriu no último mês.' },
        { title: 'Espere 24 horas', text: 'Se não é necessidade, deixe para decidir amanhã.' },
      ],
      go: { tab: 'plano', label: 'Definir limites' },
    }
  }
  if (id === 'reserva') {
    const n = needs(f)
    const months = n && income ? Math.ceil(n / first.value) : 0
    return {
      intro: n ? `Suas necessidades custam cerca de ${money(n)} por mês. A reserva cobre isso se a renda faltar.` : 'A reserva paga suas contas se a renda faltar. Registre seus gastos e eu calculo o valor.',
      steps: [
        { title: 'Primeiro alvo: 1 mês', text: n ? `Junte ${money(n)}.${months ? ` Guardando ${money(first.value)} por mês, leva cerca de ${months} ${months === 1 ? 'mês' : 'meses'}.` : ''}` : 'Junte o valor de um mês de contas.' },
        { title: 'Depois, de 3 a 6 meses', text: n ? `De ${money(n * 3)} a ${money(n * 6)}. Se sua renda varia, mire no maior.` : 'Se sua renda varia, mire em 6 meses.' },
        { title: 'Deixe fácil de sacar', text: 'Procure um lugar seguro, que dê para usar no mesmo dia, separado da conta do dia a dia.' },
        { title: 'Use só em emergência', text: 'Usou? Volte a completar no mês seguinte.' },
      ],
      go: { tab: 'metas', label: 'Criar a meta da reserva' },
    }
  }
  if (id === 'dividas') {
    return {
      intro: 'Liste tudo, pare de aumentar a dívida e ataque primeiro a que cobra mais juros.',
      steps: [
        { title: 'Anote cada dívida', text: 'Valor total, parcela e juros por mês. Cartão e cheque especial costumam ser os mais caros.' },
        { title: 'Pague o mínimo de todas e mais na mais cara', text: income ? `Se der, use ${money(first.value)} por mês a mais na que tem o maior juro.` : 'Todo valor extra vai para a que tem o maior juro.' },
        { title: 'Negocie', text: 'Peça desconto para quitar ou troque por uma dívida com juro menor. Compare o total que vai pagar, não só a parcela.' },
        top ? { title: `Ganhe fôlego em ${top.name}`, text: `Reduzir ${money(round5(top.cut))} por mês acelera o pagamento.` } : { title: 'Não faça dívida nova', text: 'Guarde o cartão até quitar a mais cara.' },
      ],
      go: { tab: 'plano', label: 'Ver onde sobra' },
    }
  }
  return {
    intro: 'O cartão é um jeito de pagar, não uma renda a mais. Trate a fatura como gasto do mês.',
    steps: [
      { title: 'Defina um teto', text: income ? `Uma boa referência é até 30% da renda: ${money(income * 0.3)}.` : 'Uma boa referência é até 30% da renda.' },
      { title: 'Registre na hora da compra', text: 'Marque "Crédito" ao anotar, sem esperar a fatura chegar.' },
      { title: 'Cuidado com parcelas', text: 'Some todas as parcelas antes de fazer outra. Elas já ocupam os próximos meses.' },
      { title: 'Pague a fatura inteira', text: 'O pagamento mínimo deixa o resto rendendo juros altos.' },
    ],
    go: { tab: 'perfil', label: 'Criar limite na categoria' },
  }
}

export type Reply = { text: string; topic?: TopicId }

const topicOf = (q: string): TopicId | undefined =>
  /50.{0,3}30|regra/.test(q) ? 'regra'
  : /divida|devendo|emprestimo|nome sujo|juros/.test(q) ? 'dividas'
  : /reserva|emergencia/.test(q) ? 'reserva'
  : /cortar|corto|reduzir|gastar menos|diminuir/.test(q) ? 'cortar'
  : /guardar|poupar|economizar|juntar|sobrar mais/.test(q) ? 'guardar'
  : /cartao|fatura/.test(q) ? 'cartao'
  : undefined

/** Money written in the question: "R$ 1.200,50", "300 reais", "2 mil". */
function amountIn(q: string): number {
  const parts = q.match(/(\d+)\s*(?:x|vezes|parcelas)\s*(?:de)?\s*(.*)/)
  if (parts && /^(?:r\$\s*)?\d/.test(parts[2])) return Number(parts[1]) * amountIn(parts[2])
  const m = q.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?\s*(mil\b)?/)
  if (!m) return 0
  return (Number(m[1].replace(/\./g, '')) + (m[2] ? Number(m[2].padEnd(2, '0')) / 100 : 0)) * (m[3] ? 1000 : 1)
}

const untilEnd = () => (getStartDay() > 1 ? `até o dia ${getStartDay()}, quando você recebe` : 'até o fim do mês')

const daysAgo = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Spending in a stretch of time other than this month. `null` when the app does not keep that far back. */
function periodIn(q: string, ym: string): { label: string; from: string; to: string } | null | undefined {
  const t = today()
  if (/\bhoje\b/.test(q)) return { label: 'Hoje', from: t, to: t }
  if (/\bontem\b/.test(q)) return { label: 'Ontem', from: daysAgo(1), to: daysAgo(1) }
  if (/semana/.test(q)) return { label: 'Nos últimos 7 dias', from: daysAgo(6), to: t }
  if (/mes passado|ultimo mes|mes anterior/.test(q)) {
    const p = addMonths(ym, -1)
    return { label: getStartDay() > 1 ? `De ${rangeLabel(p)}` : `Em ${monthLabel(p).toLowerCase()}`, from: startOf(p), to: endOf(p) }
  }
  const names = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
  for (let n = 0; n <= 5; n++) {
    const m = addMonths(monthKey(t), -n)
    if (`${m}-01` < startOf(addMonths(ym, -5))) continue // only part of that month is loaded
    const year = q.match(/\b20\d\d\b/)?.[0]
    if (new RegExp(`\\b${names[Number(m.slice(5)) - 1]}\\b`).test(q) && (!year || m.startsWith(year))) return { label: `Em ${monthLabel(m).toLowerCase()}`, from: `${m}-01`, to: `${m}-31` }
  }
  if (new RegExp(`\\b(ano|anos|20\\d\\d|anteontem|quinzena|${names.join('|')})\\b`).test(q)) return null
  return undefined
}

/** Answers from the person's own numbers, on the device. Returns null when the question is about something else. */
export function answerFromNumbers(question: string, f: Facts): Reply | null {
  const q = norm(question)
  const { now } = f
  const saveGoal = now.income * 0.2
  const words = (s: string) => norm(s).split(/[^a-z0-9]+/).filter((w) => w.length > 3)
  const cat = now.stats.find((s) => words(s.name).some((w) => new RegExp(`\\b${w.replace(/s$/, '')}`).test(q)))
  const topic = topicOf(q)

  if (/^(oi|ola|bom dia|boa tarde|boa noite|e ai)\b.{0,12}$/.test(q)) return { text: 'Oi! Pergunte sobre seus gastos, sua renda ou suas metas. Por exemplo: "Quanto ainda posso gastar?"' }

  const price = amountIn(q.replace(/50\D{0,3}30\D{0,3}20/g, ''))
  if (price && /comprar|compra|gastar|cabe|pagar|posso/.test(q)) {
    if (!now.income) return { text: 'Cadastre sua renda no Painel e eu digo se cabe no mês.' }
    const left = round2(now.balance - price)
    if (left < 0) return { text: `Não cabe neste mês. Você tem ${money(Math.max(0, now.balance))} de saldo e faltariam ${money(-left)}. Que tal criar uma meta para essa compra?` }
    return left >= saveGoal
      ? { text: `Cabe. Depois dela sobram ${money(left)}, e você ainda consegue guardar ${money(saveGoal)} (20% da renda). Confira antes se falta alguma conta do mês.` }
      : { text: `Cabe, mas aperta. Depois dela sobram ${money(left)}, menos que os ${money(saveGoal)} que seriam ideais para guardar. Se puder, espere o próximo mês.` }
  }

  if (/gast|paguei|compar/.test(q) && !/gastar/.test(q)) {
    const p = periodIn(q, f.ym)
    if (p === null) return { text: 'Aqui no chat eu olho os últimos 6 meses. Pergunte por um deles, como "quanto gastei mês passado?"' }
    const credit = /cartao|credito|fatura/.test(q)
    if (p || credit) {
      const { label, from, to } = p ?? { label: 'Este mês', from: startOf(f.ym), to: endOf(f.ym) }
      const list = f.history.filter((e) => e.spent_on >= from && e.spent_on <= to && (!cat || e.category_id === cat.id) && (!credit || e.payment_method === 'credito'))
      const total = round2(list.reduce((t, e) => t + e.amount, 0))
      const what = `${cat ? ` em ${cat.name}` : ''}${credit ? ' no crédito' : ''}`
      if (!total) return { text: `${label}, não há gastos registrados${what}.` }
      return { text: `${label}, você gastou ${money(total)}${what}, em ${list.length} ${list.length === 1 ? 'lançamento' : 'lançamentos'}.${/compar/.test(q) && !cat && !credit ? ` Neste mês, até agora, ${money(now.total)}.` : ''}` }
    }
  }

  if (cat && !(topic && topic !== 'cortar' && topic !== 'cartao')) {
    const s = cat
    if (!s.total) return { text: `Você ainda não registrou gastos em ${s.name} este mês.${s.avg3 ? ` Sua média é ${money(s.avg3)}.` : ''}` }
    const parts = [`Em ${s.name}, você gastou ${money(s.total)} este mês, em ${s.count} ${s.count === 1 ? 'lançamento' : 'lançamentos'}.`]
    if (s.limit) parts.push(s.total > s.limit ? `Passou ${money(s.total - s.limit)} do limite de ${money(s.limit)}.` : `Ainda dá para gastar ${money(s.limit - s.total)} até o limite.`)
    if (s.avg3) parts.push(`Sua média é ${money(s.avg3)} por mês.`)
    return { text: parts.join(' ') }
  }

  if (topic) {
    return { text: topicPlan(topic, f).intro, topic }
  }

  if (/meta|objetivo|viagem/.test(q)) {
    if (!f.goals.length) return { text: 'Você ainda não tem metas. Crie uma na aba Metas, com valor e prazo, e eu acompanho.' }
    return { text: f.goals.map((g) => `${g.name}: ${money(g.saved)} de ${money(g.target)} (${pct(g.target ? g.saved / g.target : 0)}). ${g.saved >= g.target ? 'Meta alcançada!' : `Faltam ${money(g.target - g.saved)}.`}`).join('\n') }
  }

  if (/onde|no que|em que|qual categoria|mais gast|gast\w* mais|maior(es)? gasto/.test(q) && /gast|dinheiro|pesa/.test(q)) {
    const top = now.stats.filter((s) => s.total > 0).slice(0, 3)
    if (!top.length) return { text: 'Você ainda não registrou gastos este mês.' }
    return { text: `Este mês, o que mais pesou:\n${top.map((s, i) => `${i + 1}. ${s.name}: ${money(s.total)}${now.total ? ` (${pct(s.total / now.total)} dos gastos)` : ''}`).join('\n')}` }
  }

  if (/posso gastar|ainda posso|sobr|saldo|resta|quanto tenho|disponivel/.test(q)) {
    if (!now.income) return { text: 'Cadastre sua renda no Painel e eu calculo quanto ainda dá para gastar.' }
    if (now.balance <= 0) return { text: `Este mês os gastos já passaram da renda em ${money(-now.balance)}. Até virar o mês, fique só no essencial.` }
    const free = Math.max(0, now.balance - saveGoal)
    return {
      text: free
        ? `Seu saldo é ${money(now.balance)}. Guardando ${money(saveGoal)} (20% da renda), sobram ${money(free)} para gastar, cerca de ${money(free / f.daysLeft)} por dia ${untilEnd()}. Desconte as contas que ainda vão chegar.`
        : `Seu saldo é ${money(now.balance)}, menos que os ${money(saveGoal)} ideais para guardar. Tente segurar os gastos ${untilEnd()}.`,
    }
  }

  if (/renda|salario|quanto (eu )?ganho/.test(q)) return { text: now.income ? `Sua renda registrada neste mês é ${money(now.income)}.` : 'Você ainda não cadastrou a renda deste mês. Ela fica no Painel.' }
  if (/quanto.*gast|total|gastos do mes|como (estou|esta|vai)|resumo/.test(q)) {
    return { text: `Este mês você gastou ${money(now.total)}${now.income ? ` de ${money(now.income)} de renda (${pct(now.total / now.income)}). Saldo: ${money(now.balance)}` : ''}.` }
  }
  return null
}

export const DONT_KNOW = 'Essa eu ainda não sei responder. Posso falar dos seus gastos, saldo, renda e metas, ou dizer se uma compra cabe no mês. Tente: "Posso comprar algo de R$ 200?"'

/** Turned on once the `tino` function is deployed with its key (see supabase/functions/tino). */
export const AI_ON = false

export type Msg = { from: 'eu' | 'tino'; text: string; topic?: TopicId }

/** The short summary that goes along with a question to the AI: totals only, no name, email or single purchases. */
export function summaryForAI(f: Facts) {
  return {
    mes: f.ym,
    dias_restantes: f.daysLeft,
    renda: f.now.income,
    gasto: f.now.total,
    saldo: f.now.balance,
    media_3_meses: f.now.avg3Total,
    mes_anterior: { renda: f.last.income, gasto: f.last.total },
    categorias: f.now.stats.filter((s) => s.total || s.avg3 || s.limit).slice(0, 25).map((s) => ({ nome: s.name.slice(0, 40), tipo: s.bucket, gasto: s.total, limite: s.limit, media: s.avg3 })),
    metas: f.goals.slice(0, 10).map((g) => ({ nome: g.name.slice(0, 40), alvo: g.target, guardado: g.saved, prazo: g.deadline })),
  }
}

/** Asks the AI; if it cannot answer (offline, daily limit), falls back to the numbers on the device. */
export async function askTino(question: string, history: Msg[], f: Facts): Promise<Reply> {
  const local = answerFromNumbers(question, f)
  if (!AI_ON) return local ?? { text: DONT_KNOW }
  const { supabase } = await import('./supabase')
  const { data, error } = await supabase.functions.invoke('tino', {
    body: { pergunta: question, conversa: history.slice(-6).map((m) => ({ de: m.from, texto: m.text.slice(0, 1500) })), resumo: summaryForAI(f) },
  })
  if (!error && typeof data?.resposta === 'string') return { text: data.resposta, topic: topicOf(norm(question)) }
  if (data?.motivo === 'limite') return { text: 'Você já usou as perguntas de hoje. Amanhã tem mais. ' + (local?.text ?? '') }
  return local ?? { text: 'Não consegui responder agora. Tente de novo daqui a pouco.' }
}
