import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { Rng } from '../core/rng';
import { BANNERS, GACHA } from '../data/gacha';
import type { BannerId } from '../data/gacha';
import { PILOTS } from '../data/pilots';
import type { PilotId } from '../data/pilots';
import { TANKS } from '../data/tanks';
import type { Rarity, TankId } from '../data/tanks';
import { Effects } from '../effects/effects';
import { pull } from '../meta/gacha';
import type { PullResult } from '../meta/gacha';
import { persist, save } from '../meta/store';
import { pilotTextureKey, tankTextureKey } from '../rendering/sprites';
import { RARITY_COLOR } from './SelectScene';
import { services } from './services';
import { COLORS, NeonButton, css, panel, textJP, textPX } from './widgets';

const RARITY_LABEL: Record<Rarity, string> = { R: 'R', SR: 'SR', SSR: 'SSR' };

/** ガチャ乱数（演出用ではなく抽選用。端末ごとに異なるシード） */
function gachaRng(): Rng {
  let seed = Date.now() >>> 0;
  try {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    seed = a[0];
  } catch {
    /* Date.now で代用 */
  }
  return new Rng(seed);
}

export class GachaScene extends Phaser.Scene {
  private banner: BannerId = 'pilot';
  private back: { scene: string; data?: object } = { scene: 'Title' };
  private ui!: Phaser.GameObjects.Container;
  private overlay: Phaser.GameObjects.Container | null = null;
  private fx!: Effects;
  private rng = gachaRng();
  private skip: (() => void) | null = null;

  constructor() {
    super('Gacha');
  }

  init(data: { back?: { scene: string; data?: object }; banner?: BannerId }) {
    if (data.back) this.back = data.back;
    if (data.banner) this.banner = data.banner;
    this.overlay = null;
  }

  create() {
    services.bg?.setTheme('twilightHighland');
    const veil = this.add.graphics();
    veil.fillStyle(0x05060f, 0.55);
    veil.fillRect(0, 0, 1280, 720);
    this.fx = new Effects(this, 600);
    this.ui = this.add.container(0, 0);
    this.drawUi();
    this.input.keyboard?.on('keydown-ESC', () => this.leave());
    (window as unknown as { __gacha?: GachaScene }).__gacha = this;
  }

  update(_t: number, dms: number) {
    this.fx.update(Math.min(50, dms) / 1000);
  }

  private leave() {
    if (this.overlay) return;
    this.scene.start(this.back.scene, this.back.data);
  }

