import type { Category, PaymentMethod } from './supabase'
import { shiftDate, today } from './format'

export type SpokenExpense = {
  amount: number | null
  categoryId: string | null
  description: string
  date: string | null
  method: PaymentMethod | null
  installments: number
}

export const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const NUMBERS: Record<string, number> = {
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13,
  quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50,
  sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100, duzentos: 200, trezentos: 300, quatrocentos: 400, quinhentos: 500,
  seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900,
}

/** "quarenta e cinco reais" -> "45 reais"; "quarenta e cinco e noventa" -> "45 e 90" */
function wordsToDigits(text: string): string {
  const t = text.split(/\s+/).filter(Boolean)
  const out: string[] = []
  let i = 0
  while (i < t.length) {
    if (/^\d+$/.test(t[i]) && t[i + 1] === 'mil') {
      // "2 mil", "2 mil e 500", "2 mil e quinhentos"
      const rest = wordsToDigits(t.slice(t[i + 2] === 'e' ? i + 3 : i + 2).join(' ')).split(' ')
      const extra = /^\d{1,3}$/.test(rest[0]) && !/^(centavos?|x|vezes|parcelas)$/.test(rest[1] ?? '') ? Number(rest.shift()) : 0
      return [...out, String(Number(t[i]) * 1000 + extra), ...rest].join(' ')
    }
    const article = (t[i] === 'um' || t[i] === 'uma') && !/^(real|reais|mil|centavos?|vez)$/.test(t[i + 1] ?? '')
    if ((!(t[i] in NUMBERS) && t[i] !== 'mil') || article) {
      out.push(t[i++])
      continue
    }
    let total = 0
    let part = 0
    let last = Infinity
    while (i < t.length) {
      const j = t[i] === 'e' && last !== Infinity ? i + 1 : i
      const w = t[j]
      if (w === 'mil' && total === 0) {
        total = (part || 1) * 1000
        part = 0
        last = 1000
      } else if (w in NUMBERS) {
        const v = NUMBERS[w]
        const fits = last === Infinity || (last >= 100 && v < 100) || (last === 1000 && v < 1000) || (last >= 20 && last < 100 && v < 10)
        if (!fits) break
        part += v
        last = v
      } else break
      i = j + 1
    }
    out.push(String(total + part))
  }
  return out.join(' ')
}

const toNumber = (s: string) => Number(/,/.test(s) || /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s)
const NUM = '\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?'

/** what people usually say -> words that identify the matching category, whatever the user named it */
const TOPICS: [RegExp, RegExp][] = [
  [/\b(assinaturas?|netflix|spotify|anuidade|fatura)\b/, /assinatura|cartao/],
  [/\b(uber|99|taxi|onibus|metro|gasolina|combustivel|posto|estacionamento|pedagio|passagem|transporte|recarga)\b/, /transporte|carro|combustivel/],
  [/\b(farmacia|remedios?|medico|consulta|dentista|exames?|saude|academia|terapia)\b/, /saude|farmacia/],
  [/\b(faculdade|mensalidade|curso|livros?|apostila|escola|material|xerox|aula)\b/, /faculdade|estudo|educacao|escola/],
  [/\b(roupas?|camisas?|camisetas?|calcas?|vestido|tenis|sapatos?|blusas?|jaqueta|saia|loja)\b/, /roupa|vestuario/],
  [/\b(aluguel|luz|agua|internet|condominio|gas|telefone|celular|conta de|contas?|boleto)\b/, /conta|casa|moradia/],
  [/\b(mercado|supermercado|feira|padaria|acougue|hortifruti|compras do mes)\b/, /mercado|alimentacao/],
  [/\b(bar|cinema|show|festa|ifood|lanche|lanchonete|pizza|hamburguer|acai|sorvete|restaurante|almoco|jantar|almocei|jantei|lazer|balada|cerveja|viagem|passeio|role)\b/, /lazer|saida|alimentacao|restaurante/],
]

export function findCategory(text: string, categories: Category[]) {
  const named = categories.find((c) =>
    norm(c.name).split(/[^a-z0-9]+/).some((w) => w.length > 3 && w !== 'cartao' && w !== 'outros' && new RegExp(`\\b${w}\\b`).test(text)),
  )
  if (named) return named.id
  for (const [said, target] of TOPICS) {
    if (!said.test(text)) continue
    const hit = categories.find((c) => target.test(norm(c.name)))
    if (hit) return hit.id
  }
  return null
}

