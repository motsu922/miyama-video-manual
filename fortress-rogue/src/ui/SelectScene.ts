import Phaser from 'phaser';
import { audio } from '../audio/audio';
import type { BattleMode, Difficulty } from '../core/types';
import { DEFAULT_DELAYS } from '../data/delays';
import { STAGES } from '../data/stages';
import { TANK_LIST } from '../data/tanks';
import type { TankId } from '../data/tanks';
import { WEAPONS } from '../data/weapons';
import { barrelTextureKey, tankTextureKey } from '../rendering/sprites';
import { services } from './services';
import type { BattleConfig } from './services';
import { COLORS, NeonButton, css, panel, textJP, textPX } from './widgets';

const ACCENTS = [COLORS.cyan, COLORS.yellow, COLORS.magenta];

export class SelectScene extends Phaser.Scene {
  private mode: BattleMode = 'vsAi';
  private selected = 0;
  private difficulty: Difficulty = 'normal';
  private enemyCount = 1;
  private stageId = 'random';
  private cards: { g: Phaser.GameObjects.Graphics; x: number; accent: number }[] = [];

  constructor() {
    super('Select');
  }

  init(data: { mode?: BattleMode; config?: BattleConfig }) {
    this.mode = data.mode ?? data.config?.mode ?? 'vsAi';
    if (data.config) {
      this.selected = Math.max(0, TANK_LIST.findIndex((t) => t.id === data.config!.playerTank));
      this.difficulty = data.config.difficulty;
      this.enemyCount = data.config.enemyCount;
      this.stageId = data.config.stageId;
    }
    this.cards = [];
  }

  create() {
    services.bg?.setTheme('skyRuins');
    const veil = this.add.graphics();
    veil.fillStyle(0x05060f, 0.55);
    veil.fillRect(0, 0, 1280, 720);
    textPX(this, 40, 30, 'SELECT TANK', 24, COLORS.cyan);
    textJP(this, 40, 64, `機体選択 ─ ${this.mode === 'vsAi' ? 'AI対戦' : '練習モード（予測弾道表示・反撃しない標的）'}`, 20, COLORS.text);

    TANK_LIST.forEach((def, i) => {
      const x = 225 + i * 415;
      const y = 110;
      const accent = ACCENTS[i];
      const g = this.add.graphics();
      this.cards.push({ g, x, accent });
      const zone = this.add.zone(x, y + 205, 390, 410).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => {
        audio.resume();
        audio.select();
        this.selected = i;
        this.drawCards();
      });
      // プレビュー（整数倍拡大）
      const px = x;
      const py = y + 150;
      this.add.image(px, py, tankTextureKey(def.id, 0, 0)).setOrigin(0.5, 1).setScale(4).setDepth(2);
      this.add
        .image(px + def.barrel.pivotX * 4, py + def.barrel.pivotY * 4, barrelTextureKey(def.id, 0))
        .setOrigin(1 / (def.barrel.length + 2), 0.5)
        .setScale(4)
        .setRotation(-0.55)
        .setDepth(1);
      textJP(this, x, y + 168, def.name, 26, accent).setOrigin(0.5, 0);
      textPX(this, x, y + 202, `${def.nameEn} / ${def.role}`, 11, COLORS.dim).setOrigin(0.5, 0);
      const stats: [string, number, string][] = [
        ['HP', def.ratings.hp, `${def.maxHp}`],
        ['火力', def.ratings.power, `×${def.firepower.toFixed(2)}`],
        ['移動力', def.ratings.mobility, `${def.moveRange}px`],
        ['ディレイ', def.ratings.delay, def.delayTrait],
      ];
      const sg = this.add.graphics();
      stats.forEach(([label, rating, val], k) => {
        const yy = y + 228 + k * 26;
        textJP(this, x - 175, yy, label, 16, COLORS.text);
        for (let s = 0; s < 5; s++) {
          sg.fillStyle(s < rating ? accent : 0x2a3050, 1);
          sg.fillRect(x - 85 + s * 22, yy + 4, 18, 12);
        }
        textJP(this, x + 175, yy, val, 15, COLORS.dim).setOrigin(1, 0);
      });
      const wy = y + 340;
      textJP(this, x - 175, wy, '使用可能武器', 14, COLORS.dim);
      def.weapons.forEach((wid, k) => {
        const w = WEAPONS[wid];
        const d = Math.round(DEFAULT_DELAYS[w.delayKey] * def.delayMult);
        textJP(this, x - 175 + k * 120, wy + 20, `${w.name}`, 14, COLORS.text);
        textPX(this, x - 175 + k * 120, wy + 40, `D${d}`, 9, COLORS.yellow);
      });
      textJP(this, x, y + 400, def.description, 13, COLORS.dim, { wordWrap: { width: 370, useAdvancedWrap: true }, align: 'center' }).setOrigin(0.5, 0);
    });
    this.drawCards();

