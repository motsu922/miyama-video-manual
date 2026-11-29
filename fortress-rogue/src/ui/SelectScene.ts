import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { effectiveTankDef } from '../combat/loadout';
import type { BattleMode, Difficulty } from '../core/types';
import { DEFAULT_DELAYS } from '../data/delays';
import { PILOTS, PILOT_LIST } from '../data/pilots';
import type { PilotId } from '../data/pilots';
import { STAGES } from '../data/stages';
import { TANKS, TANK_LIST } from '../data/tanks';
import type { Rarity, TankId } from '../data/tanks';
import { WEAPONS } from '../data/weapons';
import { limitBreakOf } from '../meta/collection';
import { persist, save } from '../meta/store';
import { barrelTextureKey, pilotTextureKey, tankTextureKey } from '../rendering/sprites';
import { services } from './services';
import type { BattleConfig } from './services';
import { COLORS, NeonButton, panel, textJP, textPX } from './widgets';

export const RARITY_COLOR: Record<Rarity, number> = { R: 0x6ab0ff, SR: 0xd77bff, SSR: 0xffd84d };

/** 出撃準備：所持している機体とパイロットから編成を選ぶ */
export class SelectScene extends Phaser.Scene {
  private mode: BattleMode = 'vsAi';
  private difficulty: Difficulty = 'normal';
  private enemyCount = 1;
  private stageId = 'random';
  private detail!: Phaser.GameObjects.Container;
  private tankCards: { g: Phaser.GameObjects.Graphics; id: TankId; x: number; y: number }[] = [];
  private pilotCards: { g: Phaser.GameObjects.Graphics; id: PilotId; x: number; y: number }[] = [];

  constructor() {
    super('Select');
  }

  init(data: { mode?: BattleMode; config?: BattleConfig }) {
    this.mode = data.mode ?? data.config?.mode ?? 'vsAi';
    if (data.config) {
      this.difficulty = data.config.difficulty;
      this.enemyCount = data.config.enemyCount;
      this.stageId = data.config.stageId;
    }
    this.tankCards = [];
    this.pilotCards = [];
  }

