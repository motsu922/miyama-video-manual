import { useMemo, useState } from 'react'
import { ChevronDown, Copy, Eye, FileText, Folder, MoreHorizontal, Pencil, Plus, QrCode, Search, Trash2, X } from 'lucide-react'
import { departmentName, groupManuals, manualName, matchesManualQuery, matchesManualStatus, type ManualFilter, type ManualSort } from './manualIndex'
import type { ApprovalStatus, Manual } from './types'
import './ManualManagement.css'

const filters = [
  ['all', 'すべて'], ['published', '公開中'], ['review', '確認・承認中'], ['draft', '下書き'], ['unsaved', '未保存'],
] as const

export default function ManualManagement({ manuals, dirty, statusLabels, loading, loadError, busy, onCreate, onEdit, onView, onQr, onDuplicate, onRemove }: {
  manuals: Manual[]
  dirty: ReadonlySet<string>
  statusLabels: Record<ApprovalStatus, string>
  loading: boolean
  loadError: string
  busy: boolean
  onCreate: () => void
  onEdit: (manual: Manual) => void
  onView: (manual: Manual) => void
  onQr: (manual: Manual) => void
  onDuplicate: (manual: Manual) => void
  onRemove: (manual: Manual) => void
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<ManualFilter>('all')
  const [department, setDepartment] = useState('')
  const [sort, setSort] = useState<ManualSort>('recent')
  const [folderState, setFolderState] = useState<Record<string, boolean>>({})
  const departments = useMemo(() => groupManuals(manuals, 'title').map(group => group.department), [manuals])
  const activeDepartment = departments.includes(department) ? department : ''
  const groups = useMemo(() => groupManuals(manuals.filter(manual => matchesManualQuery(manual, query)
    && matchesManualStatus(manual, filter, dirty)
    && (!activeDepartment || departmentName(manual) === activeDepartment)), sort), [manuals, query, filter, dirty, activeDepartment, sort])
  const count = groups.reduce((total, group) => total + group.manuals.length, 0)
  const filtered = Boolean(query.trim() || activeDepartment || filter !== 'all')
  const reset = () => { setQuery(''); setDepartment(''); setFilter('all') }
  return <section className="manual-manager" aria-label="手順書一覧">
    <div className="manager-statuses" role="group" aria-label="公開・保存状態">
      {filters.map(([id, label]) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
        <span>{label}</span><strong>{manuals.filter(manual => matchesManualStatus(manual, id, dirty)).length}</strong>
      </button>)}
    </div>
    <header className="manager-tools">
      <label className="manager-search"><span>検索</span><span><Search size={17} aria-hidden="true" /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="作業名・整理No・品名など" /></span></label>
      <label>部署<select aria-label="部署" value={activeDepartment} onChange={event => setDepartment(event.target.value)}><option value="">すべての部署</option>{departments.map(name => <option key={name}>{name}</option>)}</select></label>
      <label>並び順<select aria-label="並び順" value={sort} onChange={event => setSort(event.target.value as ManualSort)}><option value="recent">更新が新しい順</option><option value="title">作業名順</option><option value="number">整理No順</option></select></label>
      {filtered && <button type="button" className="manager-clear" onClick={reset}><X size={16} aria-hidden="true" />絞り込みを解除</button>}
    </header>
    {loadError && <p role="alert" className="manager-alert">{loadError}</p>}
    {loading ? <p role="status">手順書を読み込み中…</p> : <>
      <p className="manager-count" role="status">{count} 件 / 全 {manuals.length} 件</p>
      {groups.map(({ department: name, manuals: entries }, index) => {
        const open = filtered || (Object.hasOwn(folderState, name) ? folderState[name] : index === 0 || groups.length <= 3)
        const id = `manager-folder-${index}`
        return <section className="manager-folder" key={name}>
          <h2><button type="button" aria-expanded={open} aria-controls={id} onClick={() => setFolderState(current => ({ ...current, [name]: !open }))} disabled={filtered}>
            <Folder size={18} aria-hidden="true" />{name}<small>{entries.length} 件</small><ChevronDown size={17} aria-hidden="true" />
          </button></h2>
          <ul id={id} hidden={!open}>
            {entries.map(manual => <li key={manual.id} className="manager-row">
              <div className="manager-identity">
                <span className="manager-thumb">{manual.thumbnail ? <img src={manual.thumbnail} alt="" loading="lazy" /> : <FileText size={23} aria-hidden="true" />}</span>
                <span><strong>{manualName(manual)}</strong><small>{[manual.controlNo, manual.productName].filter(Boolean).join(' / ') || '整理No・品名未設定'}</small></span>
              </div>
              <div className="manager-state"><span className={`manager-badge ${manual.status}`}>{statusLabels[manual.status]}</span>{dirty.has(manual.id) && <span className="manager-badge unsaved">未保存</span>}</div>
              <div className="manager-updated"><strong>{manual.updatedAt || '—'}</strong><small>{[manual.owner, manual.version].filter(Boolean).join(' / ')}</small></div>
              <div className="manager-actions" aria-label={`${manualName(manual)}の操作`}>
                <button type="button" onClick={() => onEdit(manual)} disabled={busy}><Pencil size={15} aria-hidden="true" />編集</button>
                <button type="button" onClick={() => onView(manual)} disabled={busy}><Eye size={15} aria-hidden="true" />閲覧</button>
                <button type="button" className="manager-icon" title={manual.status === 'published' ? 'QR発行' : '公開後にQR発行できます'} aria-label="QR発行" disabled={busy || manual.status !== 'published'} onClick={() => onQr(manual)}><QrCode size={17} aria-hidden="true" /></button>
                <details className="manual-action-menu">
                  <summary title="その他の操作" aria-label="その他の操作"><MoreHorizontal size={20} aria-hidden="true" /></summary>
                  <div><button type="button" disabled={busy} onClick={event => { event.currentTarget.closest('details')?.removeAttribute('open'); onDuplicate(manual) }}><Copy size={16} aria-hidden="true" />複製</button>
                  <button type="button" className="danger" disabled={busy} onClick={event => { event.currentTarget.closest('details')?.removeAttribute('open'); onRemove(manual) }}><Trash2 size={16} aria-hidden="true" />削除</button></div>
                </details>
              </div>
            </li>)}
          </ul>
        </section>
      })}
      {count === 0 && !loadError && <div className="manager-empty">
        <FileText size={28} aria-hidden="true" /><h2>{filtered ? '条件に一致する手順書がありません' : '手順書はまだありません'}</h2>
        {filtered ? <button type="button" onClick={reset}>絞り込みを解除</button> : <button type="button" onClick={onCreate} disabled={busy}><Plus size={18} aria-hidden="true" />新規手順書</button>}
      </div>}
    </>}
  </section>
}
