import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { BASE_TANKS } from '../data/tanks';
import { save } from '../meta/store';
import { barrelTextureKey, tankTextureKey } from '../rendering/sprites';
import { services } from './services';
import { COLORS, NeonButton, css, textJP, textPX } from './widgets';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create() {
    services.bg?.setTheme('sunsetCanyon');
    const cx = 640;
    // 帯状の暗幕で可読性を確保
    const veil = this.add.graphics();
    veil.fillGradientStyle(0x05060f, 0x05060f, 0x05060f, 0x05060f, 0.0, 0.0, 0.75, 0.75);
    veil.fillRect(0, 300, 1280, 420);

    const title = textPX(this, cx, 150, 'FORTRESS ROGUE', 64, COLORS.cyan).setOrigin(0.5);
    title.setShadow(0, 0, css(COLORS.cyan), 18, true, true);
    const title2 = textPX(this, cx + 4, 154, 'FORTRESS ROGUE', 64, COLORS.magenta).setOrigin(0.5).setAlpha(0.35);
    title2.setDepth(-1);
    textJP(this, cx, 222, 'ターン制砲撃アクションRPG ─ フォートレス・ローグ', 24, COLORS.text).setOrigin(0.5).setShadow(0, 2, '#000', 4, true, true);
    this.tweens.add({ targets: title2, x: cx - 3, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.inOut' });

    // 戦車ラインナップ（ドット絵を整数倍拡大）
    BASE_TANKS.forEach((def, i) => {
      const x = 360 + i * 280;
      const y = 650;
      const body = this.add.image(x, y, tankTextureKey(def.id, i === 0 ? 0 : i === 1 ? 1 : 2, 0)).setOrigin(0.5, 1).setScale(3);
      const bar = this.add
        .image(x + def.barrel.pivotX * 3, y + def.barrel.pivotY * 3, barrelTextureKey(def.id, i === 0 ? 0 : i === 1 ? 1 : 2))
        .setOrigin(1 / (def.barrel.length + 2), 0.5)
        .setScale(3)
        .setRotation(-0.5 - i * 0.15);
      bar.setDepth(0);
      body.setDepth(1);
      this.tweens.add({ targets: [body, bar], y: '-=3', duration: 600 + i * 90, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    });

    const items: [string, string, () => void][] = [
      ['AI対戦', 'VS CPU', () => this.scene.start('Select', { mode: 'vsAi' })],
      ['練習モード', 'PRACTICE', () => this.scene.start('Select', { mode: 'practice' })],
      ['ガチャ', 'GACHA', () => this.scene.start('Gacha', { back: { scene: 'Title' } })],
      ['設定', 'SETTINGS', () => this.scene.start('Settings')],
    ];
    const accents = [COLORS.cyan, COLORS.yellow, 0xffd84d, COLORS.magenta];
    items.forEach(([label, sub, fn], i) => {
      new NeonButton(this, cx, 300 + i * 72, {
        w: 380,
        h: 60,
        label,
        sub,
        size: 26,
        accent: accents[i],
        onPress: () => {
          audio.resume();
          audio.select();
          fn();
        },
      }).setName(`menu-${i}`);
    });
    textPX(this, 1270, 712, 'PHASE 1 PROTOTYPE v0.2', 10, COLORS.dim).setOrigin(1, 1);
    textPX(this, 1262, 18, `${save.coins}`, 18, COLORS.yellow).setOrigin(1, 0);
    textJP(this, 1262, 44, '所持コア', 13, COLORS.dim).setOrigin(1, 0);
    textJP(this, 10, 712, 'PC: ←→移動 ↑↓角度 Q/E パワー 1-3武器 SPACE発射 ENTERターン終了', 14, COLORS.dim).setOrigin(0, 1);

    this.input.once('pointerdown', () => {
      audio.resume();
      audio.playBgm('title');
    });
    this.input.keyboard?.once('keydown', () => {
      audio.resume();
      audio.playBgm('title');
    });
    this.input.keyboard?.on('keydown-ENTER', () => this.scene.start('Select', { mode: 'vsAi' }));
  }

  update(time: number) {
    services.bg?.setView(0.5 + Math.sin(time / 6000) * 0.35, 0.45, 1.5);
  }
}