  private drawUi() {
    const u = this.ui;
    u.removeAll(true);
    u.add(textPX(this, 24, 18, 'GACHA', 26, COLORS.yellow).setShadow(0, 0, css(COLORS.yellow), 12, true, true));
    u.add(textJP(this, 24, 52, '機体とパイロットを入手する', 16, COLORS.text));
    u.add(textPX(this, 1256, 20, `${save.coins}`, 20, COLORS.yellow).setOrigin(1, 0));
    u.add(textJP(this, 1256, 48, '所持コア（AI対戦で獲得）', 13, COLORS.dim).setOrigin(1, 0));

    // バナー切替タブ
    (['pilot', 'tank'] as BannerId[]).forEach((b, i) => {
      const btn = new NeonButton(this, 390 + i * 250, 40, {
        w: 236,
        h: 52,
        label: BANNERS[b].name,
        sub: BANNERS[b].nameEn,
        size: 18,
        accent: b === 'pilot' ? COLORS.magenta : COLORS.cyan,
        onPress: () => {
          this.banner = b;
          this.drawUi();
        },
      });
      btn.setSelected(this.banner === b).setName(`banner-${b}`);
      u.add(btn);
    });

    const b = this.banner;
    const accent = b === 'pilot' ? COLORS.magenta : COLORS.cyan;
    u.add(panel(this, 40, 90, 1200, 470, accent, 0.9));
    u.add(textJP(this, 70, 108, BANNERS[b].description, 16, COLORS.text));
    u.add(textPX(this, 70, 138, 'PICK UP  SSR', 12, COLORS.yellow));

    // SSR ピックアップ表示
    const ssr = b === 'pilot' ? Object.values(PILOTS).filter((p) => p.rarity === 'SSR') : Object.values(TANKS).filter((t) => t.rarity === 'SSR');
    ssr.forEach((it, i) => {
      const cx = 250 + i * 330;
      const cy = 290;
      const g = this.add.graphics();
      g.fillStyle(0x161230, 0.95);
      g.fillRoundedRect(cx - 140, cy - 120, 280, 250, 10);
      g.lineStyle(3, RARITY_COLOR.SSR, 0.9);
      g.strokeRoundedRect(cx - 140, cy - 120, 280, 250, 10);
      u.add(g);
      const owned = b === 'pilot' ? !!save.pilots[it.id as PilotId] : !!save.tanks[it.id as TankId];
      if (b === 'pilot') u.add(this.add.image(cx, cy - 20, pilotTextureKey(it.id)).setScale(5));
      else u.add(this.add.image(cx, cy + 30, tankTextureKey(it.id as TankId, 0, 0)).setOrigin(0.5, 1).setScale(5));
      u.add(textJP(this, cx, cy + 70, it.name, 20, RARITY_COLOR.SSR).setOrigin(0.5, 0));
      const sub = b === 'pilot' ? PILOTS[it.id as PilotId].skillText : TANKS[it.id as TankId].role;
      u.add(textJP(this, cx, cy + 98, sub, 13, COLORS.dim).setOrigin(0.5, 0));
      if (owned) u.add(textPX(this, cx + 132, cy - 112, 'OWNED', 9, COLORS.green).setOrigin(1, 0));
    });

    const rates = `提供割合  SSR ${(GACHA.rates.SSR * 100).toFixed(0)}% / SR ${(GACHA.rates.SR * 100).toFixed(0)}% / R ${(GACHA.rates.R * 100).toFixed(0)}%   10連はSR以上1枠確定`;
    u.add(textJP(this, 70, 486, rates, 14, COLORS.dim));
    const left = GACHA.pity - save.pity[b];
    u.add(textJP(this, 70, 512, `SSR確定まで あと ${left} 回（天井 ${GACHA.pity} 回）   重複は限界突破（最大+4）→ 以降はコアに変換`, 14, COLORS.dim));

    const one = new NeonButton(this, 640 - 170, 628, {
      w: 300,
      h: 76,
      label: '1回 引く',
      sub: `${GACHA.costSingle} CORE`,
      size: 24,
      accent,
      onPress: () => this.doPull(1),
    });
    const ten = new NeonButton(this, 640 + 170, 628, {
      w: 300,
      h: 76,
      label: '10連 引く',
      sub: `${GACHA.costTen} CORE`,
      size: 24,
      accent: COLORS.yellow,
      fill: 0x2a2410,
      onPress: () => this.doPull(10),
    });
    one.setEnabled(save.coins >= GACHA.costSingle).setName('pull-1');
    ten.setEnabled(save.coins >= GACHA.costTen).setName('pull-10');
    u.add([one, ten]);
    if (save.coins < GACHA.costSingle) u.add(textJP(this, 640, 682, 'コアが足りません。AI対戦で勝利すると獲得できます。', 15, COLORS.red).setOrigin(0.5, 0));
    u.add(new NeonButton(this, 120, 650, { w: 180, h: 54, label: '戻る', size: 22, accent: COLORS.magenta, onPress: () => this.leave() }));
    u.add(
      new NeonButton(this, 1160, 650, {
        w: 180,
        h: 54,
        label: '編成へ',
        size: 20,
        accent: COLORS.cyan,
        onPress: () => this.scene.start('Select', { mode: 'vsAi' }),
      }),
    );
  }

  private doPull(count: 1 | 10) {
    if (this.overlay) return;
    audio.resume();
    const res = pull(save, this.banner, count, this.rng);
    if (!res) return;
    persist();
    this.playReveal(res);
  }

  // ---------- 演出 ----------
  private playReveal(results: PullResult[]) {
    const o = this.add.container(0, 0).setDepth(100);
    this.overlay = o;
    const dim = this.add.rectangle(640, 360, 1280, 720, 0x02030a, 0.88);
    o.add(dim);
    const best: Rarity = results.some((r) => r.rarity === 'SSR') ? 'SSR' : results.some((r) => r.rarity === 'SR') ? 'SR' : 'R';
    const col = RARITY_COLOR[best];
    // カプセル降下
    const glow = this.add.image(640, -60, 'fx_glow').setTint(col).setScale(2.2).setBlendMode(Phaser.BlendModes.ADD);
    const core = this.add.image(640, -60, 'fx_core').setScale(1.2);
    o.add([glow, core]);
    audio.capsule();
    let revealed = false;
    const cards: Phaser.GameObjects.Container[] = [];
    const finish = () => {
      if (revealed) return;
      revealed = true;
      this.tweens.killTweensOf([glow, core]);
      glow.destroy();
      core.destroy();
      this.fx.explosion(640, 330, best === 'SSR' ? 90 : 60, col, [], 0);
      if (best === 'SSR') this.fx.perfect(640, 330);
      this.cameras.main.flash(180, 255, 255, 255);
      this.showCards(results, o, cards);
    };
    this.skip = () => {
      if (!revealed) finish();
      else cards.forEach((c) => c.getData('flip')?.());
    };
    // 画面タップで演出スキップ（下のバナーUIへの入力は遮断）
    this.ui.each((c: Phaser.GameObjects.GameObject) => c.input && c.disableInteractive());
    const onTap = () => this.skip?.();
    this.input.on('pointerdown', onTap);
    o.once(Phaser.GameObjects.Events.DESTROY, () => this.input.off('pointerdown', onTap));
    this.tweens.add({ targets: [glow, core], y: 330, duration: 700, ease: 'Quad.in', onComplete: () => {
      // レア度に応じて色が変化する“溜め”
      this.tweens.add({ targets: glow, scale: best === 'R' ? 3 : 4.5, duration: best === 'SSR' ? 700 : 350, yoyo: true, onComplete: finish });
      if (best !== 'R') this.cameras.main.shake(best === 'SSR' ? 700 : 300, 0.006);
    } });
  }