  create() {
    services.bg?.setTheme('skyRuins');
    const veil = this.add.graphics();
    veil.fillStyle(0x05060f, 0.62);
    veil.fillRect(0, 0, 1280, 720);
    textPX(this, 24, 18, 'HANGAR', 22, COLORS.cyan);
    textJP(this, 24, 48, `出撃準備 ─ ${this.mode === 'vsAi' ? 'AI対戦' : '練習モード（予測弾道表示・反撃しない標的）'}`, 18, COLORS.text);
    this.coinLabel();

    // 機体（3x3）
    textJP(this, 24, 78, '機体', 15, COLORS.dim);
    TANK_LIST.forEach((def, i) => {
      const x = 24 + (i % 3) * 160;
      const y = 98 + Math.floor(i / 3) * 106;
      const g = this.add.graphics();
      this.tankCards.push({ g, id: def.id, x, y });
      const owned = !!save.tanks[def.id];
      const img = this.add.image(x + 76, y + 64, tankTextureKey(def.id, 0, 0)).setOrigin(0.5, 1).setScale(2);
      if (!owned) img.setTint(0x000000).setAlpha(0.6);
      textJP(this, x + 76, y + 70, owned ? def.name : '？？？', 12, owned ? COLORS.text : COLORS.dim).setOrigin(0.5, 0);
      textPX(this, x + 8, y + 7, def.rarity, 9, RARITY_COLOR[def.rarity]);
      const lb = limitBreakOf(save.tanks[def.id]);
      if (lb > 0) textPX(this, x + 146, y + 7, `+${lb}`, 9, COLORS.yellow).setOrigin(1, 0);
      const zone = this.add.zone(x + 76, y + 50, 152, 100).setInteractive({ useHandCursor: owned });
      zone.on('pointerdown', () => {
        if (!owned) return;
        audio.resume();
        audio.select();
        save.selectedTank = def.id;
        persist();
        this.refresh();
      });
      zone.setName(`tank-${def.id}`);
    });

    // パイロット（横一列）
    textJP(this, 24, 424, 'パイロット', 15, COLORS.dim);
    PILOT_LIST.forEach((pl, i) => {
      const x = 24 + i * 76;
      const y = 444;
      const g = this.add.graphics();
      this.pilotCards.push({ g, id: pl.id, x, y });
      const owned = !!save.pilots[pl.id];
      const img = this.add.image(x + 35, y + 35, pilotTextureKey(pl.id)).setScale(2);
      if (!owned) img.setTint(0x000000).setAlpha(0.55);
      textPX(this, x + 4, y + 4, pl.rarity, 7, RARITY_COLOR[pl.rarity]);
      const lb = limitBreakOf(save.pilots[pl.id]);
      if (lb > 0) textPX(this, x + 66, y + 4, `+${lb}`, 7, COLORS.yellow).setOrigin(1, 0);
      const zone = this.add.zone(x + 35, y + 35, 70, 70).setInteractive({ useHandCursor: owned });
      zone.on('pointerdown', () => {
        if (!owned) return;
        audio.resume();
        audio.select();
        save.selectedPilot = pl.id;
        persist();
        this.refresh();
      });
      zone.setName(`pilot-${pl.id}`);
    });
    textJP(this, 790, 470, '未入手の機体・パイロットは\nガチャで入手できます', 14, COLORS.dim, { align: 'left' });

    this.detail = this.add.container(0, 0);
    this.buildOptions();

    new NeonButton(this, 120, 682, { w: 200, h: 54, label: '戻る', size: 22, accent: COLORS.magenta, onPress: () => this.scene.start('Title') });
    new NeonButton(this, 870, 682, {
      w: 200,
      h: 54,
      label: 'ガチャ',
      sub: 'GACHA',
      size: 22,
      accent: COLORS.yellow,
      onPress: () => this.scene.start('Gacha', { back: { scene: 'Select', data: { mode: this.mode } } }),
    });
    new NeonButton(this, 1130, 682, { w: 240, h: 58, label: '出撃', sub: 'SORTIE', size: 26, accent: COLORS.red, onPress: () => this.start() }).setName('sortie');

    const kb = this.input.keyboard;
    kb?.on('keydown-ENTER', () => this.start());
    kb?.on('keydown-ESC', () => this.scene.start('Title'));
    this.refresh();
  }

  private coinLabel() {
    textPX(this, 1256, 22, `${save.coins}`, 16, COLORS.yellow).setOrigin(1, 0);
    textJP(this, 1256, 46, '所持コア', 13, COLORS.dim).setOrigin(1, 0);
  }

  private buildOptions() {
    const oy = 562;
    panel(this, 16, oy - 26, 1248, 76, COLORS.line, 0.85);
    let ox = 36;
    if (this.mode === 'vsAi') {
      textJP(this, ox, oy - 8, '難易度', 15, COLORS.dim);
      const diffs: Difficulty[] = ['easy', 'normal', 'hard'];
      const btns: NeonButton[] = [];
      diffs.forEach((d, k) => {
        const b = new NeonButton(this, ox + 104 + k * 100, oy + 12, {
          w: 92,
          h: 48,
          label: d.toUpperCase(),
          font: 'px',
          size: 11,
          accent: [COLORS.green, COLORS.yellow, COLORS.red][k],
          onPress: () => {
            this.difficulty = d;
            btns.forEach((x, j) => x.setSelected(diffs[j] === d));
          },
        });
        b.setSelected(this.difficulty === d);
        btns.push(b);
      });
      ox += 410;
      textJP(this, ox, oy - 8, '敵数', 15, COLORS.dim);
      const cb: NeonButton[] = [];
      [1, 2].forEach((n, k) => {
        const b = new NeonButton(this, ox + 78 + k * 72, oy + 12, {
          w: 64,
          h: 48,
          label: `${n}`,
          font: 'px',
          size: 14,
          onPress: () => {
            this.enemyCount = n;
            cb.forEach((x, j) => x.setSelected(j + 1 === n));
          },
        });
        b.setSelected(this.enemyCount === n);
        cb.push(b);
      });
      ox += 240;
    }
    textJP(this, ox, oy - 8, 'ステージ', 15, COLORS.dim);
    const stageIds = ['random', ...STAGES.map((s) => s.id)];
    const stageNames = ['ランダム', ...STAGES.map((s) => s.name)];
    const sb: NeonButton[] = [];
    stageIds.forEach((id, k) => {
      const b = new NeonButton(this, ox + 116 + k * 116, oy + 12, {
        w: 110,
        h: 48,
        label: stageNames[k],
        size: 13,
        accent: COLORS.cyan,
        onPress: () => {
          this.stageId = id;
          sb.forEach((x, j) => x.setSelected(stageIds[j] === id));
        },
      });
      b.setSelected(this.stageId === id);
      sb.push(b);
    });
  }

