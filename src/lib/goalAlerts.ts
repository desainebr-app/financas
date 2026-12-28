import { supabase, type Goal } from './supabase'
import { money, round2, today } from './format'

/** Goals the person asked to be reminded of: goal id -> day of the last reminder. Kept in the account, like the theme. */
export type GoalAlerts = Record<string, string>

const EVERY_DAYS = 7

/** Always asks the server, because another device may have changed the choices. */
export async function loadGoalAlerts(): Promise<GoalAlerts> {
  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  return { ...(data.user.user_metadata?.goal_alerts as GoalAlerts | undefined) }
}

/** `day` turns the reminder on (or marks it as shown); null turns it off. */
export async function setGoalAlert(id: string, day: string | null): Promise<GoalAlerts> {
  const all = await loadGoalAlerts()
  if (day) all[id] = day
  else delete all[id]
  const { error } = await supabase.auth.updateUser({ data: { goal_alerts: all } })
  if (error) throw error
  return all
}

const daysSince = (day: string) => Math.round((Date.parse(today()) - Date.parse(day)) / 864e5)

/** Goals still to be reached whose reminder is on and was last shown a week ago or more. */
export const dueGoals = (goals: Goal[], alerts: GoalAlerts) =>
  goals.filter((g) => alerts[g.id] && g.saved < g.target && daysSince(alerts[g.id]) >= EVERY_DAYS)

export function goalMessage(g: Goal) {
  const left = round2(g.target - g.saved)
  return left > 0
    ? { done: false, title: `${left < 2 ? 'Falta' : 'Faltam'} ${money(left)} para a meta`, text: `Você já tem ${money(g.saved)} de ${money(g.target)}.` }
    : { done: true, title: 'Meta atingida!', text: `Você juntou ${money(g.saved)}. Parabéns!` }
}
