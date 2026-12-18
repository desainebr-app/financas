import type { Category, Expense } from './supabase'
import { addMonths, money, monthOf } from './format'

export type PlanItem = {
  id: string
  name: string
  icon: string
  color: string
  kind: Category['kind']
  bucket: Category['bucket']
  /** average of the last 3 months that had spending */
  recent: number
  /** typical number of purchases per month */
  perMonth: number
  suggested: number
  /** how often / in which chunks to spend it */
  rhythm: string
  why: string
  limit: number | null
}

export type Plan = {
  income: number
  items: PlanItem[]
  totalSuggested: number
  saving: number
  savingRate: number
  ideas: string[]
}

const round10 = (v: number) => Math.max(0, Math.round(v / 10) * 10)
const QUARTERLY = /roupa|cal[çc]ado|acess[óo]rio|eletr[ôo]nico|beleza|presente|sapato|t[êe]nis/i

/**
 * Suggests how much to spend per category next month: fixed bills keep their
 * usual value, needs are trimmed slightly, and wants are cut so they fit in 30%
 * of income. Each suggestion comes with a rhythm (per week, per month, every 3 months).
 */
export function buildPlan(ym: string, income: number, categories: Category[], history: Expense[]): Plan {
  const months = [1, 2, 3].map((n) => addMonths(ym, -n))
  const base = categories.map((c) => {
    const mine = history.filter((e) => e.category_id === c.id)
    const totals = months.map((m) => mine.filter((e) => monthOf(e.spent_on) === m).reduce((s, e) => s + e.amount, 0))
    const counts = months.map((m) => mine.filter((e) => monthOf(e.spent_on) === m).length)
    const withData = totals.filter((t) => t > 0).length
    // only finished months count, so the current month never sets its own target
    const recent = withData ? totals.reduce((a, b) => a + b, 0) / withData : 0
    const perMonth = withData ? counts.reduce((a, b) => a + b, 0) / withData : 0
    return { c, recent, perMonth }
  })

  const wantsRecent = base.filter((b) => b.c.bucket === 'desejo').reduce((s, b) => s + b.recent, 0)
  const wantsBudget = income * 0.3
  // wants are cut at least 15%, more if they do not fit in 30% of income
  const wantsFactor = wantsRecent > 0 ? Math.min(0.85, wantsBudget / wantsRecent) : 0.85

  const items: PlanItem[] = base.map(({ c, recent, perMonth }) => {
    let suggested: number
    let why: string
    if (recent === 0) {
      suggested = c.monthly_limit ?? 0
      why = c.monthly_limit ? 'Sem histórico: usando o limite que você definiu.' : 'Ainda sem histórico. Depois de um mês registrando gastos aparece a sugestão.'
    } else if (c.kind === 'fixo') {
      suggested = round10(recent)
      why = 'Conta fixa: mantém o valor de sempre.'
    } else if (c.bucket === 'necessidade') {
      suggested = round10(recent * 0.95)
      why = 'Necessidade: dá para economizar uns 5% comparando preços.'
    } else {
      suggested = round10(recent * wantsFactor)
      why = wantsFactor < 0.85 ? 'Desejo: reduzido para os desejos caberem em 30% da renda.' : 'Desejo: 15% a menos que a sua média.'
    }

    let rhythm: string
    if (!suggested) rhythm = '—'
    else if (c.kind === 'fixo') rhythm = '1x por mês'
    else if (QUARTERLY.test(c.name) || (c.bucket === 'desejo' && perMonth <= 1.5 && recent >= 100)) rhythm = `a cada 3 meses: até ${money(suggested * 3)} (guarde ${money(suggested)}/mês)`
    else if (perMonth >= 3) rhythm = `por semana: até ${money(Math.floor(suggested / 4.3))}`
    else rhythm = `no mês: até ${money(suggested)}`

    return { id: c.id, name: c.name, icon: c.icon, color: c.color, kind: c.kind, bucket: c.bucket, recent, perMonth, suggested, rhythm, why, limit: c.monthly_limit }
  })

  const totalSuggested = items.reduce((s, i) => s + i.suggested, 0)
  const saving = Math.max(0, income - totalSuggested)

  const ideas: string[] = [
    `Assim que receber, transfira ${money(Math.max(saving, income * 0.1))} para outra conta ou para uma meta. O que fica na conta corrente costuma ser gasto.`,
    'Regra das 24 horas: viu algo que não é necessidade? Espere um dia antes de comprar. Metade das vontades passa.',
    'Para categorias semanais (mercado, lazer), separe o valor da semana e pare quando ele acabar.',
  ]
  const subs = categories.find((c) => /cart[ãa]o|assinatura/i.test(c.name))
  if (subs) ideas.push('Revise as assinaturas no cartão: cancele as que você não usou no último mês.')
  const small = items.find((i) => i.perMonth >= 6 && i.recent / i.perMonth < 30)
  if (small) ideas.push(`Em ${small.name} são muitas compras pequenas: levar de casa ou definir dias certos para comprar ajuda muito.`)
  if (income && saving / income < 0.2) ideas.push('Mesmo seguindo o plano, você guarda menos de 20% da renda. Vale buscar renda extra ou rever as contas fixas (plano de celular, internet, transporte).')

  return { income, items, totalSuggested, saving, savingRate: income ? saving / income : 0, ideas }
}

export type Alert = { categoryId: string; name: string; icon: string; level: 'perto' | 'passou'; spent: number; cap: number; source: 'limite' | 'sugestão' }

/** Categories at 80%+ of their limit (or of the plan's suggestion when no limit is set). */
export function buildAlerts(ym: string, plan: Plan, expenses: Expense[]): Alert[] {
  const out: Alert[] = []
  for (const i of plan.items) {
    // fixed bills are expected to reach their usual value: only a limit set by the user counts there
    if (i.kind === 'fixo' && !i.limit) continue
    const cap = i.limit ?? i.suggested
    if (!cap) continue
    const spent = expenses.filter((e) => e.category_id === i.id && monthOf(e.spent_on) === ym).reduce((s, e) => s + e.amount, 0)
    const base = { categoryId: i.id, name: i.name, icon: i.icon, spent, cap }
    if (i.limit) {
      if (spent > cap) out.push({ ...base, level: 'passou', source: 'limite' })
      else if (spent >= cap * 0.8) out.push({ ...base, level: 'perto', source: 'limite' })
    } else if (spent > cap * 1.1) {
      // a suggestion is softer than a limit: warn only when clearly above it
      out.push({ ...base, level: 'passou', source: 'sugestão' })
    }
  }
  return out.sort((a, b) => (a.level === b.level ? b.spent / b.cap - a.spent / a.cap : a.level === 'passou' ? -1 : 1))
}
