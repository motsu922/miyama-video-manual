import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { services } from './services';
import { saveSettings, settings } from './settings';
import { COLORS, NeonButton, panel, textJP, textPX } from './widgets';

export class SettingsScene extends Phaser.Scene {
  constructor() {
    super('Settings');
  }
  create() {
    panel(this, 290, 70, 700, 580, COLORS.magenta, 0.92);
    textPX(this, 640, 110, 'SETTINGS', 28, COLORS.magenta).setOrigin(0.5);
    textJP(this, 640, 148, '設定', 20, COLORS.dim).setOrigin(0.5);
    const rows: [string, () => string, () => void][] = [
      ['画質', () => (settings.quality === 'high' ? '高（ブルーム有）' : '低（軽量）'), () => {
        settings.quality = settings.quality === 'high' ? 'low' : 'high';
        services.bg?.setQuality(settings.quality);
      }],
      ['効果音', () => (settings.sfx ? 'ON' : 'OFF'), () => (settings.sfx = !settings.sfx)],
      ['BGM', () => (settings.bgm ? 'ON' : 'OFF'), () => (settings.bgm = !settings.bgm)],
      ['画面振動', () => (settings.shake ? 'ON' : 'OFF'), () => (settings.shake = !settings.shake)],
      ['性能表示（FPS）', () => (settings.showFps ? 'ON' : 'OFF'), () => (settings.showFps = !settings.showFps)],
    ];
    rows.forEach(([label, value, toggle], i) => {
      const y = 210 + i * 74;
      textJP(this, 360, y, label, 24, COLORS.text).setOrigin(0, 0.5);
      const b = new NeonButton(this, 800, y, {
        w: 300,
        h: 58,
        label: value(),
        size: 22,
        accent: COLORS.cyan,
        onPress: () => {
          toggle();
          saveSettings();
          audio.resume();
          audio.applySettings();
          b.setLabel(value());
        },
      });
    });
    new NeonButton(this, 640, 600, { w: 260, h: 60, label: '戻る', size: 24, accent: COLORS.magenta, onPress: () => this.scene.start('Title') });
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start('Title'));
  }
}
