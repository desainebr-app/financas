import { Check, Lightbulb, PartyPopper, TriangleAlert } from 'lucide-react'
import { isNative, saveText } from '../lib/native'
import { useEffect, useMemo, useState } from 'react'
import { supabase, type Report } from '../lib/supabase'
import type { MonthData } from '../lib/data'
import { PAYMENT_LABEL, currentMonth, firstDay, money, monthKey, monthLabel, pct, spanLabel } from '../lib/format'
import { buildReport, type ReportData } from '../lib/insights'

export function Reports({ ym, data, setYm }: { ym: string; data: MonthData; setYm: (ym: string) => void }) {
  const live = useMemo(() => buildReport(ym, data.categories, data.incomes, data.history), [ym, data])
  const [saved, setSaved] = useState<Report[]>([])
  const [msg, setMsg] = useState<string | null>(null)

  const load = async () => {
    const { data } = await supabase.from('monthly_reports').select('*').order('month', { ascending: false })
    setSaved((data as Report[]) ?? [])
  }
  useEffect(() => {
    load()
  }, [])

  const closed = saved.find((r) => monthKey(r.month) === ym)
  const isOpen = ym >= currentMonth()

  async function closeMonth() {
    const { error } = await supabase.from('monthly_reports').upsert({ month: firstDay(ym), data: live }, { onConflict: 'user_id,month' })
    setMsg(error ? error.message : 'Mês fechado! O relatório ficou salvo no histórico.')
    load()
  }

  function exportCsv() {
    const cat = new Map(data.categories.map((c) => [c.id, c.name]))
    const lines = [['Data', 'Categoria', 'Descrição', 'Pagamento', 'Valor']]
    for (const e of [...data.expenses].reverse()) lines.push([e.spent_on, cat.get(e.category_id) ?? '', e.description, PAYMENT_LABEL[e.payment_method], e.amount.toFixed(2).replace('.', ',')])
    const csv = '﻿' + lines.map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n')
    saveText(`gastos-${ym}.csv`, csv, 'text/csv;charset=utf-8')
  }

  return (
    <div className="stack-lg">
      <div className="card report-head">
        <div>
          <h2 className="section-title">Fechamento de {spanLabel(ym)}</h2>
          <p className="muted small">
            {closed ? `Fechado em ${new Date(closed.created_at).toLocaleDateString('pt-BR')}. Os números abaixo são os atuais.` : isOpen ? 'O mês ainda está em andamento: o relatório é uma prévia e vai mudando conforme você registra gastos.' : 'Este mês ainda não foi fechado.'}
          </p>
        </div>
        <div className="report-actions no-print">
          <button className="btn ghost" onClick={exportCsv}>⬇ CSV</button>
          {!isNative && <button className="btn ghost" onClick={() => window.print()}>⬇ PDF</button>}
          <button className="btn primary" onClick={closeMonth}>{closed ? 'Atualizar fechamento' : 'Fechar mês'}</button>
        </div>
      </div>
      {msg && <div className="notice ok no-print">{msg}</div>}

      <ReportView r={live} />

      {saved.length > 0 && (
        <div className="card no-print">
          <h2 className="section-title">Histórico de fechamentos</h2>
          <ul className="history">
            {saved.map((r) => (
              <li key={r.id}>
                <button className="link" onClick={() => setYm(monthKey(r.month))}>{monthLabel(monthKey(r.month))}</button>
                <span className="muted">Gasto {money(r.data.total)}</span>
                <strong className={r.data.balance < 0 ? 'neg' : ''}>Saldo {money(r.data.balance)}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function ReportView({ r }: { r: ReportData }) {
  const ranking = r.stats.filter((s) => s.total > 0)
  const vsPrev = r.prevTotal ? r.total / r.prevTotal - 1 : null
  return (
    <>
      <section className="kpis">
        <div className="card kpi"><span className="muted">Renda</span><strong>{money(r.income)}</strong></div>
        <div className="card kpi"><span className="muted">Soma dos gastos</span><strong>{money(r.total)}</strong>
          {vsPrev != null && <span className={'small ' + (vsPrev > 0 ? 'up' : 'down')}>{vsPrev > 0 ? '▲' : '▼'} {pct(Math.abs(vsPrev))} vs. mês anterior</span>}
        </div>
        <div className="card kpi"><span className="muted">{r.balance >= 0 ? 'Sobrou' : 'Faltou'}</span><strong className={r.balance < 0 ? 'neg' : ''}>{money(Math.abs(r.balance))}</strong></div>
        <div className="card kpi"><span className="muted">Média dos 3 meses anteriores</span><strong>{r.avg3Total ? money(r.avg3Total) : '—'}</strong></div>
      </section>

      <section className="grid-2">
        <div className="card">
          <h2 className="section-title">Ranking das categorias</h2>
          {ranking.length === 0 ? <p className="muted">Sem gastos no mês.</p> : (
            <ol className="ranking">
              {ranking.map((s) => (
                <li key={s.id}>
                  <span>{s.name}</span>
                  <div className="meter"><div style={{ width: `${(s.total / ranking[0].total) * 100}%`, background: s.color }} /></div>
                  <strong>{money(s.total)}</strong>
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className="card">
          <h2 className="section-title">Regra 50/30/20</h2>
          <p className="muted small">Referência: até 50% da renda em necessidades, até 30% em desejos e pelo menos 20% guardado.</p>
          {[
            { label: 'Necessidades', value: r.split.necessidades, ideal: 0.5, max: true },
            { label: 'Desejos', value: r.split.desejos, ideal: 0.3, max: true },
            { label: 'Poupança', value: r.split.poupanca, ideal: 0.2, max: false },
          ].map((b) => {
            const ok = b.max ? b.value <= b.ideal : b.value >= b.ideal
            return (
              <div key={b.label} className="rule">
                <div className="row-between small">
                  <span>{b.label}</span>
                  <span>
                    <strong>{pct(b.value)}</strong> <span className="muted">/ {b.max ? 'até' : 'mín.'} {pct(b.ideal)}</span> {ok ? <Check className="inline-icon" size={16} aria-label="dentro do ideal" /> : <TriangleAlert className="inline-icon" size={16} strokeWidth={1.5} aria-label="fora do ideal" />}
                  </span>
                </div>
                <div className="meter rule-meter">
                  <div style={{ width: `${Math.min(100, b.value * 100)}%`, background: ok ? 'var(--accent)' : 'var(--warning)' }} />
                  <span className="rule-mark" style={{ left: `${b.ideal * 100}%` }} />
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <section className="card print-only">
        <h2 className="section-title">Ideias para o próximo mês</h2>
        <ul className="tips">
          {r.tips.map((t, i) => (
            <li key={i} className={'tip ' + t.tone}>
              {(() => {
                const Icon = t.tone === 'alerta' ? TriangleAlert : t.tone === 'parabens' ? PartyPopper : Lightbulb
                return <Icon className="tip-icon" size={20} strokeWidth={1.5} aria-hidden />
              })()}
              <div>
                <strong>{t.title}</strong>
                <p>{t.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
