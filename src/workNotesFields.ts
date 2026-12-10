import type { DecisionNode, Step, WorkNotes } from './types.ts'

export const workNoteFields = [
  { key: 'critical', label: '急所' },
  { key: 'points', label: 'ポイント' },
  { key: 'pastTrouble', label: '過去トラ' },
] as const

export function workNoteEntries(notes?: WorkNotes) {
  return workNoteFields.flatMap(({ key, label }) => {
    const text = notes?.[key]?.trim()
    return text ? [{ key, label, text }] : []
  })
}

export function normalizeWorkNotes(notes?: WorkNotes): WorkNotes {
  return Object.fromEntries(workNoteEntries(notes).map(({ key, text }) => [key, text]))
}

export function notesForNode(node: DecisionNode, steps: readonly Step[]) {
  return node.workNotes ?? steps.find(step => step.id === node.sourceStepId)?.workNotes
}

export function applyWorkNotesToNodes(steps: Step[], nodes: DecisionNode[], targetIds: readonly string[], workNotes: WorkNotes) {
  const targetSet = new Set(targetIds)
  const stepIds = new Set(nodes.filter(node => targetSet.has(node.id)).flatMap(node => node.sourceStepId === undefined ? [] : [node.sourceStepId]))
  return {
    steps: stepIds.size ? steps.map(step => stepIds.has(step.id) ? { ...step, workNotes } : step) : steps,
    decisionNodes: nodes.map(node => targetSet.has(node.id) || (node.sourceStepId !== undefined && stepIds.has(node.sourceStepId)) ? { ...node, workNotes } : node),
  }
}

export function applyWorkNotesToStep(steps: Step[], nodes: DecisionNode[], stepId: number, workNotes: WorkNotes) {
  return {
    steps: steps.map(step => step.id === stepId ? { ...step, workNotes } : step),
    ...(nodes.some(node => node.sourceStepId === stepId) ? {
      decisionNodes: nodes.map(node => node.sourceStepId === stepId ? { ...node, workNotes } : node),
    } : {}),
  }
}
