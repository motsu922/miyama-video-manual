import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/** ゲーム内の論理座標(1280x720)を画面座標に変換してクリック */
async function tapLogical(page: Page, x: number, y: number) {
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('canvas not found');
  await page.mouse.click(box.x + (x / 1280) * box.width, box.y + (y / 720) * box.height);
}

type Snap = { phase: string; isPlayerTurn: boolean; angle: number; power: number; solid: number; turn: number; tick: number; result: string | null; weapon: string };

async function snap(page: Page): Promise<Snap | null> {
  return page.evaluate(() => {
    const s = (window as unknown as { __battleScene?: any }).__battleScene;
    if (!s?.battle || !s.sys.isActive()) return null;
    const b = s.battle;
    const me = b.tanks[0];
    return { phase: b.phase, isPlayerTurn: s.isPlayerTurn, angle: me.angle, power: me.power, solid: b.terrain.countSolid(), turn: b.turn, tick: b.tick, result: b.result, weapon: me.weaponId };
  });
}

async function lowQuality(page: Page) {
  await page.addInitScript(() => localStorage.setItem('fortress-rogue.settings.v1', JSON.stringify({ quality: 'low', bgm: false })));
}

async function startBattle(page: Page, mode: 'vsAi' | 'practice', query = '') {
  await page.goto('/' + query);
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await tapLogical(page, 640, mode === 'vsAi' ? 318 : 404);
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Select'));
  await tapLogical(page, 1130, 676);
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
}

test('タイトル→機体選択→戦闘画面が表示され、3D背景と戦闘キャンバスが共存する', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => (window as unknown as { __game?: any }).__game?.scene.isActive('Title'));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'e2e/screenshots/title.png' });
  await tapLogical(page, 640, 318);
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'e2e/screenshots/select.png' });
  // 3機体を順に選択できる
  for (const x of [640, 1055, 225]) await tapLogical(page, x, 300);
  await tapLogical(page, 1130, 676);
  await page.waitForFunction(() => (window as unknown as { __battleScene?: any }).__battleScene?.battle);
  await page.waitForTimeout(2500);
  await expect(page.locator('#bg')).toBeVisible();
  await expect(page.locator('#game canvas')).toBeVisible();
  await page.screenshot({ path: 'e2e/screenshots/battle.png' });
});

test('プレイヤー操作：角度・パワー・武器を変えて発射すると地形が破壊されターンが進む', async ({ page }) => {
  await lowQuality(page);
  await startBattle(page, 'vsAi', '?speed=3');
  await expect.poll(async () => (await snap(page))?.isPlayerTurn, { timeout: 90_000 }).toBe(true);
  const before = (await snap(page))!;
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await tapLogical(page, 756, 668); // パワー＋
  await tapLogical(page, 1038, 644); // 地形破壊弾
  const adjusted = (await snap(page))!;
  expect(adjusted.angle).toBe(before.angle + 2);
  expect(adjusted.power).toBe(before.power + 1);
  expect(adjusted.weapon).toBe('terrain');
  await tapLogical(page, 1172, 628); // 発射
  await expect.poll(async () => (await snap(page))?.phase).not.toBe('aiming');
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'e2e/screenshots/battle-shot.png' });
  await expect.poll(async () => (await snap(page))!.turn, { timeout: 60_000 }).toBeGreaterThan(before.turn);
  expect((await snap(page))!.solid).toBeLessThan(before.solid);
});

test('練習モード：予測弾道を切り替えられ、標的は反撃しない', async ({ page }) => {
  await lowQuality(page);
  await startBattle(page, 'practice', '?speed=3');
  await expect.poll(async () => (await snap(page))?.isPlayerTurn, { timeout: 60_000 }).toBe(true);
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'e2e/screenshots/practice.png' });
  const show = () => page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.showPrediction);
  expect(await show()).toBe(true);
  await tapLogical(page, 790, 32);
  expect(await show()).toBe(false);
  await page.keyboard.press('Enter'); // ターン終了 → 標的のターン → 再びプレイヤー
  await expect.poll(async () => (await snap(page))!.turn, { timeout: 30_000 }).toBeGreaterThanOrEqual(3);
  const hp = await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.battle.tanks[0].hp);
  expect(hp).toBe(await page.evaluate(() => (window as unknown as { __battleScene: any }).__battleScene.battle.tanks[0].maxHp));
});

test('AI同士の自動対戦（?auto=1）で勝敗が決まりリザルト画面が出る', async ({ page }) => {
  await lowQuality(page);
  await startBattle(page, 'vsAi', '?auto=1&speed=6');
  await page.waitForFunction(() => !!(window as unknown as { __result?: unknown }).__result, null, { timeout: 220_000 });
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => (window as unknown as { __result: { result: string } }).__result.result);
  expect(['victory', 'defeat']).toContain(r);
  await page.screenshot({ path: 'e2e/screenshots/result.png' });
});

test.describe('スマートフォン横画面', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  test('タッチ操作で戦闘を進められる', async ({ page }) => {
    await lowQuality(page);
    await startBattle(page, 'practice', '?speed=3');
    await expect.poll(async () => (await snap(page))?.isPlayerTurn, { timeout: 60_000 }).toBe(true);
    const box = (await page.locator('#game canvas').boundingBox())!;
    expect(box.width).toBeGreaterThan(680); // 横画面にフィット
    const before = (await snap(page))!;
    await page.touchscreen.tap(box.x + (386 / 1280) * box.width, box.y + (668 / 720) * box.height); // 角度＋
    expect((await snap(page))!.angle).toBe(before.angle + 1);
    await page.touchscreen.tap(box.x + (1172 / 1280) * box.width, box.y + (628 / 720) * box.height); // 発射
    await expect.poll(async () => (await snap(page))?.phase).not.toBe('aiming');
    await page.waitForTimeout(600);
    await page.screenshot({ path: 'e2e/screenshots/mobile.png' });
  });
});
