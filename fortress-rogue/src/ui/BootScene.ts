import Phaser from 'phaser';
import { generateFxTextures, generatePilotTextures, generateTankTextures } from '../rendering/sprites';

/** 起動：ドット絵・エフェクト用テクスチャを生成 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }
  create() {
    for (const t of [...generateTankTextures(), ...generatePilotTextures()]) this.textures.addCanvas(t.key, t.canvas);
    for (const t of generateFxTextures()) {
      const tex = this.textures.addCanvas(t.key, t.canvas);
      tex?.setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
    this.scene.start('Title');
  }
}
