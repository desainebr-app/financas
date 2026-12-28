import { useCallback, useEffect, useState } from 'react'
import { supabase, num, type Category, type Expense, type Income, type Recurring } from './supabase'
import { addMonths, billDate, currentMonth, endOf, firstDay, getStartDay, monthKey, monthOf, monthRange, startOf, type Period } from './format'

export type MonthData = {
  categories: Category[]
  incomes: Income[]
  /** expenses of the selected month */
  expenses: Expense[]
  /** expenses of the 6 months ending with the selected one */
  history: Expense[]
  /** incomes of the same 6 months */
  incomeHistory: Income[]
  recurring: Recurring[]
}

/** Creates this month's copies of recurring expenses, for months up to today. */
async function ensureRecurring(ym: string, recurring: Recurring[], monthExpenses: Expense[]) {
  if (ym > currentMonth()) return false
  const have = new Set(monthExpenses.map((e) => e.recurring_id).filter(Boolean))
  const missing = recurring.filter((r) => r.active && monthKey(r.start_month) <= monthKey(billDate(ym, r.day)) && !have.has(r.id))
  if (!missing.length) return false
  // one insert each: a unique index rejects a copy that already exists
  await Promise.all(
    missing.map((r) =>
      supabase.from('expenses').insert({
        category_id: r.category_id,
        amount: r.amount,
        description: r.description,
        payment_method: r.payment_method,
        spent_on: billDate(ym, r.day),
        recurring_id: r.id,
      }),
    ),
  )
  return true
}

/** One-off money on top of the usual income: counts in its own month only. */
export const EXTRA_INCOME = 'Renda extra'

/** A month without income starts with the most recent earlier month's usual income. */
async function ensureIncome(ym: string, incomes: Income[]) {
  if (incomes.length || ym > addMonths(currentMonth(), 1)) return false
  const usual = () => supabase.from('incomes').select('month, source, amount').neq('source', EXTRA_INCOME)
  let { data } = await usual().lt('month', firstDay(ym)).order('month', { ascending: false }).limit(20)
  // counting from payday, the running month may be the one before the first income ever written
  if (!data?.length && getStartDay() > 1 && ym === currentMonth()) ({ data } = await usual().eq('month', firstDay(addMonths(ym, 1))))
  if (!data?.length) return false
  const latest = data[0].month
  await supabase
    .from('incomes')
    .insert(data.filter((i) => i.month === latest).map((i) => ({ month: firstDay(ym), source: i.source, amount: i.amount })))
  return true
}

/** Alphabetical, with the catch-all "Outros" always last. */
const isOther = (c: Category) => /^outr[oa]s?$/i.test(c.name.trim())
const byName = (a: Category, b: Category) => Number(isOther(a)) - Number(isOther(b)) || a.name.localeCompare(b.name, 'pt-BR')

export function useMonthData(ym: string) {
  const [data, setData] = useState<MonthData | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(
    async (allowSeed = true): Promise<void> => {
      const from = firstDay(addMonths(ym, -5))
      const [cats, incs, exps, recs] = await Promise.all([
        supabase.from('categories').select('*').order('created_at'),
        supabase.from('incomes').select('*').gte('month', from).lte('month', firstDay(ym)).order('created_at'),
        supabase.from('expenses').select('*').gte('spent_on', startOf(addMonths(ym, -5))).lte('spent_on', endOf(ym)).order('spent_on', { ascending: false }).order('created_at', { ascending: false }),
        supabase.from('recurring_expenses').select('*').order('created_at'),
      ])
      const err = cats.error || incs.error || exps.error || recs.error
      if (err) {
        setError(err.message)
        return
      }
      const categories = num(cats.data as Category[], ['monthly_limit']).sort(byName)
      const incomeHistory = num(incs.data as Income[], ['amount'])
      const incomes = incomeHistory.filter((i) => monthKey(i.month) === ym)
      const history = num(exps.data as Expense[], ['amount'])
      const recurring = num(recs.data as Recurring[], ['amount'])
      const expenses = history.filter((e) => monthOf(e.spent_on) === ym)

      if (allowSeed) {
        const [a, b] = await Promise.all([ensureRecurring(ym, recurring, expenses), ensureIncome(ym, incomes)])
        if (a || b) return load(false)
      }
      setError(null)
      setData({ categories, incomes, expenses, history, incomeHistory, recurring })
    },
    [ym],
  )

  useEffect(() => {
    setData(null)
    load()
  }, [load])

  return { data, error, reload: () => load(false) }
}

/** The server sends at most 1000 rows at a time, so long periods come in pages. */
async function expensesBetween(from: string, to: string): Promise<Expense[]> {
  const PAGE = 1000
  const all: Expense[] = []
  for (;;) {
    const { data, error } = await supabase
      .from('expenses')
      .select('*')
      .gte('spent_on', startOf(from))
      .lte('spent_on', endOf(to))
      .order('spent_on', { ascending: false })
      .order('id')
      .range(all.length, all.length + PAGE - 1)
    if (error) throw error
    all.push(...num(data as Expense[], ['amount']))
    if (data.length < PAGE) return all
  }
}

/** Expenses of several months. Reads again whenever the month's own data changes, so edits show up at once. */
export function usePeriodExpenses(period: Period | null, data: MonthData) {
  const key = period && `${period.from}:${period.to}`
  const [got, setGot] = useState<{ key: string; rows: Expense[] } | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!period || !key) return
    let stale = false
    setFailed(false)
    ;(async () => {
      let rows = await expensesBetween(period.from, period.to)
      // months never opened in the app do not have their fixed bills yet
      const made = await Promise.all(monthRange(period.from, period.to).map((m) => ensureRecurring(m, data.recurring, rows.filter((e) => monthOf(e.spent_on) === m))))
      if (made.some(Boolean)) rows = await expensesBetween(period.from, period.to)
      if (!stale) setGot({ key, rows })
    })().catch(() => !stale && setFailed(true))
    return () => { stale = true }
  }, [key, data])
  return { rows: got && got.key === key ? got.rows : null, failed }
}
