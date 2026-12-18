import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL as string,
  import.meta.env.VITE_SUPABASE_KEY as string,
)

export type Profile = {
  id: string
  name: string | null
  theme_color: string
  dark_mode: boolean
  onboarded: boolean
  avatar: string | null
  email_updates: boolean
}

export type Category = {
  id: string
  name: string
  icon: string
  color: string
  kind: 'fixo' | 'variavel'
  bucket: 'necessidade' | 'desejo'
  monthly_limit: number | null
}

export type Income = { id: string; month: string; source: string; amount: number }

export type PaymentMethod = 'debito' | 'credito' | 'pix' | 'dinheiro'

export type Expense = {
  id: string
  category_id: string
  amount: number
  description: string
  spent_on: string
  payment_method: PaymentMethod
  recurring_id: string | null
  installment_group: string | null
  installment_number: number | null
  installment_total: number | null
}

export type Recurring = {
  id: string
  category_id: string
  amount: number
  description: string
  payment_method: PaymentMethod
  day: number
  start_month: string
  active: boolean
}

export type Goal = { id: string; name: string; target: number; saved: number; deadline: string | null }

export type Report = { id: string; month: string; data: import('./insights').ReportData; created_at: string }

/** numeric columns come back as strings from PostgREST */
export function num<T extends Record<string, unknown>>(rows: T[] | null, keys: (keyof T)[]): T[] {
  return (rows ?? []).map((r) => {
    const o = { ...r }
    for (const k of keys) if (o[k] != null) (o as Record<keyof T, unknown>)[k] = Number(o[k])
    return o
  })
}
