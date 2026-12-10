import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { createRequire } from 'node:module'
import { unlockViewer } from './viewer-login.mjs'

const { chromium } = createRequire(import.meta.url)('playwright')
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH })
const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, permissions: ['clipboard-read', 'clipboard-write'] })
page.setDefaultTimeout(10000)
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5176/'
const out = 'node_modules/.tmp/viewer-dialogs'
await fs.mkdir(out, { recursive: true })
const errors = []
page.on('pageerror', error => errors.push(error.message))

// A synthetic PCM track is sufficient to verify the native seek/trim path.
const wave = Buffer.alloc(44 + 8000 * 4 * 2)
wave.write('RIFF'); wave.writeUInt32LE(wave.length - 8, 4); wave.write('WAVEfmt ', 8)
wave.writeUInt32LE(16, 16); wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22)
wave.writeUInt32LE(8000, 24); wave.writeUInt32LE(16000, 28); wave.writeUInt16LE(2, 32); wave.writeUInt16LE(16, 34)
wave.write('data', 36); wave.writeUInt32LE(wave.length - 44, 40)
const url = 'data:audio/wav;base64,' + wave.toString('base64')
const clip = { id: 'a', name: 'クリップ1', url, duration: 4, trimStart: 1, trimEnd: 2 }
const manual = { id: 'popup-test', title: '設備の点検手順', department: '製造課', status: 'published', owner: '', tags: [], videoUrl: '', thumbnail: '', duration: '00:03', updatedAt: '2026-12-10', version: 'v1.0', reviewers: [], checks: [], approvalHistory: [],
  videoClips: [clip, { ...clip, id: 'b', name: 'クリップ2', trimStart: 2, trimEnd: 3 }],
  steps: Array.from({ length: 18 }, (_, i) => ({ id: i + 1, time: '00:01', title: '点検 ' + (i + 1), detail: '確認', ...(i === 0 ? { workNotes: { critical: '照合する', points: '印に合わせる', pastTrouble: '裏表が逆だった' } } : {}) })),
  translations: { pt: { language: 'pt', title: 'Manual de verificacao', department: 'Producao', tags: [], steps: [], translatedAt: '2026-12-10' } },
}
await page.route('**/src/manualRepository.ts*', route => route.fulfill({ contentType: 'text/javascript', body: `
  export const subscribeManuals=cb=>{cb([${JSON.stringify(manual)}]);return()=>{};};
  export const subscribeFlashTestResults=(id,cb)=>{cb([]);return()=>{};};
  export const ensureSignedIn=async()=>{};
  const noWrite=async()=>{throw Error('Unexpected production write');};
  export const saveManual=noWrite,deleteManual=noWrite,recordManualView=noWrite,recordFlashTestResult=noWrite,uploadManualVideo=noWrite,uploadManualImage=noWrite,uploadInspectionImage=noWrite;
` }))
await page.route(/https:\/\/.*(googleapis|firebasestorage)\.com\/.*/, route => route.abort())

try {
  await page.goto(base); await unlockViewer(page)
  const manager = page.getByRole('region', { name: '手順書一覧', exact: true })
  const qr = page.getByRole('dialog', { name: 'QR発行' })
  const table = page.locator('.manual-document-table')
  const view = () => manager.getByRole('button', { name: '閲覧', exact: true }).click()
  await manager.getByRole('button', { name: 'QR発行', exact: true }).click()
  await qr.locator('svg.manual-qr-code').waitFor()
  await qr.getByRole('button', { name: 'リンクをコピー' }).click()
  assert.equal(new URL(await page.evaluate(() => navigator.clipboard.readText())).searchParams.get('manual'), manual.id)
  await page.evaluate(() => { window.print = () => {} })
  await qr.getByRole('button', { name: 'QRコードを印刷' }).click()
  await page.emulateMedia({ media: 'print' })
  assert.ok(await page.locator('#manual-qr-panel svg.manual-qr-code').isVisible())
  assert.ok(!await page.locator('#manual-qr-panel .manual-qr-actions').isVisible())
  await page.pdf({ path: out + '/qr.pdf', format: 'A4' })
  await page.emulateMedia({ media: 'screen' })
  await qr.getByRole('button', { name: '閉じる', exact: true }).click()
  assert.ok(await manager.isVisible())
  await view(); await table.waitFor()
  const firstNotes = table.locator('tbody tr').first().locator('.work-notes-view')
  assert.deepEqual(await firstNotes.locator('dt').allTextContents(), ['急所', 'ポイント', '過去トラ'])
  assert.equal(await table.locator('tbody tr').nth(1).locator('.work-notes-view').count(), 0)
  await page.getByRole('button', { name: '手順確認', exact: true }).click()
  await page.locator('.library-view').waitFor()
  await page.getByRole('button', { name: '一覧', exact: true }).click()
  await view(); await table.waitFor()
  await page.getByLabel('表示言語', { exact: true }).selectOption('pt')
  const trigger = table.getByRole('button', { name: '00:01から動画を見る' }).nth(13)
  await trigger.scrollIntoViewIfNeeded()
  const position = await page.evaluate(() => scrollY)
  const address = page.url()
  await trigger.click()
  const popup = page.locator('dialog.viewer-dialog-video')
  await popup.waitFor()
  await page.waitForFunction(() => document.querySelector('.viewer-dialog-video video')?.currentTime >= 2)
  assert.match(await popup.innerText(), /2 \/ 2/)
  assert.equal(page.url(), address)
  assert.ok(await table.isVisible())
  await popup.screenshot({ path: out + '/popup-1440.png' })
  await page.keyboard.press('Escape')
  await popup.waitFor({ state: 'hidden' })
  assert.ok(Math.abs(await page.evaluate(() => scrollY) - position) <= 2)
  assert.ok(await trigger.evaluate(element => document.activeElement === element))
  assert.equal(await page.getByLabel('表示言語', { exact: true }).inputValue(), 'pt')
  await page.setViewportSize({ width: 1024, height: 768 })
  await table.waitFor()
  await trigger.click()
  await popup.waitFor()
  assert.ok(await popup.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  await popup.screenshot({ path: out + '/popup-1024.png' })
  await popup.getByRole('button', { name: '閉じる', exact: true }).click()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(base + '?manual=' + manual.id)
  await page.locator('.qr-simple-steps').waitFor()
  assert.equal(await page.locator('.qr-simple-steps .work-note-pastTrouble dd').innerText(), '裏表が逆だった')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  assert.deepEqual(errors, [])
  console.log('PASS viewer layout reset, QR dialog/copy/print, playlist boundary seek, video popup, language/scroll/focus preservation and responsive QR.')
} catch (error) {
  await page.screenshot({ path: out + '/failure.png' })
  throw error
} finally { await browser.close() }
