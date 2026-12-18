import type { Category, PaymentMethod } from './supabase'
import { shiftDate, today } from './format'
import { findCategory, norm } from './voice'

export type ScannedItem = {
  description: string
  amount: number
  date: string
  categoryId: string | null
  installment: { number: number; total: number } | null
}
export type Scan = { kind: 'fatura' | 'nota'; method: PaymentMethod | null; items: ScannedItem[] }

/** Text of an image (read on the device) or of a PDF. Scanned PDFs fall back to image reading. */
export async function readFile(file: File, onProgress: (msg: string) => void): Promise<string> {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    onProgress('Abrindo o PDF…')
    const pdfjs = await import('pdfjs-dist')
    pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
    const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise
    const pages = Math.min(doc.numPages, 15)
    let text = ''
    for (let n = 1; n <= pages; n++) {
      const content = await (await doc.getPage(n)).getTextContent()
      const rows: { y: number; parts: { x: number; s: string }[] }[] = []
      for (const it of content.items) {
        if (!('str' in it) || !it.str.trim()) continue
        const [x, y] = [it.transform[4], it.transform[5]]
        const row = rows.find((r) => Math.abs(r.y - y) < 3)
        if (row) row.parts.push({ x, s: it.str })
        else rows.push({ y, parts: [{ x, s: it.str }] })
      }
      rows.sort((a, b) => b.y - a.y)
      text += rows.map((r) => r.parts.sort((a, b) => a.x - b.x).map((p) => p.s).join(' ')).join('\n') + '\n'
    }
    if (text.replace(/\s/g, '').length > 40) return text
    text = ''
    for (let n = 1; n <= Math.min(pages, 5); n++) {
      const page = await doc.getPage(n)
      const viewport = page.getViewport({ scale: 2 })
      const canvas = document.createElement('canvas')
      canvas.width = viewport.width
      canvas.height = viewport.height
      await page.render({ canvas, viewport }).promise
      text += (await ocr(canvas, onProgress)) + '\n'
    }
    return text
  }
  return ocr(await toCanvas(file), onProgress)
}

async function toCanvas(file: File) {
  const bmp = await createImageBitmap(file).catch(() => {
    throw new Error('Não consegui abrir essa imagem. Tente um print ou uma foto em JPG ou PNG.')
  })
  // small prints read better enlarged; huge photos are reduced to keep phones responsive
  const scale = Math.min(2.5, Math.max(0.2, 1800 / bmp.width), 5000 / bmp.height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  let sum = 0
  for (let i = 0; i < img.data.length; i += 4) sum += (img.data[i] + img.data[i + 1] + img.data[i + 2]) / 3
  const dark = sum / (img.data.length / 4) < 110
  for (let i = 0; i < img.data.length; i += 4) {
    const g = 0.3 * img.data[i] + 0.59 * img.data[i + 1] + 0.11 * img.data[i + 2]
    img.data[i] = img.data[i + 1] = img.data[i + 2] = dark ? 255 - g : g
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

async function ocr(canvas: HTMLCanvasElement, onProgress: (msg: string) => void) {
  onProgress('Preparando a leitura…')
  const { createWorker, PSM } = await import('tesseract.js')
  const worker = await createWorker('por', 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') onProgress(`Lendo… ${Math.round(m.progress * 100)}%`)
    },
  })
  try {
    // one block of text: keeps a description and its amount on the same line
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK })
    return (await worker.recognize(canvas)).data.text
  } finally {
    await worker.terminate()
  }
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const MONEY = /(-\s*)?(?:R\$\s*)?(-\s*)?(?<![\d/.,])(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2}|\d+\.\d{2})(?![\d/]|[.,]\d)/gi
const toNumber = (s: string) => Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s)

function findDate(line: string, now: string): { date: string; raw: string } | null {
  const num = line.match(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?![\d/])/)
  const txt = norm(line).match(/(?<!\d)(\d{1,2})\s*(?:de\s+|\/)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)(?:eiro|ereiro|co|il|o|ho|osto|embro|ubro)?\b\.?(?:\s*(?:de\s+|\/)?(20\d{2}))?/)
  // whichever comes first: in "05 DEZ Loja 3/10" the 3/10 is an installment, not a date
  const useNum = !!num && (!txt || num.index! < txt.index!)
  const m = useNum ? num : txt
  if (!m) return null
  const d = Number(m[1])
  const mo = useNum ? Number(m[2]) : MONTHS.indexOf(m[2]) + 1
  if (d < 1 || d > 31 || mo < 1 || mo > 12) return null
  let y = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : Number(now.slice(0, 4))
  const build = () => `${y}-${String(mo).padStart(2, '0')}-${String(Math.min(d, new Date(y, mo, 0).getDate())).padStart(2, '0')}`
  if (!m[3] && build() > now) y--
  return { date: build(), raw: line.slice(m.index!, m.index! + m[0].length) }
}

/** "3/10", "Parcela 3 de 10", "03/10": which installment a purchase line refers to */
function findInstallment(line: string) {
  const m = norm(line).match(/(?:parc(?:ela|\.)?\s*)?(?<![\d/])(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})(?![\d/,.])/)
  if (!m) return null
  const [number, total] = [Number(m[1]), Number(m[2])]
  return number >= 1 && total >= 2 && total <= 48 && number <= total ? { number, total, raw: line.slice(m.index!, m.index! + m[0].length) } : null
}