  /** 選択中の機体・パイロットの表示を更新 */
  private refresh() {
    for (const c of this.tankCards) {
      const sel = c.id === save.selectedTank;
      const owned = !!save.tanks[c.id];
      const col = RARITY_COLOR[TANKS[c.id].rarity];
      c.g.clear();
      c.g.fillStyle(sel ? 0x1c2446 : 0x0f1226, owned ? 0.92 : 0.6);
      c.g.fillRoundedRect(c.x, c.y, 152, 100, 6);
      if (sel) {
        c.g.lineStyle(6, col, 0.25);
        c.g.strokeRoundedRect(c.x - 3, c.y - 3, 158, 106, 8);
      }
      c.g.lineStyle(2, sel ? col : owned ? COLORS.line : 0x1a1e30, 1);
      c.g.strokeRoundedRect(c.x, c.y, 152, 100, 6);
      c.g.setDepth(-1);
    }
    for (const c of this.pilotCards) {
      const sel = c.id === save.selectedPilot;
      const owned = !!save.pilots[c.id];
      const col = RARITY_COLOR[PILOTS[c.id].rarity];
      c.g.clear();
      c.g.fillStyle(sel ? 0x1c2446 : 0x0f1226, owned ? 0.92 : 0.6);
      c.g.fillRoundedRect(c.x, c.y, 70, 70, 6);
      c.g.lineStyle(sel ? 3 : 2, sel ? col : owned ? COLORS.line : 0x1a1e30, 1);
      c.g.strokeRoundedRect(c.x, c.y, 70, 70, 6);
      c.g.setDepth(-1);
    }
    this.drawDetail();
  }

