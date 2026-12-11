import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { simulateShot } from '../combat/shot';
import { Battle, PLAYER_TEAM, barrelGeometry } from '../core/battle';
import type { BattleEvent, BattleSetup, TankState, UnitSetup } from '../core/types';
import { FIXED_DT, POWER_MAX, POWER_MIN } from '../data/balance';
import { STAGES, getStage } from '../data/stages';
import { BASE_TANKS } from '../data/tanks';
import { limitBreakOf } from '../meta/collection';
import { save } from '../meta/store';
import type { TankId } from '../data/tanks';
import { WEAPONS } from '../data/weapons';
import { Effects } from '../effects/effects';
import { launchVelocity } from '../physics/projectile';
import type { Projectile } from '../physics/projectile';
import { TerrainPainter } from '../rendering/terrainRenderer';
import { TankView } from '../rendering/tankView';
import { Material } from '../terrain/terrain';
import { AiController } from './aiController';
import { services } from './services';
import type { BattleConfig } from './services';
import { settings } from './settings';

const DEBRIS: Record<number, number[]> = {
  [Material.Grass]: [0x56b04a, 0xa6e85c, 0x3f8f3a],
  [Material.Dirt]: [0x8a5a36, 0x9e6a40, 0x6f4529],
  [Material.Rock]: [0x6b6f7d, 0x83889a, 0x4f5260],
  [Material.Sand]: [0xc9a66b],
};

const HUD_TOP = 64;
/** デバッグ/自動テスト用：?auto=1 でプレイヤーもAI操作, ?speed=N で実行速度N倍 */
const PARAMS = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
const AUTO_PLAYER = PARAMS.get('auto') === '1';
const SIM_SPEED = Math.max(1, Math.min(16, Number(PARAMS.get('speed')) || 1));
const HUD_BOTTOM = 160;

export interface Popup {
  x: number;
  y: number;
  text: string;
  color: number;
  big?: boolean;
}

/** 戦闘シーン：ロジック(Battle)を固定ステップで進め、イベントから描画・演出を生成する */
export class BattleScene extends Phaser.Scene {
  battle!: Battle;
  config!: BattleConfig;
  effects!: Effects;
  ai!: AiController;
  private painter!: TerrainPainter;
  private terrainTex!: Phaser.Textures.CanvasTexture;
  private views: TankView[] = [];
  private projViews = new Map<number, { core: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image }>();
  private guide!: Phaser.GameObjects.Graphics;
  private acc = 0;
  private hitStop = 0;
  private slowMo = 0;
  private camPoint = new Phaser.Math.Vector2();
  private focus: { x: number; y: number; until: number } | null = null;
  manualPan: { x: number; y: number } | null = null;
  zoomLevel = 2;
  startedAt = 0;
  endedAt = 0;
  showPrediction = true;
  private predictionKey = '';
  private predictionPaths: { x: number; y: number }[][] = [];
  terrainVersion = 0;
  /** HUDへ渡す演出イベント */
  readonly popups: Popup[] = [];
  perf = { fps: 0, simMs: 0, frameMs: 0 };

  constructor() {
    super('Battle');
  }

  init(data: { config: BattleConfig }) {
    this.config = data.config;
    this.views = [];
    this.projViews = new Map();
    this.acc = 0;
    this.lastWall = 0;
    this.hitStop = 0;
    this.slowMo = 0;
    this.focus = null;
    this.manualPan = null;
    this.zoomLevel = 2;
    this.popups.length = 0;
    this.predictionKey = '';
    this.predictionPaths = [];
    this.charge = null;
  }

