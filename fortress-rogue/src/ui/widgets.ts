import Phaser from 'phaser';
import { audio } from '../audio/audio';

export const FONT_JP = '"DotGothic16", "Hiragino Kaku Gothic ProN", "Meiryo", monospace';
export const FONT_PX = '"Press Start 2P", "DotGothic16", monospace';

export const COLORS = {
  bg: 0x0b0d1a,
  panel: 0x121528,
  panel2: 0x1a1e38,
  line: 0x2c3360,
  cyan: 0x4dfcff,
  magenta: 0xff4df0,
  yellow: 0xffd24d,
  red: 0xff4d6a,
  green: 0x6dff8a,
  text: 0xe8ecff,
  dim: 0x8088b0,
};

export const css = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

export function textJP(scene: Phaser.Scene, x: number, y: number, s: string, size = 20, color = COLORS.text, opts: Phaser.Types.GameObjects.Text.TextStyle = {}) {
  return scene.add.text(x, y, s, { fontFamily: FONT_JP, fontSize: `${size}px`, color: css(color), ...opts }).setResolution(2);
}

export function textPX(scene: Phaser.Scene, x: number, y: number, s: string, size = 16, color = COLORS.text, opts: Phaser.Types.GameObjects.Text.TextStyle = {}) {
  return scene.add.text(x, y, s, { fontFamily: FONT_PX, fontSize: `${size}px`, color: css(color), ...opts }).setResolution(2);
}

/** ネオン枠のパネル */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, accent: number = COLORS.line, alpha = 0.88) {
  const g = scene.add.graphics();
  g.fillStyle(COLORS.panel, alpha);
  g.fillRoundedRect(x, y, w, h, 6);
  g.lineStyle(2, accent, 0.9);
  g.strokeRoundedRect(x + 1, y + 1, w - 2, h - 2, 6);
  return g;
}

export interface ButtonOptions {
  w: number;
  h: number;
  label: string;
  sub?: string;
  size?: number;
  accent?: number;
  fill?: number;
  font?: 'jp' | 'px';
  /** 長押しリピート */
  repeat?: boolean;
  onPress: () => void;
  onRelease?: () => void;
  silent?: boolean;
}

/** タッチしやすいネオンボタン */
export class NeonButton extends Phaser.GameObjects.Container {
  private g: Phaser.GameObjects.Graphics;
  readonly label: Phaser.GameObjects.Text;
  readonly sub?: Phaser.GameObjects.Text;
  private opts: ButtonOptions;
  private enabledFlag = true;
  private selectedFlag = false;
  private holdTimer: Phaser.Time.TimerEvent | null = null;
  private holdStart = 0;
  private pressed = false;

  constructor(scene: Phaser.Scene, x: number, y: number, opts: ButtonOptions) {
    super(scene, x, y);
    this.opts = opts;
    this.g = scene.add.graphics();
    this.add(this.g);
    const size = opts.size ?? 20;
    const mk = opts.font === 'px' ? textPX : textJP;
    this.label = mk(scene, 0, opts.sub ? -9 : 0, opts.label, size, COLORS.text).setOrigin(0.5);
    this.add(this.label);
    if (opts.sub) {
      this.sub = textPX(scene, 0, 14, opts.sub, 10, COLORS.dim).setOrigin(0.5);
      this.add(this.sub);
    }
    this.setSize(opts.w, opts.h);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerdown', () => this.press());
    this.on('pointerup', () => this.release());
    this.on('pointerout', () => this.release());
    this.redraw();
    scene.add.existing(this);
  }

  private press() {
    if (!this.enabledFlag) return;
    this.pressed = true;
    this.redraw();
    if (!this.opts.silent) audio.click();
    this.opts.onPress();
    if (this.opts.repeat) {
      this.holdStart = this.scene.time.now;
      const tick = () => {
        if (!this.pressed || !this.enabledFlag) return;
        const held = this.scene.time.now - this.holdStart;
        this.opts.onPress();
        audio.tick();
        this.holdTimer = this.scene.time.delayedCall(held > 1400 ? 25 : held > 700 ? 50 : 90, tick);
      };
      this.holdTimer = this.scene.time.delayedCall(320, tick);
    }
  }

  private release() {
    if (!this.pressed) return;
    this.pressed = false;
    this.holdTimer?.remove();
    this.holdTimer = null;
    this.redraw();
    this.opts.onRelease?.();
  }

  setEnabled(on: boolean) {
    if (this.enabledFlag === on) return this;
    this.enabledFlag = on;
    if (!on) this.release();
    this.setAlpha(on ? 1 : 0.35);
    return this;
  }

  setSelected(on: boolean) {
    if (this.selectedFlag === on) return this;
    this.selectedFlag = on;
    this.redraw();
    return this;
  }

  setLabel(s: string) {
    this.label.setText(s);
    return this;
  }

  private redraw() {
    const { w, h } = this.opts;
    const accent = this.opts.accent ?? COLORS.cyan;
    const g = this.g;
    g.clear();
    const fill = this.pressed ? 0x262c55 : this.selectedFlag ? 0x1f2a50 : (this.opts.fill ?? COLORS.panel2);
    // 発光風の外枠
    g.lineStyle(6, accent, this.selectedFlag || this.pressed ? 0.28 : 0.1);
    g.strokeRoundedRect(-w / 2 - 2, -h / 2 - 2, w + 4, h + 4, 8);
    g.fillStyle(fill, 0.95);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 6);
    g.fillStyle(0xffffff, 0.06);
    g.fillRoundedRect(-w / 2 + 3, -h / 2 + 3, w - 6, h / 2 - 3, 4);
    g.lineStyle(2, accent, this.selectedFlag || this.pressed ? 1 : 0.7);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 6);
    this.label.setColor(this.selectedFlag ? css(accent) : css(COLORS.text));
    this.setScale(this.pressed ? 0.96 : 1);
  }
}

/** 0〜1 の横棒ゲージ */
export function drawBar(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, t: number, color: number, back = 0x060814) {
  g.fillStyle(back, 0.95);
  g.fillRect(x, y, w, h);
  const fw = Math.max(0, Math.min(1, t)) * (w - 4);
  g.fillStyle(color, 1);
  g.fillRect(x + 2, y + 2, fw, h - 4);
  g.fillStyle(0xffffff, 0.25);
  g.fillRect(x + 2, y + 2, fw, Math.max(1, Math.floor((h - 4) / 3)));
  g.lineStyle(1, 0xffffff, 0.18);
  g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}