const DROP = /^(eu|gastei|paguei|comprei|custou|deu|foi|foram|acabei|gastar|pagar|comprar|r\$|reais|real|centavos?|mil|vez|vezes|parcelas?|parcelad[oa]|pix|debito|credito|cartao|dinheiro|especie|hoje|ontem|anteontem|agora|dia|x|\d+x)$/
const LINK = /^(de|do|da|em|no|na|nos|nas|com|por|e|a|o|um|uma|uns|umas|pelo|pela|para|pra|pro)$/

function describe(original: string) {
  const words = original.replace(/r\$\s*/gi, '').split(/\s+/).map((w) => w.replace(/[.,;!?]+$/, '')).filter(Boolean)
  const keep: string[] = []
  let nextKept = false
  for (let i = words.length - 1; i >= 0; i--) {
    const n = norm(words[i])
    const number = /^\d[\d.,]*$/.test(n) || (n in NUMBERS && n !== 'um' && n !== 'uma')
    if (DROP.test(n) || number || (LINK.test(n) && !nextKept)) {
      nextKept = false
      continue
    }
    keep.unshift(words[i])
    nextKept = true
  }
  while (keep.length && LINK.test(norm(keep[0]))) keep.shift()
  const s = keep.join(' ')
  return s ? s[0].toUpperCase() + s.slice(1) : ''
}

/** Reads a sentence such as "gastei 45 reais no mercado ontem no pix". */
export function parseSpoken(original: string, categories: Category[], now = today()): SpokenExpense {
  let t = wordsToDigits(norm(original).replace(/r\$\s*/g, 'r$ ').replace(/[;!?]/g, ' ').replace(/[.,](?=\s|$)/g, ' '))

  let date: string | null = null
  if (/\banteontem\b/.test(t)) date = addDays(now, -2)
  else if (/\bontem\b/.test(t)) date = addDays(now, -1)
  else if (/\bhoje\b/.test(t)) date = now
  const day = t.match(/\bdia (\d{1,2})\b/)
  if (day && Number(day[1]) >= 1 && Number(day[1]) <= 31) {
    const d = `${now.slice(0, 8)}${day[1].padStart(2, '0')}`
    date = d > now ? shiftDate(d, -1) : d
    t = t.replace(day[0], ' ')
  }

  let amount: number | null = null
  let installments = 1
  const inst = t.match(new RegExp(`\\b(\\d{1,2}) ?(?:x|vezes|parcelas)\\b(?: de (?:r\\$ )?(${NUM}))?`))
  if (inst && Number(inst[1]) >= 2 && Number(inst[1]) <= 24) {
    installments = Number(inst[1])
    if (inst[2]) amount = Math.round(toNumber(inst[2]) * installments * 100) / 100
    t = t.replace(inst[0], ' ')
  }

  if (amount == null) {
    const reais = t.match(new RegExp(`(${NUM}) rea(?:l|is)(?: e (\\d{1,2})\\b)?`))
    const pair = t.match(/(?:r\$ )?\b(\d+) e (\d{2})\b/)
    const cents = t.match(/\b(\d{1,2}) centavos?\b/)
    const any = t.match(new RegExp(`(?:r\\$ )?(${NUM})`))
    if (reais) amount = toNumber(reais[1]) + Number(reais[2] ?? 0) / 100
    else if (pair) amount = Number(pair[1]) + Number(pair[2]) / 100
    else if (cents) amount = Number(cents[1]) / 100
    else if (any) amount = toNumber(any[1])
  }

  let method: PaymentMethod | null = null
  if (/\bpix\b/.test(t)) method = 'pix'
  else if (/\bdebito\b/.test(t)) method = 'debito'
  else if (installments > 1 || /\b(credito|cartao)\b/.test(t)) method = 'credito'
  else if (/\b(dinheiro|especie)\b/.test(t)) method = 'dinheiro'
  if (installments > 1) method = 'credito'

  return { amount: amount && amount > 0 ? amount : null, categoryId: findCategory(t, categories), description: describe(original), date, method, installments }
}

function addDays(d: string, n: number) {
  const x = new Date(`${d}T12:00:00Z`)
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}