  create() {
    const cfg = this.config;
    const seed = cfg.seed ?? (Math.floor(Math.random() * 1e9) >>> 0);
    cfg.seed = seed;
    const stageId = cfg.stageId === 'random' ? STAGES[seed % STAGES.length].id : cfg.stageId;
    const pick = (i: number): TankId => BASE_TANKS[(seed >>> (i * 3)) % BASE_TANKS.length].id;
    const units: UnitSetup[] = [
      {
        tankId: cfg.playerTank,
        team: PLAYER_TEAM,
        controller: AUTO_PLAYER ? 'ai' : 'human',
        difficulty: 'hard',
        name: 'YOU',
        pilotId: cfg.pilotId,
        tankLimitBreak: limitBreakOf(save.tanks[cfg.playerTank]),
        pilotLimitBreak: limitBreakOf(save.pilots[cfg.pilotId]),
      },
    ];
    if (cfg.mode === 'practice') {
      units.push({ tankId: 'vulcan', team: 1, controller: 'dummy', name: 'TARGET' });
    } else {
      for (let i = 0; i < cfg.enemyCount; i++) {
        units.push({ tankId: pick(i + 1), team: 1, controller: 'ai', difficulty: cfg.difficulty, name: `CPU${cfg.enemyCount > 1 ? i + 1 : ''}` });
      }
    }
    const setup: BattleSetup = { seed, stageId, mode: cfg.mode, units };
    this.battle = new Battle(setup);
    this.ai = new AiController(this.battle);
    const stage = getStage(stageId);
    services.bg?.setTheme(stage.theme);

    // 地形（ピクセルマスク → キャンバステクスチャ）
    const key = 'terrain';
    if (this.textures.exists(key)) this.textures.remove(key);
    this.painter = new TerrainPainter(this.battle.terrain);
    this.terrainTex = this.textures.addCanvas(key, this.painter.canvas)!;
    this.add.image(0, 0, key).setOrigin(0, 0).setDepth(10);
    this.battle.terrain.dirty = null;

    this.battle.tanks.forEach((t) => this.views.push(new TankView(this, t, t.team === PLAYER_TEAM ? 0 : t.id === 1 ? 1 : 2)));
    this.effects = new Effects(this, settings.quality === 'high' ? 1100 : 450);
    this.effects.intensity = settings.quality === 'high' ? 1 : 0.55;
    this.guide = this.add.graphics().setDepth(45);

    const cam = this.cameras.main;
    cam.setZoom(2);
    cam.setBounds(-60, -260, this.battle.terrain.width + 120, this.battle.terrain.height + 300);
    cam.setRoundPixels(true);
    const a = this.battle.active!;
    this.camPoint.set(a.x, a.y - 30);
    this.centerCamera();
    if (settings.quality === 'high') {
      try {
        Phaser.Actions.AddEffectBloom(cam, { threshold: 0.72, blurRadius: 2, blurSteps: 3, blurQuality: 1, blendAmount: 0.55 });
      } catch {
        /* ブルーム非対応環境では発光スプライトのみ */
      }
    }
    this.startedAt = this.time.now;
    this.endedAt = 0;
    this.handleEvents(this.battle.drainEvents());
    this.scene.launch('Hud', { battle: this });
    this.scene.bringToTop('Hud');
    audio.playBgm('battle');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      audio.moveHum(false);
      audio.charge(null);
      this.scene.stop('Hud');
    });
    (window as unknown as { __battleScene?: BattleScene }).__battleScene = this;
  }

  get isPlayerTurn(): boolean {
    const a = this.battle.active;
    return !!a && a.controller === 'human' && this.battle.phase === 'aiming';
  }

  // ---------- 入力（HUD/キーボードから） ----------
  cmdAngle(delta: number) {
    const a = this.battle.active;
    if (!this.isPlayerTurn || !a) return;
    this.battle.apply({ type: 'aim', angle: a.angle + delta });
  }
  cmdPower(delta: number) {
    const a = this.battle.active;
    if (!this.isPlayerTurn || !a) return;
    this.battle.apply({ type: 'power', power: a.power + delta });
  }
  cmdSetPower(p: number) {
    if (!this.isPlayerTurn) return;
    this.battle.apply({ type: 'power', power: p });
  }
  cmdMove(dir: -1 | 0 | 1) {
    if (!this.isPlayerTurn && dir !== 0) return;
    if (this.battle.moveInput === dir) return;
    if (this.battle.apply({ type: 'move', dir })) {
      audio.moveHum(dir !== 0);
      if (dir !== 0) this.manualPan = null;
    }
  }
  cmdFlip() {
    const a = this.battle.active;
    if (!this.isPlayerTurn || !a) return;
    this.battle.apply({ type: 'face', facing: a.facing === 1 ? -1 : 1 });
  }
  cmdWeapon(i: number) {
    const a = this.battle.active;
    if (!this.isPlayerTurn || !a) return;
    const id = this.battle.defOf(a).weapons[i];
    if (id) this.battle.apply({ type: 'weapon', weaponId: id });
  }
  /** 溜め撃ちの状態（UI側のみ。確定したパワーはコマンドとして記録される） */
  charge: { power: number } | null = null;
  /** 溜め速度（パワー/秒）：最小→最大まで約2.1秒 */
  static readonly CHARGE_RATE = 45;

  get chargeMode() {
    return settings.powerMode === 'charge';
  }

  /** 発射ボタンを押した：数値指定なら即発射、溜め撃ちなら溜め開始 */
  firePress() {
    if (!this.chargeMode) return this.cmdFire();
    if (!this.isPlayerTurn || this.charge || !this.battle.active?.grounded) return;
    this.cmdMove(0);
    this.charge = { power: POWER_MIN };
    audio.charge(POWER_MIN);
  }

  /** 発射ボタンを離した：溜めたパワーで発射 */
  fireRelease() {
    const c = this.charge;
    if (!c) return;
    this.charge = null;
    audio.charge(null);
    if (!this.isPlayerTurn) return;
    this.battle.apply({ type: 'power', power: Math.round(c.power * 10) / 10 });
    this.cmdFire();
  }

  private updateCharge(dtSec: number) {
    const c = this.charge;
    if (!c) return;
    if (!this.isPlayerTurn) {
      this.charge = null;
      audio.charge(null);
      return;
    }
    c.power = Math.min(POWER_MAX, c.power + BattleScene.CHARGE_RATE * dtSec);
    audio.charge(c.power);
    if (c.power >= POWER_MAX) this.fireRelease(); // 最大まで溜まったら自動発射
  }

  cmdFire() {
    if (!this.isPlayerTurn) return;
    audio.moveHum(false);
    this.battle.apply({ type: 'move', dir: 0 });
    this.battle.apply({ type: 'fire' });
  }
  cmdEndTurn() {
    if (!this.isPlayerTurn) return;
    audio.moveHum(false);
    this.battle.apply({ type: 'move', dir: 0 });
    this.battle.apply({ type: 'endTurn' });
  }
  toggleZoom() {
    this.zoomLevel = this.zoomLevel === 2 ? 1 : 2;
    this.cameras.main.zoomTo(this.zoomLevel, 260, 'Sine.easeInOut');
  }
  pan(dxScreen: number, dyScreen: number) {
    const cam = this.cameras.main;
    const base = this.manualPan ?? { x: this.camPoint.x, y: this.camPoint.y };
    this.manualPan = { x: base.x - dxScreen / cam.zoom, y: base.y - dyScreen / cam.zoom };
  }

  // ---------- ループ ----------
  private lastWall = 0;

  update() {
    const t0 = performance.now();
    // Phaser の delta は平滑化されるため、実時間（壁時計）で進める（低FPS時も実時間どおりに進行）
    const deltaMs = this.lastWall ? Math.min(100, t0 - this.lastWall) : 16.7;
    this.lastWall = t0;
    const realDt = (deltaMs / 1000) * SIM_SPEED;
    this.perf.fps = this.perf.fps * 0.9 + (1000 / Math.max(1, deltaMs)) * 0.1;
    if (this.hitStop > 0) {
      this.hitStop -= deltaMs;
    } else {
      let speed = 1;
      if (this.slowMo > 0) {
        this.slowMo -= realDt;
        speed = 0.3;
      }
      this.acc += realDt * speed;
      let steps = 0;
      const s0 = performance.now();
      while (this.acc >= FIXED_DT && steps < 14 * SIM_SPEED && this.hitStop <= 0) {
        this.battle.step();
        this.acc -= FIXED_DT;
        steps++;
        this.handleEvents(this.battle.drainEvents());
      }
      if (steps >= 14 * SIM_SPEED) this.acc = 0;
      this.perf.simMs = performance.now() - s0;
    }
    if (this.battle.phase === 'aiming') this.ai.update(realDt);
    this.updateCharge(deltaMs / 1000);
    // 地形の再描画（変化した領域のみ）
    const dirty = this.battle.terrain.dirty;
    if (dirty) {
      this.painter.paint(dirty);
      this.terrainTex.refresh();
      this.battle.terrain.dirty = null;
      this.terrainVersion++;
    }
    const active = this.battle.active;
    this.views.forEach((v, i) => {
      const t = this.battle.tanks[i];
      v.sync(realDt, this.battle.phase === 'aiming' && active?.id === t.id);
      if (v.moving && t.grounded) this.effects.dust(t.x, t.y, t.facing);
      if (!t.alive && !t.fellOut) this.effects.wreckSmoke(t.x, t.y);
    });
    this.syncProjectiles();
    this.drawGuide();
    this.effects.update(realDt);
    this.updateCamera(realDt);
    this.perf.frameMs = performance.now() - t0;
  }

  private syncProjectiles() {
    const live = new Set<number>();
    for (const p of this.battle.projectiles) {
      live.add(p.id);
      let v = this.projViews.get(p.id);
      const w = WEAPONS[p.weaponId];
      if (!v) {
        v = {
          glow: this.add.image(p.x, p.y, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setTint(w.fx.color).setScale(p.generation ? 0.45 : 0.65).setDepth(31),
          core: this.add.image(p.x, p.y, 'fx_shell').setTint(0xffffff).setScale(p.generation ? 0.6 : 0.85).setDepth(32),
        };
        this.projViews.set(p.id, v);
      }
      v.core.setPosition(p.x, p.y).setRotation(Math.atan2(p.vy, p.vx));
      v.glow.setPosition(p.x, p.y).setAlpha(0.75 + Math.random() * 0.25);
      if (this.hitStop <= 0) this.effects.trail(p.x, p.y, p.vx, p.vy, w.fx.color, w.fx.trailColor, p.generation > 0);
    }
    for (const [id, v] of this.projViews) {
      if (!live.has(id)) {
        v.core.destroy();
        v.glow.destroy();
        this.projViews.delete(id);
      }
    }
  }

  /** 照準ガイド（通常は短い方向線のみ。練習モードは完全な予測弾道） */
  private drawGuide() {
    const g = this.guide;
    g.clear();
    const a = this.battle.active;
    if (!a || !this.isPlayerTurn) return;
    const geo = barrelGeometry(a);
    const ang = (a.angle * Math.PI) / 180;
    const dx = Math.cos(ang) * a.facing;
    const dy = -Math.sin(ang);
    g.fillStyle(0x4dfcff, 0.9);
    for (let i = 0; i < 6; i++) {
      const d = 6 + i * 5;
      g.fillRect(Math.round(geo.muzzleX + dx * d), Math.round(geo.muzzleY + dy * d), 1, 1);
    }
    if (this.config.mode !== 'practice' || !this.showPrediction) return;
    const key = `${a.x.toFixed(1)}|${a.y}|${a.angle}|${a.power}|${a.weaponId}|${a.facing}|${this.battle.wind}|${this.terrainVersion}`;
    if (key !== this.predictionKey) {
      this.predictionKey = key;
      const w = WEAPONS[a.weaponId];
      const v = launchVelocity(w, a.angle, a.power, a.facing);
      const p: Projectile = { id: 1, ownerId: a.id, weaponId: w.id, generation: 0, x: geo.muzzleX, y: geo.muzzleY, vx: v.vx, vy: v.vy, t: 0, prevVy: v.vy, warhead: w.warhead, alive: true };
      this.predictionPaths = simulateShot(this.battle.env(), p, true, 4).paths;
    }
    for (const path of this.predictionPaths) {
      path.forEach((pt, i) => {
        if (i % 3 === 2) return;
        g.fillStyle(i % 6 < 3 ? 0xffd24d : 0xff9a3d, 0.95);
        g.fillRect(Math.round(pt.x), Math.round(pt.y), 2, 2);
      });
      const end = path[path.length - 1];
      if (end) {
        g.lineStyle(1, 0xff4df0, 0.9);
        g.strokeCircle(end.x, end.y, 4);
      }
    }
  }

  private centerCamera() {
    const cam = this.cameras.main;
    // HUDに隠れない領域の中心に合わせる
    const offset = (HUD_BOTTOM - HUD_TOP) / 2 / cam.zoom;
    cam.centerOn(this.camPoint.x, this.camPoint.y + offset);
  }

  private updateCamera(dt: number) {
    const b = this.battle;
    let tx: number;
    let ty: number;
    const now = this.time.now;
    if (b.projectiles.length > 0) {
      let sx = 0;
      let sy = 0;
      for (const p of b.projectiles) {
        sx += p.x + p.vx * 0.25;
        sy += p.y + p.vy * 0.15;
      }
      tx = sx / b.projectiles.length;
      // 高い弾道でも地面が視界に残るよう、地表から一定以上は上に追わない（高度はHUDの↑表示）
      const ground = b.terrain.firstSolidBelow(Phaser.Math.Clamp(tx, 0, b.terrain.width - 1), 0);
      const ref = ground >= 0 ? Math.min(ground, (b.active?.y ?? ground)) : (b.active?.y ?? 200);
      ty = Math.max(ref - 95 + (this.zoomLevel === 1 ? 80 : 0), sy / b.projectiles.length);
      this.manualPan = null;
    } else if (this.focus && now < this.focus.until) {
      tx = this.focus.x;
      ty = this.focus.y;
    } else if (this.manualPan) {
      tx = this.manualPan.x;
      ty = this.manualPan.y;
    } else {
      const a = b.active ?? b.tanks[0];
      tx = a.x;
      ty = a.y - 30;
    }
    const k = 1 - Math.exp(-dt * (b.projectiles.length > 0 ? 7 : 4));
    this.camPoint.x += (tx - this.camPoint.x) * k;
    this.camPoint.y += (ty - this.camPoint.y) * k;
    this.centerCamera();
    const cam = this.cameras.main;
    const W = b.terrain.width;
    const H = b.terrain.height;
    services.bg?.setView((cam.midPoint.x) / W, Math.min(1, Math.max(0, cam.midPoint.y / H)), cam.zoom);
  }

  private shake(amount: number, ms = 220) {
    if (!settings.shake) return;
    this.cameras.main.shake(ms, Math.min(0.03, amount * 0.0018));
  }

  private popup(p: Popup) {
    this.popups.push(p);
  }

  // ---------- イベント → 演出 ----------
  private handleEvents(events: BattleEvent[]) {
    for (const e of events) this.handleEvent(e);
  }

  private tank(id: number): TankState {
    return this.battle.tanks[id];
  }

  private handleEvent(e: BattleEvent) {
    switch (e.type) {
      case 'turnStart': {
        const t = this.tank(e.unitId);
        this.manualPan = null;
        this.focus = null;
        audio.turn(t.controller === 'human');
        if (t.controller !== 'human') this.ai.begin(t.id);
        this.events.emit('turnStart', e);
        break;
      }
      case 'fire': {
        const w = WEAPONS[e.weaponId];
        const ang = Math.atan2(-Math.sin((e.angle * Math.PI) / 180), Math.cos((e.angle * Math.PI) / 180) * e.facing);
        this.effects.muzzleFlash(e.x, e.y, ang, w.fx.color, e.power);
        this.views[e.unitId].fire();
        this.shake(2 + e.power * 0.02, 120);
        services.bg?.flash(0.25);
        audio.moveHum(false);
        audio.shot(w.id === 'terrain' ? 1 : 0);
        break;
      }
      case 'split': {
        this.effects.splitBurst(e.x, e.y, WEAPONS[e.weaponId].fx.color);
        audio.split();
        break;
      }
      case 'explosion': {
        const w = WEAPONS[e.weaponId];
        const colors: number[] = [];
        e.removedByMaterial.forEach((n, m) => {
          if (n > 0 && DEBRIS[m]) colors.push(...DEBRIS[m]);
        });
        const r = Math.max(e.blastRadius, e.craterRadius) * w.fx.explosionScale;
        this.effects.explosion(e.x, e.y, r, w.fx.color, colors, e.removed);
        this.painter.addScorch(e.x, e.y, e.craterRadius);
        this.battle.terrain.markDirty({ x: Math.floor(e.x - e.craterRadius - 6), y: Math.floor(e.y - e.craterRadius - 6), w: Math.ceil(e.craterRadius * 2 + 12), h: Math.ceil(e.craterRadius * 3 + 12) });
        this.shake(w.fx.shake * (e.generation ? 0.6 : 1) + e.removed * 0.004, 260);
        services.bg?.flash(e.generation ? 0.35 : 0.9);
        audio.explosion(Math.min(1, r / 45));
        if (e.generation === 0 && r > 30) this.hitStop = Math.max(this.hitStop, 45);
        this.focus = { x: e.x, y: e.y - 20, until: this.time.now + 700 };
        break;
      }
      case 'damage': {
        const t = this.tank(e.unitId);
        this.views[e.unitId].hit();
        const labels = { blast: '爆風', near: '至近弾', direct: '直撃!', weak: 'PERFECT HIT' } as const;
        const colors = { blast: 0xb8c0e0, near: 0xffd24d, direct: 0xff8a3d, weak: 0xff4df0 } as const;
        this.popup({ x: t.x, y: t.y - 26, text: `-${e.amount}`, color: colors[e.hitType], big: e.hitType === 'weak' || e.hitType === 'direct' });
        if (e.hitType !== 'weak') this.popup({ x: t.x, y: t.y - 40, text: labels[e.hitType], color: colors[e.hitType] });
        audio.hit();
        if (e.hitType === 'weak') {
          // 精密命中：ヒットストップ・スロー・専用SE・強調エフェクト・PERFECT HIT表示
          this.hitStop = 240;
          this.slowMo = 0.7;
          this.effects.perfect(e.x, e.y);
          audio.perfect();

          const cam = this.cameras.main;
          this.tweens.add({ targets: cam, zoom: this.zoomLevel * 1.12, duration: 90, yoyo: true, ease: 'Quad.out' });
          this.events.emit('perfect', e);
        }
        break;
      }
      case 'destroyed': {
        const t = this.tank(e.unitId);
        if (e.cause === 'hp') {
          this.effects.explosion(t.x, t.y - 8, 46, 0xffa040, [0x3a3a48, 0x6c6c80, 0xffd24d], 120);
          this.effects.explosion(t.x + 8, t.y - 14, 30, 0xff6030, [0x6c6c80], 40);
          this.shake(14, 450);
          services.bg?.flash(1.6);
          this.hitStop = Math.max(this.hitStop, 120);
        } else {
          audio.fall();
        }
        audio.destroyed();
        this.popup({ x: t.x, y: Math.min(t.y, this.battle.terrain.height) - 50, text: e.cause === 'fall' ? '落下撃破!' : '撃破!', color: 0xff4d6a, big: true });
        this.focus = { x: t.x, y: Math.min(t.y, this.battle.terrain.height - 40) - 30, until: this.time.now + 1200 };
        this.events.emit('destroyed', e);
        break;
      }
      case 'turnEnd': {
        const t = this.tank(e.unitId);
        if (t.alive) this.popup({ x: t.x, y: t.y - 52, text: `DELAY +${e.delay}`, color: 0x4dfcff });
        break;
      }
      case 'battleEnd': {
        this.endedAt = this.time.now;
        this.slowMo = 1.2;
        audio.jingle(e.result === 'victory');
        this.time.delayedCall(2200 / SIM_SPEED, () => {
          this.scene.stop('Hud');
          this.scene.start('Result', { config: this.config, battle: this.battle, durationMs: this.endedAt - this.startedAt });
        });
        break;
      }
      default:
        break;
    }
  }
}
