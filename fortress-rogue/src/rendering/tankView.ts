import Phaser from 'phaser';
import { barrelGeometry } from '../core/battle';
import type { TankState } from '../core/types';
import { TANKS } from '../data/tanks';
import { TEAM_PALETTES } from './palette';
import { barrelTextureKey, tankTextureKey } from './sprites';

/** 戦車の表示（車体と砲身を分離、移動・射撃反動・被弾・撃破のアニメーション） */
export class TankView {
  readonly body: Phaser.GameObjects.Image;
  readonly barrel: Phaser.GameObjects.Image;
  private hud: Phaser.GameObjects.Graphics;
  private state: TankState;
  private colorIndex: number;
  private frame = 0;
  private frameTimer = 0;
  private lastX: number;
  private recoil = 0;
  private kick = 0;
  private flash = 0;
  private wrecked = false;
  private shownHp: number;
  moving = false;

  constructor(scene: Phaser.Scene, state: TankState, colorIndex: number) {
    this.state = state;
    this.colorIndex = colorIndex;
    this.lastX = state.x;
    this.shownHp = state.hp;
    this.barrel = scene.add.image(0, 0, barrelTextureKey(state.defId, colorIndex)).setDepth(19);
    const len = TANKS[state.defId].barrel.length;
    this.barrel.setOrigin(1 / (len + 2), 0.5);
    this.body = scene.add.image(0, 0, tankTextureKey(state.defId, colorIndex, 0)).setOrigin(0.5, 1).setDepth(20);
    this.hud = scene.add.graphics().setDepth(40);
    this.sync(0, false);
  }

  get team() {
    return this.state.team;
  }

  fire() {
    this.recoil = 4;
    this.kick = 1;
  }

  hit() {
    this.flash = 0.12;
    this.kick = 1.4;
  }

  sync(dt: number, active: boolean) {
    const s = this.state;
    const def = TANKS[s.defId];
    this.moving = Math.abs(s.x - this.lastX) > 0.01;
    if (this.moving) {
      this.frameTimer += dt;
      if (this.frameTimer > 0.08) {
        this.frameTimer = 0;
        this.frame ^= 1;
      }
    }
    this.lastX = s.x;
    if (!s.alive && !this.wrecked) {
      this.wrecked = true;
      this.body.setTexture(tankTextureKey(s.defId, this.colorIndex, 'wreck'));
      this.barrel.setVisible(false);
    } else if (!this.wrecked) {
      this.body.setTexture(tankTextureKey(s.defId, this.colorIndex, this.frame));
    }
    this.recoil = Math.max(0, this.recoil - dt * 22);
    this.kick = Math.max(0, this.kick - dt * 6);
    const bob = this.moving ? (this.frame ? -1 : 0) : 0;
    const kx = Math.round(-s.facing * this.kick * 1.5);
    const fellOut = s.fellOut;
    this.body.setVisible(!fellOut || s.y < 520);
    this.body.setPosition(Math.round(s.x) + kx, Math.round(s.y) + bob);
    this.body.setRotation(s.slope);
    this.body.setFlipX(s.facing < 0);
    if (this.flash > 0) {
      this.flash -= dt;
      this.body.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    } else {
      this.body.setTint(0xffffff).setTintMode(Phaser.TintModes.MULTIPLY);
    }
    if (!this.wrecked) {
      const g = barrelGeometry(s, def);
      const a = (s.angle * Math.PI) / 180;
      const rx = -Math.cos(a) * s.facing * this.recoil;
      const ry = Math.sin(a) * this.recoil;
      this.barrel.setPosition(Math.round(g.pivotX + rx) + kx, Math.round(g.pivotY + ry) + bob);
      this.barrel.setRotation(s.facing > 0 ? -a : Math.PI + a);
      this.barrel.setFlipY(s.facing < 0);
    }
    // 頭上のミニHPバーと行動中マーカー
    this.shownHp += (s.hp - this.shownHp) * Math.min(1, dt * 6);
    const g = this.hud;
    g.clear();
    if (!s.alive) return;
    const pal = TEAM_PALETTES[this.colorIndex];
    const w = 24;
    const x = Math.round(s.x - w / 2);
    const y = Math.round(s.y - def.hitbox.h - 9);
    g.fillStyle(0x05060c, 0.85);
    g.fillRect(x - 1, y - 1, w + 2, 4);
    g.fillStyle(0xff3050, 1);
    g.fillRect(x, y, Math.round((w * this.shownHp) / s.maxHp), 2);
    g.fillStyle(pal.neon, 1);
    g.fillRect(x, y, Math.round((w * s.hp) / s.maxHp), 2);
    if (active) {
      const t = (Date.now() % 800) / 800;
      const yy = y - 6 - Math.round(Math.sin(t * Math.PI * 2) * 2);
      g.fillStyle(pal.neon, 1);
      g.fillTriangle(s.x - 3, yy - 3, s.x + 3, yy - 3, s.x, yy + 1);
    }
  }

  destroy() {
    this.body.destroy();
    this.barrel.destroy();
    this.hud.destroy();
  }
}
