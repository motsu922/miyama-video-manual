import type { Manual } from './types.ts'

export type ManualFilter = 'all' | 'published' | 'review' | 'draft' | 'unsaved'
export type ManualSort = 'recent' | 'title' | 'number'

export const departmentName = (manual: Manual) => manual.department?.trim() || '部署未設定'
export const manualName = (manual: Manual) => manual.title?.trim() || manual.workName?.trim() || '名称未設定の手順書'
export const normalizeSearch = (value: string) => value.normalize('NFKC').toLowerCase().trim()

export function matchesManualQuery(manual: Manual, query: string) {
  const searchable = normalizeSearch([manual.title, manual.workName, manual.department, manual.controlNo, manual.productName, manual.owner, manual.id, ...(manual.tags ?? [])].join(' '))
  return normalizeSearch(query).split(/\s+/).every(word => searchable.includes(word))
}

export function matchesManualStatus(manual: Manual, filter: ManualFilter, dirty: ReadonlySet<string>) {
  if (filter === 'all') return true
  if (filter === 'unsaved') return dirty.has(manual.id)
  if (filter === 'review') return manual.status === 'review' || manual.status === 'approved'
  return manual.status === filter
}

const collator = new Intl.Collator('ja', { numeric: true })
export function groupManuals(manuals: Manual[], sort: ManualSort) {
  const groups = new Map<string, Manual[]>()
  for (const manual of manuals) {
    const department = departmentName(manual)
    const group = groups.get(department)
    if (group) group.push(manual)
    else groups.set(department, [manual])
  }
  const byTitle = (a: Manual, b: Manual) => collator.compare(manualName(a), manualName(b))
  return [...groups].sort(([a], [b]) => a === '部署未設定' ? 1 : b === '部署未設定' ? -1 : collator.compare(a, b))
    .map(([department, entries]) => ({
      department,
      manuals: entries.sort((a, b) => {
        if (sort === 'title') return byTitle(a, b)
        if (sort === 'number') {
          if (!a.controlNo?.trim()) return b.controlNo?.trim() ? 1 : byTitle(a, b)
          if (!b.controlNo?.trim()) return -1
          return collator.compare(a.controlNo, b.controlNo) || byTitle(a, b)
        }
        return (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '') || byTitle(a, b)
      }),
    }))
}

export function getManualReadiness(manual: Manual) {
  const hasName = Boolean(manual.title?.trim() || manual.workName?.trim())
  const nodes = manual.decisionNodes ?? []
  const hasContent = nodes.some(node => node.type !== 'end' && node.title.trim()) || manual.steps.some(step => step.title.trim())
  return { hasName, hasContent }
}
