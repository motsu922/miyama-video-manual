import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyWorkNotesToNodes, applyWorkNotesToStep, normalizeWorkNotes, notesForNode, workNoteEntries } from '../src/workNotesFields.ts'

const notes = { critical: '位置確認', points: '両端を確認', pastTrouble: '向きが逆だった' }
const steps = [{ id: 1, detail: '作業指示', workNotes: notes }, { id: 2, detail: '別の手順' }]
const nodes = [{ id: 'a', sourceStepId: 1 }, { id: 'b', sourceStepId: 1 }, { id: 'other', sourceStepId: 2 }, { id: 'standalone' }]

test('optional work notes omit whitespace and preserve multiline content', () => {
  assert.deepEqual(workNoteEntries(), [])
  assert.deepEqual(normalizeWorkNotes({ critical: '  一行目\n二行目  ', points: '　', pastTrouble: '' }), { critical: '一行目\n二行目' })
})

test('updates only the selected item and linked cards and preserves existing details', () => {
  const updated = applyWorkNotesToStep(steps, nodes, 1, { points: '変更' })
  assert.deepEqual(updated.steps[0], { ...steps[0], workNotes: { points: '変更' } })
  assert.equal(updated.steps[1], steps[1])
  assert.deepEqual(updated.decisionNodes.map(node => node.workNotes?.points), ['変更', '変更', undefined, undefined])
  assert.equal(notesForNode(nodes[0], steps), notes)
  const cleared = applyWorkNotesToNodes(steps, nodes, ['b', 'standalone'], {})
  assert.deepEqual(cleared.steps[0].workNotes, {})
  assert.deepEqual(notesForNode(cleared.decisionNodes[0], cleared.steps), {})
  assert.deepEqual(cleared.decisionNodes[3].workNotes, {})
  assert.equal(cleared.decisionNodes[2], nodes[2])
})
