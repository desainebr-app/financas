import type { CSSProperties } from 'react'
import {
  Baby, Beer, BookOpen, Bus, Church, Clapperboard, Coffee, CreditCard, Dog, Dumbbell, Fuel, Gamepad2, Gift, GraduationCap, Hamburger, Heart, House,
  Lightbulb, Music, Package, PartyPopper, PiggyBank, Pill, Plane, Receipt, Shirt, ShoppingCart, Smartphone, Sparkles, Wifi, Wrench, type LucideIcon,
} from 'lucide-react'
import { iconTones } from '../lib/theme'

/** The database keeps a symbol per category; on screen it is always a thin line drawing. */
export const CATEGORY_ICONS: [key: string, Icon: LucideIcon, label: string][] = [
  ['🏠', House, 'Casa'], ['🎓', GraduationCap, 'Estudos'], ['🛒', ShoppingCart, 'Mercado'], ['🎉', PartyPopper, 'Festa'],
  ['👕', Shirt, 'Roupas'], ['💳', CreditCard, 'Cartão'], ['🚌', Bus, 'Transporte'], ['💊', Pill, 'Saúde'],
  ['📦', Package, 'Outros'], ['🍔', Hamburger, 'Lanche'], ['☕', Coffee, 'Café'], ['🎮', Gamepad2, 'Jogos'],
  ['📱', Smartphone, 'Celular'], ['🐶', Dog, 'Pet'], ['✈️', Plane, 'Viagem'], ['💄', Sparkles, 'Cuidados pessoais'],
  ['🎁', Gift, 'Presentes'], ['🏋️', Dumbbell, 'Academia'], ['📚', BookOpen, 'Livros'], ['⛽', Fuel, 'Combustível'],
  ['💡', Lightbulb, 'Luz'], ['🍺', Beer, 'Bebidas'], ['🎬', Clapperboard, 'Cinema'], ['🧾', Receipt, 'Conta'],
  ['❤️', Heart, 'Amor'], ['👶', Baby, 'Bebê'], ['📶', Wifi, 'Internet'], ['🔧', Wrench, 'Consertos'],
  ['🎵', Music, 'Música'], ['⛪', Church, 'Igreja'], ['🐷', PiggyBank, 'Poupança'],
]
const byKey = new Map(CATEGORY_ICONS.map(([k, I]) => [k, I]))

/** Line icon in a stronger tone of the category colour; on black categories it turns white. */
export function CategoryIcon({ icon, color, size = 40 }: { icon?: string; color?: string; size?: number }) {
  const Icon = byKey.get(icon ?? '') ?? Package
  const t = iconTones(color ?? '#8a8f98')
  const style = { width: size, height: size, '--tile': t.tile, '--line-light': t.light, '--line-dark': t.dark } as CSSProperties
  return <span className="cat-icon" style={style} aria-hidden><Icon size={Math.round(size * 0.55)} strokeWidth={1.5} /></span>
}
