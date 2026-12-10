import assert from 'node:assert/strict'
import { test } from 'node:test'
import { groupManuals, getManualReadiness, matchesManualQuery, matchesManualStatus } from '../src/manualIndex.ts'

const draft = { id: '1', title: '始業点検', department: ' 製造 ', status: 'draft', controlNo: 'RL-10', owner: '杉本', tags: ['設備'], steps: [] }
const published = { ...draft, id: '2', controlNo: 'RL-2', status: 'published' }
const approved = { ...draft, id: '3', department: '', status: 'approved', controlNo: '' }

test('normalizes full-width numbers and finds search terms across fields', () => {
  assert.ok(matchesManualQuery(draft, ' ＲＬ－１０　設備  杉本 '))
  assert.ok(!matchesManualQuery(draft, 'RL-10 金型'))
})

test('filters workflow and unsaved changes and sorts by numeric control number within departments', () => {
  assert.ok(matchesManualStatus(approved, 'review', new Set()))
  assert.ok(!matchesManualStatus(published, 'review', new Set()))
  assert.ok(matchesManualStatus(draft, 'unsaved', new Set(['1'])))
  assert.deepEqual(groupManuals([draft, approved, published], 'number').map(group => [group.department, group.manuals.map(manual => manual.id)]), [['製造', ['2', '1']], ['部署未設定', ['3']]])
})

test('review requires a name and substantive content without requiring both authoring formats', () => {
  assert.deepEqual(getManualReadiness(draft), { hasName: true, hasContent: false })
  assert.ok(getManualReadiness({ ...draft, steps: [{ title: '確認' }] }).hasContent)
  assert.ok(!getManualReadiness({ ...draft, decisionNodes: [{ type: 'end', title: '完了' }] }).hasContent)
})