  private drawDetail() {
    const d = this.detail;
    d.removeAll(true);
    const tank = TANKS[save.selectedTank];
    const pilot = PILOTS[save.selectedPilot];
    const tlb = limitBreakOf(save.tanks[tank.id]);
    const plb = limitBreakOf(save.pilots[pilot.id]);
    const eff = effectiveTankDef(tank.id, pilot.id, tlb, plb);
    const x0 = 510;
    const y0 = 78;
    const col = RARITY_COLOR[tank.rarity];
    const g = this.add.graphics();
    g.fillStyle(0x10142c, 0.92);
    g.fillRoundedRect(x0, y0, 754, 338, 8);
    g.lineStyle(2, col, 0.9);
    g.strokeRoundedRect(x0, y0, 754, 338, 8);
    g.fillStyle(col, 0.12);
    g.fillRect(x0 + 2, y0 + 2, 300, 334);
    d.add(g);
    // 機体プレビュー（整数倍拡大）
    const px = x0 + 150;
    const py = y0 + 150;
    d.add(this.add.image(px + tank.barrel.pivotX * 4, py + tank.barrel.pivotY * 4, barrelTextureKey(tank.id, 0)).setOrigin(1 / (tank.barrel.length + 2), 0.5).setScale(4).setRotation(-0.55));
    d.add(this.add.image(px, py, tankTextureKey(tank.id, 0, 0)).setOrigin(0.5, 1).setScale(4));
    d.add(textPX(this, x0 + 14, y0 + 12, tank.rarity, 14, col));
    d.add(textJP(this, px, y0 + 170, tank.name, 24, col).setOrigin(0.5, 0));
    d.add(textPX(this, px, y0 + 204, `${tank.nameEn}${tlb ? `  +${tlb}` : ''}`, 10, COLORS.dim).setOrigin(0.5, 0));
    d.add(textJP(this, px, y0 + 224, tank.role, 15, COLORS.text).setOrigin(0.5, 0));
    d.add(textJP(this, px, y0 + 252, tank.description, 13, COLORS.dim, { wordWrap: { width: 270, useAdvancedWrap: true }, align: 'center' }).setOrigin(0.5, 0));

    // 実効性能（パイロット補正込み）
    const sx = x0 + 324;
    d.add(textJP(this, sx, y0 + 14, '性能（補正込み）', 14, COLORS.dim));
    const row = (k: number, label: string, base: string, val: string, up: boolean, down = false) => {
      const yy = y0 + 42 + k * 30;
      d.add(textJP(this, sx, yy, label, 16, COLORS.text));
      d.add(textPX(this, sx + 168, yy + 3, val, 12, up || down ? COLORS.green : COLORS.text).setOrigin(1, 0));
      if (up || down) d.add(textPX(this, sx + 172, yy + 5, `(${base})`, 8, COLORS.dim));
    };
    const fmt = (v: number) => v.toFixed(2);
    row(0, 'HP', `${tank.maxHp}`, `${eff.maxHp}`, eff.maxHp > tank.maxHp);
    row(1, '火力', `×${fmt(tank.firepower)}`, `×${fmt(eff.firepower)}`, eff.firepower > tank.firepower + 1e-9);
    row(2, '移動力', `${tank.moveRange}px`, `${eff.moveRange}px`, eff.moveRange > tank.moveRange);
    row(3, 'ディレイ', `×${fmt(tank.delayMult)}`, `×${fmt(eff.delayMult)}`, false, eff.delayMult < tank.delayMult - 1e-9);
    row(4, '地形破壊', `×${fmt(tank.craterMult)}`, `×${fmt(eff.craterMult)}`, eff.craterMult > tank.craterMult + 1e-9);
    const wy = y0 + 200;
    d.add(textJP(this, sx, wy, '使用可能武器（ディレイ）', 13, COLORS.dim));
    tank.weapons.forEach((wid, k) => {
      const w = WEAPONS[wid];
      d.add(textJP(this, sx, wy + 22 + k * 22, w.name, 14, COLORS.text));
      d.add(textPX(this, sx + 168, wy + 25 + k * 22, `D${Math.round(DEFAULT_DELAYS[w.delayKey] * eff.delayMult)}`, 9, COLORS.yellow).setOrigin(1, 0));
    });

    // パイロット
    const pxx = x0 + 650;
    const pcol = RARITY_COLOR[pilot.rarity];
    const pg = this.add.graphics();
    pg.fillStyle(0x0a0d1e, 1);
    pg.fillRoundedRect(pxx - 58, y0 + 14, 116, 116, 6);
    pg.lineStyle(2, pcol, 1);
    pg.strokeRoundedRect(pxx - 58, y0 + 14, 116, 116, 6);
    d.add(pg);
    d.add(this.add.image(pxx, y0 + 72, pilotTextureKey(pilot.id)).setScale(3));
    d.add(textPX(this, pxx - 52, y0 + 20, pilot.rarity, 9, pcol));
    d.add(textJP(this, pxx, y0 + 138, `${pilot.name}${plb ? ` +${plb}` : ''}`, 20, pcol).setOrigin(0.5, 0));
    d.add(textJP(this, pxx, y0 + 164, pilot.title, 13, COLORS.dim).setOrigin(0.5, 0));
    d.add(textJP(this, pxx, y0 + 188, `【${pilot.skillName}】`, 14, COLORS.text).setOrigin(0.5, 0));
    d.add(textJP(this, pxx, y0 + 210, pilot.skillText, 13, COLORS.green, { wordWrap: { width: 190, useAdvancedWrap: true }, align: 'center' }).setOrigin(0.5, 0));
    d.add(textJP(this, pxx, y0 + 262, `「${pilot.quote}」`, 12, COLORS.dim, { wordWrap: { width: 190, useAdvancedWrap: true }, align: 'center' }).setOrigin(0.5, 0));
  }

  private start() {
    audio.resume();
    audio.select();
    const config: BattleConfig = {
      mode: this.mode,
      playerTank: save.selectedTank,
      pilotId: save.selectedPilot,
      difficulty: this.difficulty,
      enemyCount: this.mode === 'practice' ? 1 : this.enemyCount,
      stageId: this.stageId,
    };
    this.scene.start('Battle', { config });
  }
}
