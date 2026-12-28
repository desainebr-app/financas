import { supabase } from './supabase'

/** Day the person is paid (null when not told) and whether their month starts on it. Kept in the account, like the theme. */
export type Payday = { day: number | null; fromPayday: boolean }

export function readPayday(meta: Record<string, unknown> | undefined): Payday {
  const p = meta?.payday as Partial<Payday> | undefined
  const day = Number.isInteger(p?.day) && p!.day! >= 1 && p!.day! <= 31 ? p!.day! : null
  return { day, fromPayday: !!day && !!p?.fromPayday }
}
export const startDayOf = (p: Payday) => (p.fromPayday && p.day ? p.day : 1)

export async function savePayday(p: Payday) {
  const { error } = await supabase.auth.updateUser({ data: { payday: p } })
  return !error
}