    // オプション
    const oy = 588;
    panel(this, 20, oy - 34, 1240, 76, COLORS.line, 0.85);
    let ox = 40;
    if (this.mode === 'vsAi') {
      textJP(this, ox, oy - 10, '難易度', 16, COLORS.dim);
      const diffs: Difficulty[] = ['easy', 'normal', 'hard'];
      const btns: NeonButton[] = [];
      diffs.forEach((d, k) => {
        const b = new NeonButton(this, ox + 110 + k * 104, oy + 4, {
          w: 96,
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
      ox += 430;
      textJP(this, ox, oy - 10, '敵数', 16, COLORS.dim);
      const cb: NeonButton[] = [];
      [1, 2].forEach((n, k) => {
        const b = new NeonButton(this, ox + 82 + k * 76, oy + 4, {
          w: 68,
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
      ox += 250;
    }
    textJP(this, ox, oy - 10, 'ステージ', 16, COLORS.dim);
    const stageIds = ['random', ...STAGES.map((s) => s.id)];
    const stageNames = ['ランダム', ...STAGES.map((s) => s.name)];
    const sb: NeonButton[] = [];
    stageIds.forEach((id, k) => {
      const b = new NeonButton(this, ox + 120 + k * 118, oy + 4, {
        w: 112,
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

    new NeonButton(this, 140, 676, { w: 220, h: 54, label: '戻る', size: 22, accent: COLORS.magenta, onPress: () => this.scene.start('Title') });
    new NeonButton(this, 1130, 676, { w: 260, h: 58, label: '出撃', sub: 'SORTIE', size: 26, accent: COLORS.red, onPress: () => this.start() }).setName('sortie');

    const kb = this.input.keyboard;
    kb?.on('keydown-LEFT', () => {
      this.selected = (this.selected + 2) % 3;
      this.drawCards();
    });
    kb?.on('keydown-RIGHT', () => {
      this.selected = (this.selected + 1) % 3;
      this.drawCards();
    });
    kb?.on('keydown-ENTER', () => this.start());
    kb?.on('keydown-ESC', () => this.scene.start('Title'));
  }

  private drawCards() {
    this.cards.forEach((c, i) => {
      const sel = i === this.selected;
      const g = c.g;
      g.clear();
      g.fillStyle(sel ? 0x161c3c : 0x0f1226, 0.9);
      g.fillRoundedRect(c.x - 195, 100, 390, 440, 8);
      if (sel) {
        g.lineStyle(8, c.accent, 0.18);
        g.strokeRoundedRect(c.x - 199, 96, 398, 448, 10);
      }
      g.lineStyle(2, sel ? c.accent : COLORS.line, 1);
      g.strokeRoundedRect(c.x - 195, 100, 390, 440, 8);
      g.fillStyle(sel ? c.accent : COLORS.line, sel ? 0.25 : 0.15);
      g.fillRect(c.x - 193, 102, 386, 150);
      g.setDepth(0);
    });
    void css;
  }

  private start() {
    audio.resume();
    audio.select();
    const config: BattleConfig = {
      mode: this.mode,
      playerTank: TANK_LIST[this.selected].id as TankId,
      difficulty: this.difficulty,
      enemyCount: this.mode === 'practice' ? 1 : this.enemyCount,
      stageId: this.stageId,
    };
    this.scene.start('Battle', { config });
  }
}
