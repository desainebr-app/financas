import type { Category, Expense, Income } from './supabase'
import { addMonths, money, monthOf, pct, round2 } from './format'

export type CategoryStat = {
  id: string
  name: string
  icon: string
  color: string
  bucket: 'necessidade' | 'desejo'
  total: number
  limit: number | null
  count: number
  prev: number
  avg3: number
}

export type Tip = { tone: 'alerta' | 'dica' | 'parabens'; title: string; text: string }

export type ReportData = {
  month: string
  income: number
  total: number
  balance: number
  stats: CategoryStat[]
  prevTotal: number
  avg3Total: number
  split: { necessidades: number; desejos: number; poupanca: number }
  tips: Tip[]
  suggestedSaving: number
}

const sum = (xs: Expense[]) => round2(xs.reduce((s, e) => s + e.amount, 0))

export function categoryStats(ym: string, categories: Category[], history: Expense[]): CategoryStat[] {
  const prevYm = addMonths(ym, -1)
  const last3 = [addMonths(ym, -1), addMonths(ym, -2), addMonths(ym, -3)]
  return categories.map((c) => {
    const mine = history.filter((e) => e.category_id === c.id)
    const cur = mine.filter((e) => monthOf(e.spent_on) === ym)
    const months3 = last3.map((m) => sum(mine.filter((e) => monthOf(e.spent_on) === m)))
    const withData = months3.filter((v) => v > 0).length || 1
    return {
      id: c.id,
      name: c.name,
      icon: c.icon,
      color: c.color,
      bucket: c.bucket,
      total: sum(cur),
      limit: c.monthly_limit,
      count: cur.length,
      prev: sum(mine.filter((e) => monthOf(e.spent_on) === prevYm)),
      avg3: round2(months3.reduce((a, b) => a + b, 0) / withData),
    }
  })
}

/** Builds the month-end report: totals, 50/30/20 split and tips for next month. */
export function buildReport(ym: string, categories: Category[], incomes: Income[], history: Expense[]): ReportData {
  const income = round2(incomes.reduce((s, i) => s + i.amount, 0))
  const monthExp = history.filter((e) => monthOf(e.spent_on) === ym)
  const total = sum(monthExp)
  const balance = round2(income - total)
  const stats = categoryStats(ym, categories, history).sort((a, b) => b.total - a.total)
  const prevTotal = sum(history.filter((e) => monthOf(e.spent_on) === addMonths(ym, -1)))
  const prev3 = [1, 2, 3].map((n) => sum(history.filter((e) => monthOf(e.spent_on) === addMonths(ym, -n))))
  const prev3WithData = prev3.filter((v) => v > 0)
  const avg3Total = prev3WithData.length ? round2(prev3WithData.reduce((a, b) => a + b, 0) / prev3WithData.length) : 0

  const necessidades = stats.filter((s) => s.bucket === 'necessidade').reduce((a, s) => a + s.total, 0)
  const desejos = stats.filter((s) => s.bucket === 'desejo').reduce((a, s) => a + s.total, 0)
  const split = income
    ? { necessidades: necessidades / income, desejos: desejos / income, poupanca: Math.max(0, balance) / income }
    : { necessidades: 0, desejos: 0, poupanca: 0 }

  const tips: Tip[] = []

  if (!income) {
    tips.push({ tone: 'alerta', title: 'Cadastre sua renda', text: 'Sem a renda do mês não dá para calcular quanto sobrou nem as porcentagens.' })
  } else if (balance < 0) {
    tips.push({
      tone: 'alerta',
      title: `Você gastou ${money(-balance)} a mais do que ganhou`,
      text: 'No próximo mês, defina limites nas categorias de desejo (lazer, roupas, cartão) antes de começar a gastar e acompanhe os anéis no painel.',
    })
  }

  for (const s of stats) {
    if (s.limit && s.total > s.limit) {
      tips.push({
        tone: 'alerta',
        title: `${s.icon} ${s.name} passou do limite`,
        text: `Gastou ${money(s.total)} com limite de ${money(s.limit)} (${money(s.total - s.limit)} a mais).`,
      })
    }
  }

  if (income) {
    for (const s of stats.filter((s) => s.bucket === 'desejo' && s.total / income > 0.15)) {
      const target = round2(Math.min(s.total, s.avg3 || s.total) * 0.8)
      tips.push({
        tone: 'dica',
        title: `${s.icon} ${s.name} levou ${pct(s.total / income)} da sua renda`,
        text: `Que tal um limite de ${money(target)} no próximo mês? Isso libera cerca de ${money(s.total - target)}.`,
      })
    }
  }

  // things that do not need to be bought every month
  const quarterly = stats.filter((s) => /roupa|cal[çc]ado|acess[óo]rio|eletr[ôo]nico|beleza|presente/i.test(s.name) && s.total > 0)
  for (const s of quarterly) {
    const monthly = Math.max(s.total, s.avg3)
    const cap = round2(monthly * 2)
    tips.push({
      tone: 'dica',
      title: `${s.icon} ${s.name}: compre a cada 3 meses`,
      text: `Em vez de comprar todo mês, junte as compras numa vez por trimestre com teto de ${money(cap)}. Economia estimada: ${money(monthly * 3 - cap)} a cada 3 meses.`,
    })
  }

  // many small purchases
  for (const s of stats) {
    const small = monthExp.filter((e) => e.category_id === s.id && e.amount <= 30)
    if (small.length >= 6) {
      tips.push({
        tone: 'dica',
        title: `${small.length} gastos pequenos em ${s.name}`,
        text: `Compras de até R$ 30 somaram ${money(sum(small))}. São elas que mais escapam do controle — tente reduzir pela metade.`,
      })
    }
  }

  // growth vs previous month
  for (const s of stats.filter((s) => s.prev > 50 && s.total > s.prev * 1.25)) {
    tips.push({
      tone: 'alerta',
      title: `${s.icon} ${s.name} subiu ${pct(s.total / s.prev - 1)}`,
      text: `Foi de ${money(s.prev)} para ${money(s.total)} em relação ao mês anterior.`,
    })
  }
  for (const s of stats.filter((s) => s.prev > 50 && s.total < s.prev * 0.8)) {
    tips.push({
      tone: 'parabens',
      title: `${s.icon} ${s.name} caiu ${pct(1 - s.total / s.prev)}`,
      text: `Você gastou ${money(s.prev - s.total)} a menos que no mês anterior. Continue assim!`,
    })
  }

  if (income && split.desejos > 0.3) {
    tips.push({
      tone: 'dica',
      title: 'Regra 50/30/20',
      text: `Desejos ficaram em ${pct(split.desejos)} da renda (o ideal é até 30%). Necessidades: ${pct(split.necessidades)} (ideal até 50%).`,
    })
  }

  const suggestedSaving = income ? round2(Math.max(income * 0.1, Math.min(income * 0.2, Math.max(balance, 0)))) : 0
  if (income && balance >= income * 0.2) {
    tips.push({ tone: 'parabens', title: `Sobraram ${money(balance)}`, text: `Você guardou ${pct(balance / income)} da renda. Separe esse valor numa meta antes de começar o próximo mês.` })
  }
  if (income) {
    tips.push({
      tone: 'dica',
      title: `Guarde ${money(suggestedSaving)} logo no início do mês`,
      text: 'Separar a poupança assim que o dinheiro entra (e não o que sobra no fim) é o hábito que mais faz diferença.',
    })
  }

  return { month: ym, income, total, balance, stats, prevTotal, avg3Total, split, tips, suggestedSaving }
}
