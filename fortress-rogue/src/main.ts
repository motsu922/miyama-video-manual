import Phaser from 'phaser';
import { Background3D } from './background/background3d';
import { BattleScene } from './ui/BattleScene';
import { BootScene } from './ui/BootScene';
import { GachaScene } from './ui/GachaScene';
import { HudScene } from './ui/HudScene';
import { ResultScene } from './ui/ResultScene';
import { SelectScene } from './ui/SelectScene';
import { SettingsScene } from './ui/SettingsScene';
import { TitleScene } from './ui/TitleScene';
import { LOGICAL_H, LOGICAL_W, services } from './ui/services';
import { settings } from './ui/settings';

async function boot() {
  // 通常ビルドはフォントを同梱。VITE_GOOGLE_FONTS=1 のビルドは Google Fonts を利用（ファイル数削減）
  if (!import.meta.env.VITE_GOOGLE_FONTS) {
    await Promise.all([import('@fontsource/dotgothic16'), import('@fontsource/press-start-2p')]);
  }
  // ピクセルフォントの読み込みを待ってからテキストを生成する
  try {
    await Promise.race([
      Promise.all([document.fonts.load('16px "DotGothic16"', 'あ'), document.fonts.load('16px "Press Start 2P"', 'A')]),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch {
    /* フォールバックフォントで続行 */
  }
  const bgCanvas = document.getElementById('bg') as HTMLCanvasElement;
  try {
    const bg = new Background3D(bgCanvas);
    bg.setQuality(settings.quality);
    bg.start();
    services.bg = bg;
  } catch (e) {
    console.warn('3D background unavailable', e);
  }
  const game = new Phaser.Game({
    type: Phaser.WEBGL,
    parent: 'game',
    width: LOGICAL_W,
    height: LOGICAL_H,
    transparent: true,
    pixelArt: true,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { activePointers: 3 },
    scene: [BootScene, TitleScene, SelectScene, BattleScene, HudScene, ResultScene, SettingsScene, GachaScene],
  });
  (window as unknown as { __game: Phaser.Game }).__game = game;
}

void boot();