const NOT_PURCHASE = /pagamento (recebido|efetuado|em |de fatura|da fatura)|pagto|\bsaldo\b|\blimite\b|vencimento|\btotal\b|subtotal|pagamento minimo|fechamento|estorno|credito de|melhor dia|fatura (atual|anterior|fechada|aberta)|proximas? faturas?|encargos|cotacao|\bdolar\b|valor original/

export function parseScan(text: string, categories: Category[], now = today()): Scan {
  const lines = text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const all = norm(lines.join('\n'))
  const isNote = /nfc-?e|nf-?e\b|cupom fiscal|danfe|documento auxiliar|valor a pagar|consumidor|\bcnpj\b.*\n(?:.*\n)*.*\btotal\b/.test(all) && !/\bfatura\b|limite disponivel|lancamentos/.test(all)
  if (isNote) {
    const note = parseNote(lines, all, categories, now)
    return { kind: 'nota', method: payment(all), items: note ? [note] : [] }
  }
  const items = parseStatement(lines, categories, now)
  if (!items.length) {
    const note = parseNote(lines, all, categories, now)
    if (note) return { kind: 'nota', method: payment(all), items: [note] }
  }
  return { kind: 'fatura', method: 'credito', items }
}

function payment(all: string): PaymentMethod | null {
  if (/\bpix\b/.test(all)) return 'pix'
  if (/debito/.test(all)) return 'debito'
  if (/credito/.test(all)) return 'credito'
  if (/dinheiro/.test(all)) return 'dinheiro'
  return null
}

function parseStatement(lines: string[], categories: Category[], now: string): ScannedItem[] {
  const items: ScannedItem[] = []
  let current: string | null = null
  let pending = ''
  for (const line of lines) {
    const n = norm(line)
    const money = [...line.matchAll(MONEY)]
    let rest = line
    const day = findDate(line, now)
    const relative = /^(hoje|ontem)\b/.exec(n)
    let date: string | null = null
    if (day && (line.indexOf(day.raw) <= 3 || !findInstallment(line))) {
      date = day.date
      rest = rest.replace(day.raw, ' ')
    } else if (relative) {
      const d = new Date(`${now}T12:00:00Z`)
      if (relative[1] === 'ontem') d.setUTCDate(d.getUTCDate() - 1)
      date = d.toISOString().slice(0, 10)
      rest = rest.slice(relative[0].length)
    }
    if (date) current = date
    if (NOT_PURCHASE.test(n)) {
      pending = ''
      continue
    }
    if (!money.length) {
      const label = clean(rest)
      if (label) pending = label
      continue
    }
    const last = money[money.length - 1]
    if (last[1] || last[2]) {
      pending = ''
      continue
    }
    for (const m of money) rest = rest.replace(m[0], ' ')
    const inst = findInstallment(rest)
    if (inst) rest = rest.replace(inst.raw, ' ')
    const own = clean(rest.replace(/\bparc(ela|\.)?\b/gi, ' '))
    const description = own || pending
    pending = ''
    const amount = toNumber(last[3])
    const when = date ?? current
    if (!description || !when || !(amount > 0)) continue
    items.push({
      description,
      amount,
      date: when,
      categoryId: findCategory(norm(description), categories),
      installment: inst ? { number: inst.number, total: inst.total } : null,
    })
  }
  // Some banks print the original purchase date on installment lines, others the date of this installment.
  // Moving k-1 months ahead is right only when it does not land past this statement.
  const plain = items.filter((i) => !i.installment).map((i) => i.date)
  const latest = plain.length ? plain.reduce((a, b) => (a > b ? a : b)) : now
  const limit = shiftDate(latest, 1)
  for (const i of items) {
    if (!i.installment) continue
    const moved = shiftDate(i.date, i.installment.number - 1)
    if (moved <= limit) i.date = moved
  }
  return items
}

const clean = (s: string) => {
  const t = s.replace(/R\$/g, ' ').replace(/[|•·*_=~©®»«"“”]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–—:.,/]+|[\s\-–—:.,/]+$/g, '')
  return (t.match(/\p{L}/gu)?.length ?? 0) >= 2 ? t : ''
}

function parseNote(lines: string[], all: string, categories: Category[], now: string): ScannedItem | null {
  const amounts = (l: string | undefined) => [...(l ?? '').matchAll(MONEY)].map((m) => toNumber(m[3]))
  let amount = 0
  for (const label of [/valor a pagar/, /valor total|total a pagar|total geral/, /\btotal\b/]) {
    const i = lines.findIndex((l, k) => label.test(norm(l)) && !/subtotal|tribut|imposto|desconto|itens|\bqtd/.test(norm(l)) && (amounts(l).length || amounts(lines[k + 1]).length))
    if (i < 0) continue
    amount = (amounts(lines[i]).length ? amounts(lines[i]) : amounts(lines[i + 1])).pop()!
    break
  }
  if (!amount) amount = Math.max(0, ...lines.filter((l) => !/troco|recebido|tribut|cnpj|\bcep\b/.test(norm(l))).flatMap(amounts))
  if (!(amount > 0)) return null
  const dates = lines.map((l) => findDate(l, now)?.date).filter((d): d is string => !!d && d <= now)
  const store = lines.map(clean).find((l) => l.length >= 4 && !/cnpj|danfe|documento|nota fiscal|cupom|consumidor|nfc|extrato|^rua|^av\b|avenida|endereco/.test(norm(l))) ?? 'Nota fiscal'
  const description = store.replace(/\b(ltda|eireli|epp|s\/?a|me)\b\.?/gi, '').trim().slice(0, 60)
  return { description, amount, date: dates[0] ?? now, categoryId: findCategory(norm(description), categories) ?? findCategory(all, categories), installment: null }
}
