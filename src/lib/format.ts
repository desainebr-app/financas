const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const money = (v: number) => brl.format(v || 0)
export const pct = (v: number) => `${Math.round((v || 0) * 100)}%`

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

const calendarMonth = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
export const addMonths = (ym: string, n: number) => {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
export const firstDay = (ym: string) => `${ym}-01`
export const daysIn = (ym: string) => {
  const [y, m] = ym.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}
/** calendar month of a date, or of a `month` column ('2026-12-01') */
export const monthKey = (date: string) => date.slice(0, 7)
const dayIn = (ym: string, day: number) => `${ym}-${String(Math.min(day, daysIn(ym))).padStart(2, '0')}`

/**
 * A person's month may start on the day they are paid instead of on day 1. Month 'YYYY-MM' then runs from payday in that
 * month to the day before the next one: paid on the 25th, December goes from 25/12 to 24/01.
 */
let startDay = 1
export const getStartDay = () => startDay
export const setStartDay = (day: number) => { startDay = day }
export const startOf = (ym: string, day = startDay) => dayIn(ym, day)
export const endOf = (ym: string, day = startDay) => {
  const [y, m, d] = startOf(addMonths(ym, 1), day).split('-').map(Number)
  const e = new Date(y, m - 1, d - 1)
  return `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, '0')}-${String(e.getDate()).padStart(2, '0')}`
}
/** the person's month a purchase belongs to */
export const monthOf = (date: string, day = startDay) => {
  const ym = monthKey(date)
  return date < startOf(ym, day) ? addMonths(ym, -1) : ym
}
/** the person's month that is running now: 'YYYY-MM' */
export const currentMonth = (day = startDay) => monthOf(today(), day)
/** the date a bill of a given day falls on inside the person's month */
export const billDate = (ym: string, day: number) => {
  const date = dayIn(ym, day)
  return date < startOf(ym) ? dayIn(addMonths(ym, 1), day) : date
}
const dayMonth = (date: string) => `${Number(date.slice(8))} ${MESES_CURTOS[Number(date.slice(5, 7)) - 1]}`
export const rangeLabel = (ym: string, day = startDay) => `${dayMonth(startOf(ym, day))} a ${dayMonth(endOf(ym, day))}`
/** "Dezembro de 2026", or "25 dez a 24 jan" for who counts from payday */
export const spanLabel = (ym: string) => (startDay === 1 ? monthLabel(ym) : rangeLabel(ym))
export const monthLabel = (ym: string) => {
  const [y, m] = ym.split('-').map(Number)
  const n = MESES[m - 1]
  return `${n[0].toUpperCase()}${n.slice(1)} de ${y}`
}
export const monthShort = (ym: string) => {
  const [y, m] = ym.split('-').map(Number)
  return `${MESES_CURTOS[m - 1]}/${String(y).slice(2)}`
}
/** every month from `from` to `to`, both included */
export const monthRange = (from: string, to: string) => {
  const out: string[] = []
  for (let m = from; m <= to; m = addMonths(m, 1)) out.push(m)
  return out
}

/** Months looked at together in Gastos. */
export type Period = { kind: 'semestre' | 'ano' | 'livre'; from: string; to: string }
export const periodOf = (kind: Period['kind'], ym: string): Period => {
  const [y, m] = ym.split('-').map(Number)
  if (kind === 'ano') return { kind, from: `${y}-01`, to: `${y}-12` }
  if (kind === 'semestre') return m <= 6 ? { kind, from: `${y}-01`, to: `${y}-06` } : { kind, from: `${y}-07`, to: `${y}-12` }
  return { kind, from: addMonths(ym, -2), to: ym }
}
export const periodLabel = (p: Period) => {
  const y = p.from.slice(0, 4)
  if (p.kind === 'ano') return `Ano de ${y}`
  if (p.kind === 'semestre') return `${p.from.endsWith('01') ? '1º' : '2º'} semestre de ${y}`
  return p.from === p.to ? monthLabel(p.from) : `${monthShort(p.from)} a ${monthShort(p.to)}`
}
export const dateLabel = (d: string) => {
  const [, m, day] = d.split('-')
  return `${day}/${m}`
}
export const today = () => {
  const d = new Date()
  return `${calendarMonth()}-${String(d.getDate()).padStart(2, '0')}`
}
/** same day in a later month, clamped to month length */
export const shiftDate = (date: string, n: number) => {
  const ym = addMonths(monthKey(date), n)
  const day = Math.min(Number(date.slice(8, 10)), daysIn(ym))
  return `${ym}-${String(day).padStart(2, '0')}`
}

export const PAYMENT_LABEL: Record<string, string> = {
  debito: 'Débito',
  credito: 'Crédito',
  pix: 'Pix',
  dinheiro: 'Dinheiro',
}

export const round2 = (v: number) => Math.round(v * 100) / 100
