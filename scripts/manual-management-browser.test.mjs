import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { createRequire } from 'node:module'
import { unlockViewer } from './viewer-login.mjs'

const { chromium } = createRequire(import.meta.url)('playwright')
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH })
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } })
page.setDefaultTimeout(10000)
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5176/'
const out = 'node_modules/.tmp/manual-management'
await fs.mkdir(out, { recursive: true })
const errors = []
page.on('pageerror', error => errors.push(error.message))
let answer = true
page.on('dialog', dialog => answer ? dialog.accept() : dialog.dismiss())

const first = { id: 'a', title: '始業前の設備点検', workName: '始業前の設備点検', controlNo: 'RL-10', productName: 'プレス機 A', department: '製造一課', owner: '製造担当', status: 'draft', version: 'v1.0', duration: '00:00', updatedAt: '2026-12-10', videoUrl: '', thumbnail: '', tags: ['点検'], reviewers: [], checks: [], approvalHistory: [], steps: [{ id: 1, title: '周囲を確認する', detail: '人がいないことを確かめます。', time: '00:00' }], decisionNodes: [] }
const second = { ...first, id: 'b', title: '製品の外観検査', workName: '製品の外観検査', department: '品質保証課', controlNo: 'QL-2', productName: 'ブラケット', status: 'published', updatedAt: '2026-12-09' }
const third = { ...first, id: 'c', title: '測定器の準備', workName: '測定器の準備', department: '品質保証課', controlNo: 'QL-10', status: 'approved' }
const fixtures = [first, second, third]
await page.route('**/src/manualRepository.ts*', route => route.fulfill({ contentType: 'text/javascript', body: `
window.testDocs=${JSON.stringify(fixtures)};window.testWrites=[];window.failNext=false;
let onSnapshot;
window.testSnapshot=()=>onSnapshot(structuredClone(window.testDocs));
export const ensureSignedIn=async()=>{};
export const subscribeManuals=callback=>{onSnapshot=callback;window.testSnapshot();return()=>{};};
export const subscribeFlashTestResults=(id,cb)=>{cb([]);return()=>{};};
export const saveManual=async manual=>{
  if(window.failNext){window.failNext=false;throw Error('TEST OFFLINE');}
  window.testWrites.push({id:manual.id,status:manual.status});
  window.testDocs=[...window.testDocs.filter(doc=>doc.id!==manual.id),structuredClone(manual)];
  window.testSnapshot();
};
export const deleteManual=async id=>{window.testWrites.push({id,deleted:true});window.testDocs=window.testDocs.filter(doc=>doc.id!==id);window.testSnapshot();};
const prohibited=async()=>{throw Error('Unexpected write');};
export const uploadManualVideo=prohibited,uploadManualImage=prohibited,uploadInspectionImage=prohibited,recordManualView=prohibited,recordFlashTestResult=prohibited;
` }))
await page.route(/https:\/\/.*(googleapis|firebasestorage)\.com\/.*/, route => route.abort())