  private showCards(results: PullResult[], o: Phaser.GameObjects.Container, cards: Phaser.GameObjects.Container[]) {
    const single = results.length === 1;
    const cw = single ? 300 : 220;
    const ch = single ? 360 : 250;
    results.forEach((r, i) => {
      const x = single ? 640 : 172 + (i % 5) * 234;
      const y = single ? 330 : 190 + Math.floor(i / 5) * 268;
      const c = this.makeCard(r, cw, ch);
      c.setPosition(x, y).setScale(0, 1);
      o.add(c);
      cards.push(c);
      let flipped = false;
      const flip = () => {
        if (flipped) return;
        flipped = true;
        this.tweens.add({ targets: c, scaleX: 1, duration: 160, ease: 'Back.out' });
        audio.reveal(r.rarity);
        if (r.rarity !== 'R') this.fx.splitBurst(x, y, RARITY_COLOR[r.rarity]);
        if (r.rarity === 'SSR') this.fx.perfect(x, y);
      };
      c.setData('flip', flip);
      this.time.delayedCall(single ? 100 : 140 * i + 80, flip);
    });
    this.time.delayedCall(single ? 500 : 140 * results.length + 400, () => {
      const ok = new NeonButton(this, 640, single ? 640 : 668, {
        w: 260,
        h: 58,
        label: 'OK',
        font: 'px',
        size: 18,
        accent: COLORS.cyan,
        onPress: () => {
          o.destroy(true);
          this.overlay = null;
          this.skip = null;
          this.drawUi();
        },
      });
      ok.setName('gacha-ok');
      o.add(ok);
    });
  }

  private makeCard(r: PullResult, w: number, h: number) {
    const c = this.add.container(0, 0);
    const col = RARITY_COLOR[r.rarity];
    const g = this.add.graphics();
    if (r.rarity !== 'R') {
      g.lineStyle(10, col, 0.25);
      g.strokeRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, 12);
    }
    g.fillStyle(r.rarity === 'SSR' ? 0x2a2210 : r.rarity === 'SR' ? 0x24123a : 0x101a30, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 10);
    g.fillStyle(col, 0.15);
    g.fillRoundedRect(-w / 2 + 4, -h / 2 + 4, w - 8, h * 0.58, 8);
    g.lineStyle(3, col, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 10);
    c.add(g);
    const big = w > 250;
    const isPilot = r.banner === 'pilot';
    const name = isPilot ? PILOTS[r.id as PilotId].name : TANKS[r.id as TankId].name;
    const sub = isPilot ? PILOTS[r.id as PilotId].title : TANKS[r.id as TankId].role;
    if (isPilot) c.add(this.add.image(0, -h * 0.2, pilotTextureKey(r.id)).setScale(big ? 5 : 3));
    else c.add(this.add.image(0, -h * 0.06, tankTextureKey(r.id as TankId, 0, 0)).setOrigin(0.5, 1).setScale(big ? 5 : 3));
    c.add(textPX(this, -w / 2 + 12, -h / 2 + 10, RARITY_LABEL[r.rarity], big ? 18 : 13, col));
    c.add(textJP(this, 0, h * 0.14, name, big ? 26 : 17, col).setOrigin(0.5, 0));
    c.add(textJP(this, 0, h * 0.14 + (big ? 36 : 26), sub, big ? 15 : 12, COLORS.dim).setOrigin(0.5, 0));
    let tag = '';
    let tagCol: number = COLORS.text;
    if (r.isNew) {
      tag = 'NEW!';
      tagCol = COLORS.yellow;
    } else if (r.limitBreak !== null) {
      tag = `限界突破 +${r.limitBreak}`;
      tagCol = COLORS.green;
    } else {
      tag = `+${r.refund} コア`;
      tagCol = COLORS.cyan;
    }
    const isPx = /^[\x20-\x7e]+$/.test(tag);
    c.add((isPx ? textPX : textJP)(this, 0, h / 2 - (big ? 40 : 30), tag, isPx ? (big ? 16 : 12) : big ? 18 : 14, tagCol).setOrigin(0.5, 0));
    if (isPilot && big) c.add(textJP(this, 0, h * 0.14 + 62, `【${PILOTS[r.id as PilotId].skillName}】${PILOTS[r.id as PilotId].skillText}`, 13, COLORS.green, { wordWrap: { width: w - 20, useAdvancedWrap: true }, align: 'center' }).setOrigin(0.5, 0));
    if (r.pity) c.add(textPX(this, w / 2 - 10, -h / 2 + 12, 'PITY', 9, COLORS.yellow).setOrigin(1, 0));
    return c;
  }
}
