import { Pencil } from 'lucide-react'
import { CATEGORY_ICONS, CategoryIcon } from './icons'
import { useState, type FormEvent } from 'react'
import { supabase, type Category, type Recurring } from '../lib/supabase'
import { money } from '../lib/format'
import { ColorPicker, Modal, MoneyInput, moneyStr, parseMoney } from './ui'

export function Categories({ categories, recurring, reload }: { categories: Category[]; recurring: Recurring[]; reload: () => void }) {
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  const active = recurring.filter((r) => r.active)
  const cat = new Map(categories.map((c) => [c.id, c]))

  return (
    <div className="stack-lg">
      <div className="card">
        <div className="card-head">
          <h2 className="section-title">Categorias</h2>
          <button className="btn primary" onClick={() => setEditing('new')}>+ Nova categoria</button>
        </div>
        <ul className="cat-list">
          {categories.map((c) => (
            <li key={c.id}>
              <CategoryIcon icon={c.icon} color={c.color} />
              <div className="exp-main">
                <strong>{c.name}</strong>
                <span className="small muted">
                  {c.kind === 'fixo' ? 'Fixo' : 'Variável'} · {c.bucket === 'necessidade' ? 'Necessidade' : 'Desejo'}
                  {c.monthly_limit ? ` · limite ${money(c.monthly_limit)}` : ''}
                </span>
              </div>
              <i className="sw lg" style={{ background: c.color }} />
              <button className="icon-btn" aria-label="Editar" onClick={() => setEditing(c)}><Pencil size={18} strokeWidth={1.5} /></button>
            </li>
          ))}
        </ul>
      </div>

      <div className="card">
        <h2 className="section-title">Gastos que se repetem todo mês</h2>
        {active.length === 0 ? (
          <p className="muted">Nenhum ainda. Ao registrar um gasto, marque "Repetir todo mês".</p>
        ) : (
          <ul className="cat-list">
            {active.map((r) => (
              <li key={r.id}>
                <CategoryIcon icon={cat.get(r.category_id)?.icon} color={cat.get(r.category_id)?.color} />
                <div className="exp-main">
                  <strong>{r.description || cat.get(r.category_id)?.name}</strong>
                  <span className="small muted">todo dia {r.day} · {cat.get(r.category_id)?.name}</span>
                </div>
                <strong>{money(r.amount)}</strong>
                <button
                  className="btn ghost small"
                  onClick={async () => {
                    if (!confirm('Parar de lançar esse gasto nos próximos meses? (os meses já lançados ficam)')) return
                    await supabase.from('recurring_expenses').update({ active: false }).eq('id', r.id)
                    reload()
                  }}
                >
                  Parar
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {editing && <CategoryForm category={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </div>
  )
}

function CategoryForm({ category, onClose, onSaved }: { category: Category | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(category?.name ?? '')
  const [icon, setIcon] = useState(category?.icon ?? '📦')
  const [color, setColor] = useState(category?.color ?? '#257de0')
  const [kind, setKind] = useState(category?.kind ?? 'variavel')
  const [bucket, setBucket] = useState(category?.bucket ?? 'desejo')
  const [limit, setLimit] = useState(moneyStr(category?.monthly_limit))
  const [err, setErr] = useState<string | null>(null)

  async function save(e: FormEvent) {
    e.preventDefault()
    const row = { name: name.trim(), icon, color, kind, bucket, monthly_limit: limit ? parseMoney(limit) : null }
    if (row.monthly_limit != null && !(row.monthly_limit >= 0)) return setErr('Limite inválido.')
    const { error } = category ? await supabase.from('categories').update(row).eq('id', category.id) : await supabase.from('categories').insert(row)
    if (error) return setErr(error.message)
    onSaved()
    onClose()
  }

  async function remove() {
    if (!category || !confirm(`Apagar a categoria "${category.name}"? Todos os gastos dela também serão apagados.`)) return
    const { error } = await supabase.from('categories').delete().eq('id', category.id)
    if (error) return setErr(error.message)
    onSaved()
    onClose()
  }

  return (
    <Modal title={category ? 'Editar categoria' : 'Nova categoria'} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <label>
          Nome
          <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        </label>
        <fieldset>
          <legend>Ícone</legend>
          <div className="icon-grid">
            {CATEGORY_ICONS.map(([i, Icon, label]) => (
              <button type="button" key={i} className={'icon-pick' + (i === icon ? ' on' : '')} aria-label={label} aria-pressed={i === icon} title={label} onClick={() => setIcon(i)}><Icon size={22} strokeWidth={1.5} /></button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Cor</legend>
          <ColorPicker value={color} onChange={setColor} />
        </fieldset>
        <div className="row2">
          <label>
            Tipo
            <select value={kind} onChange={(e) => setKind(e.target.value as Category['kind'])}>
              <option value="fixo">Fixo (todo mês igual)</option>
              <option value="variavel">Variável</option>
            </select>
          </label>
          <label>
            Na regra 50/30/20
            <select value={bucket} onChange={(e) => setBucket(e.target.value as Category['bucket'])}>
              <option value="necessidade">Necessidade</option>
              <option value="desejo">Desejo</option>
            </select>
          </label>
        </div>
        <label>
          Limite mensal (opcional)
          <MoneyInput value={limit} onChange={setLimit} required={false} />
          <span className="hint">Você recebe um aviso ao chegar em 80% do limite.</span>
        </label>
        {err && <div className="notice err">{err}</div>}
        <div className="row-between">
          {category ? <button type="button" className="btn danger-ghost" onClick={remove}>Apagar</button> : <span />}
          <button className="btn primary">Salvar</button>
        </div>
      </form>
    </Modal>
  )
}