try {
  await page.goto(base)
  await unlockViewer(page)
  const manager = page.getByRole('region', { name: '手順書一覧', exact: true })
  const row = title => manager.locator('.manager-row').filter({ has: page.getByText(title, { exact: true }) })
  const title = page.locator('.form-panel').getByLabel('作業名', { exact: true })
  const top = page.locator('.topbar')
  const home = () => top.getByRole('button', { name: '手順書ホームへ', exact: true }).click()
  await row(first.title).waitFor()
  assert.equal(await manager.locator('.manager-row:visible').count(), 3)
  for (const width of [1440, 1024, 390]) {
    await page.setViewportSize({ width, height: 960 })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'List overflow at ' + width)
    await page.screenshot({ path: `${out}/home-${width}.png`, fullPage: true })
  }
  await manager.getByLabel('検索', { exact: true }).fill('ＲＬ－１０　設備')
  assert.equal(await manager.locator('.manager-row:visible').count(), 1)
  await manager.getByRole('button', { name: '絞り込みを解除', exact: true }).click()
  await manager.getByLabel('部署', { exact: true }).selectOption(second.department)
  await manager.getByLabel('並び順', { exact: true }).selectOption('number')
  assert.deepEqual(await manager.locator('.manager-row:visible .manager-identity strong').allTextContents(), [second.title, third.title])
  await manager.getByRole('button', { name: /確認・承認中/ }).click()
  assert.equal(await manager.locator('.manager-row:visible').count(), 1)
  assert.ok(await row(third.title).getByRole('button', { name: 'QR発行' }).isDisabled())
  await manager.getByRole('button', { name: '絞り込みを解除', exact: true }).click()
  await row(second.title).getByRole('button', { name: 'QR発行' }).click()
  await page.locator('#manual-qr-panel svg.manual-qr-code').waitFor()
  await page.getByRole('dialog', { name: 'QR発行' }).getByRole('button', { name: '閉じる' }).click()
  assert.ok(await manager.isVisible())
  const create = page.locator('.home-topbar').getByRole('button', { name: '新規手順書', exact: true })
  await create.click()
  await title.fill('初めて作る作業手順書')
  await page.getByRole('button', { name: '内容作成へ', exact: true }).click()
  assert.equal(await page.locator('#authoring-flow-panel .decision-flow-node').count(), 0)
  await page.getByRole('button', { name: '最初の作業を追加', exact: true }).click()
  const editor = page.getByRole('dialog')
  await editor.getByLabel('表示内容', { exact: true }).fill('電源を確認')
  await editor.getByRole('button', { name: '確定', exact: true }).click()
  await page.getByRole('button', { name: '完了をつなぐ', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: '確定', exact: true }).click()
  assert.equal(await page.locator('#authoring-flow-panel .decision-flow-edge').count(), 1)
  await page.getByRole('button', { name: '確認・保存へ', exact: true }).click()
  await page.screenshot({ path: `${out}/review-390.png` })
  assert.deepEqual(await page.evaluate(() => window.testWrites), [])
  await home()
  await manager.getByRole('button', { name: /未保存/ }).click()
  const draft = row('初めて作る作業手順書')
  await draft.getByRole('button', { name: '編集' }).click()
  await page.getByRole('navigation', { name: '作成の進行' }).getByRole('button', { name: /基本情報/ }).click()
  assert.equal(await title.inputValue(), '初めて作る作業手順書')
  await page.evaluate(() => { window.failNext = true; window.testSnapshot() })
  assert.equal(await title.inputValue(), '初めて作る作業手順書')
  await page.getByRole('button', { name: /確認・保存$/ }).click()
  const review = page.locator('.authoring-review')
  await review.getByRole('button', { name: '下書き保存' }).click()
  await page.getByRole('alert').filter({ hasText: 'TEST OFFLINE' }).waitFor()
  assert.equal(await top.locator('.top-save-status').innerText(), '未保存')
  await review.getByRole('button', { name: '下書き保存' }).click()
  await top.getByText('保存済み', { exact: true }).waitFor()
  await review.getByRole('button', { name: 'プレビュー', exact: true }).click()
  await page.locator('.decision-runner').getByText('電源を確認', { exact: true }).waitFor()
  await page.getByRole('button', { name: '編集に戻る', exact: true }).click()
  await review.getByRole('button', { name: '公開に切替' }).click()
  await top.locator('.manager-badge.published').waitFor()
  await home()
  assert.ok(await manager.getByRole('button', { name: /未保存/ }).getAttribute('aria-pressed') === 'true')
  await manager.getByRole('button', { name: '絞り込みを解除' }).first().click()
  await row(second.title).getByLabel('その他の操作').click()
  await row(second.title).getByRole('button', { name: '複製' }).click()
  await top.getByRole('heading', { name: second.title + '（複製）' }).waitFor()
  assert.equal(await top.locator('.manager-badge').innerText(), '下書き')
  await home()
  const copy = row(second.title + '（複製）')
  await copy.getByLabel('その他の操作').click()
  answer = false
  await copy.getByRole('button', { name: '削除' }).click()
  assert.ok(await copy.isVisible())
  await copy.getByLabel('その他の操作').click()
  answer = true
  await copy.getByRole('button', { name: '削除' }).click()
  await copy.waitFor({ state: 'hidden' })
  assert.ok(await row(second.title).isVisible())
  await page.goto(base + '?manual=a')
  await page.getByRole('heading', { name: '手順書を閲覧できません' }).waitFor()
  assert.equal(await page.locator('.manual-list').count(), 0)
  assert.deepEqual(errors, [])
  console.log('PASS management filters, sorting, QR, guided creation, snapshot retention, save failure/retry, preview/publish, duplicate/delete, unpublished QR guard.')
} catch (error) {
  await page.screenshot({ path: `${out}/failure.png` })
  throw error
} finally { await browser.close() }
