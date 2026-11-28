import Phaser from 'phaser';

interface Particle {
  img: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  life: number;
  max: number;
  gravity: number;
  drag: number;
  s0: number;
  s1: number;
  a0: number;
  a1: number;
  rotV: number;
  stretch: boolean;
  c0: number;
  c1: number;
}

export interface EmitOptions {
  tex: string;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  life: number;
  gravity?: number;
  drag?: number;
  scale?: [number, number];
  alpha?: [number, number];
  color?: number | [number, number];
  additive?: boolean;
  rot?: number;
  rotV?: number;
  stretch?: boolean;
  depth?: number;
}

function lerpColor(a: number, b: number, t: number): number {
  const r = ((a >> 16) & 255) + ((((b >> 16) & 255) - ((a >> 16) & 255)) * t);
  const g = ((a >> 8) & 255) + ((((b >> 8) & 255) - ((a >> 8) & 255)) * t);
  const bl = (a & 255) + (((b & 255) - (a & 255)) * t);
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * 視覚効果（パーティクル・発光・衝撃波）。8bit制約なしの滑らかな演出。
 * ロジックには一切影響しないため Math.random を使用してよい。
 */
export class Effects {
  private scene: Phaser.Scene;
  private pool: Phaser.GameObjects.Image[] = [];
  private live: Particle[] = [];
  private limit: number;
  intensity = 1;

  constructor(scene: Phaser.Scene, limit = 900) {
    this.scene = scene;
    this.limit = limit;
  }

  get count() {
    return this.live.length;
  }

  emit(o: EmitOptions): void {
    if (this.live.length >= this.limit) return;
    const img = this.pool.pop() ?? this.scene.add.image(0, 0, o.tex);
    img.setTexture(o.tex).setPosition(o.x, o.y).setVisible(true).setActive(true);
    img.setBlendMode(o.additive ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
    img.setDepth(o.depth ?? (o.additive ? 60 : 50));
    img.setRotation(o.rot ?? 0);
    const [c0, c1] = Array.isArray(o.color) ? o.color : [o.color ?? 0xffffff, o.color ?? 0xffffff];
    img.setTint(c0);
    const s = o.scale ?? [1, 1];
    const a = o.alpha ?? [1, 0];
    img.setScale(s[0]).setAlpha(a[0]);
    this.live.push({
      img,
      vx: o.vx ?? 0,
      vy: o.vy ?? 0,
      life: 0,
      max: o.life,
      gravity: o.gravity ?? 0,
      drag: o.drag ?? 0,
      s0: s[0],
      s1: s[1],
      a0: a[0],
      a1: a[1],
      rotV: o.rotV ?? 0,
      stretch: o.stretch ?? false,
      c0,
      c1,
    });
  }

  update(dtSec: number): void {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const p = this.live[i];
      p.life += dtSec;
      const t = p.life / p.max;
      if (t >= 1) {
        p.img.setVisible(false).setActive(false);
        this.pool.push(p.img);
        this.live[i] = this.live[this.live.length - 1];
        this.live.pop();
        continue;
      }
      const damp = Math.exp(-p.drag * dtSec);
      p.vx *= damp;
      p.vy = p.vy * damp + p.gravity * dtSec;
      p.img.x += p.vx * dtSec;
      p.img.y += p.vy * dtSec;
      const sc = p.s0 + (p.s1 - p.s0) * t;
      if (p.stretch) {
        p.img.setRotation(Math.atan2(p.vy, p.vx));
        const sp = Math.hypot(p.vx, p.vy);
        p.img.setScale(sc * Math.min(3, 0.4 + sp / 120), sc);
      } else {
        p.img.setScale(sc);
        p.img.rotation += p.rotV * dtSec;
      }
      p.img.setAlpha(p.a0 + (p.a1 - p.a0) * t);
      if (p.c0 !== p.c1) p.img.setTint(lerpColor(p.c0, p.c1, t));
    }
  }

  clear(): void {
    for (const p of this.live) p.img.setVisible(false);
    this.pool.push(...this.live.map((p) => p.img));
    this.live = [];
  }

  // ---------- 合成エフェクト ----------

  muzzleFlash(x: number, y: number, angleRad: number, color: number, power: number) {
    const k = this.intensity;
    const dx = Math.cos(angleRad);
    const dy = Math.sin(angleRad);
    this.emit({ tex: 'fx_glow', x, y, life: 0.18, scale: [0.5, 1.4 + power * 0.006], alpha: [1, 0], color: 0xfff1c0, additive: true });
    this.emit({ tex: 'fx_glow', x: x + dx * 6, y: y + dy * 6, life: 0.12, scale: [0.6, 0.2], alpha: [1, 0], color, additive: true });
    for (let i = 0; i < 12 * k; i++) {
      const a = angleRad + rand(-0.35, 0.35);
      const sp = rand(80, 260);
      this.emit({ tex: 'fx_spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.1, 0.28), drag: 4, scale: [0.5, 0.2], alpha: [1, 0], color: [0xffffff, color], additive: true, stretch: true });
    }
    for (let i = 0; i < 6 * k; i++) {
      const a = angleRad + rand(-0.8, 0.8);
      const sp = rand(15, 60);
      this.emit({ tex: 'fx_smoke', x: x + dx * 3, y: y + dy * 3, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 10, life: rand(0.6, 1.1), drag: 2.5, scale: [0.25, 0.8], alpha: [0.55, 0], color: [0xd8d0c8, 0x6a6470], rotV: rand(-1, 1) });
    }
  }

  trail(x: number, y: number, vx: number, vy: number, color: number, trailColor: number, small: boolean) {
    const k = this.intensity;
    this.emit({ tex: 'fx_glow', x, y, life: 0.16, scale: [small ? 0.35 : 0.5, 0.1], alpha: [0.8, 0], color: trailColor, additive: true });
    if (Math.random() < 0.55 * k) {
      this.emit({ tex: 'fx_smoke', x: x - vx * 0.01, y: y - vy * 0.01, vx: rand(-6, 6), vy: rand(-10, -2), life: rand(0.7, 1.3), drag: 1, scale: [small ? 0.12 : 0.18, small ? 0.4 : 0.6], alpha: [0.45, 0], color: [0xc8c0d0, 0x55505e], rotV: rand(-1, 1) });
    }
    if (Math.random() < 0.25 * k) {
      this.emit({ tex: 'fx_px', x, y, vx: rand(-20, 20) - vx * 0.05, vy: rand(-20, 20) - vy * 0.05, life: 0.3, scale: [0.6, 0.3], alpha: [1, 0], color, additive: true });
    }
  }

  explosion(x: number, y: number, radius: number, color: number, debrisColors: number[], debrisCount: number) {
    const k = this.intensity;
    const R = radius;
    // 閃光
    this.emit({ tex: 'fx_glow', x, y, life: 0.32, scale: [R / 14, R / 7], alpha: [1, 0], color: 0xffffff, additive: true, depth: 70 });
    this.emit({ tex: 'fx_glow', x, y, life: 0.6, scale: [R / 10, R / 5], alpha: [0.85, 0], color: [color, 0xff3010], additive: true, depth: 69 });
    // 衝撃波リング
    this.emit({ tex: 'fx_ring', x, y, life: 0.42, scale: [0.05, R / 26], alpha: [0.9, 0], color: 0xfff0d0, additive: true, depth: 71 });
    this.emit({ tex: 'fx_ring', x, y, life: 0.6, scale: [0.05, R / 18], alpha: [0.5, 0], color, additive: true, depth: 71 });
    // 火球
    for (let i = 0; i < 18 * k; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(10, R * 3.2);
      this.emit({ tex: 'fx_glow', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, life: rand(0.3, 0.7), drag: 4, gravity: -30, scale: [R / 40, R / 90], alpha: [1, 0], color: [0xffe080, 0xff2a00], additive: true });
    }
    // 火花
    for (let i = 0; i < 26 * k; i++) {
      const a = rand(-Math.PI, 0.2);
      const sp = rand(120, 380);
      this.emit({ tex: 'fx_spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.3, 0.8), drag: 1.8, gravity: 300, scale: [0.6, 0.25], alpha: [1, 0.2], color: [0xffffff, 0xffa030], additive: true, stretch: true });
    }
    // 地形破片
    const n = Math.min(70, Math.round((10 + debrisCount * 0.06) * k));
    for (let i = 0; i < n && debrisColors.length > 0; i++) {
      const a = rand(-Math.PI * 0.95, -Math.PI * 0.05);
      const sp = rand(60, 260);
      this.emit({ tex: 'fx_px', x: x + rand(-R / 2, R / 2), y: y + rand(-R / 3, R / 3), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.7, 1.4), drag: 0.6, gravity: 420, scale: [rand(0.5, 1.2), 0.5], alpha: [1, 0.8], color: debrisColors[i % debrisColors.length], rotV: rand(-8, 8), depth: 55 });
    }
    // 煙
    for (let i = 0; i < 10 * k; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(10, 50);
      this.emit({ tex: 'fx_smoke', x: x + rand(-R / 2, R / 2), y: y + rand(-R / 2, R / 6), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 22, life: rand(1.0, 2.0), drag: 1.4, gravity: -14, scale: [R / 70, R / 26], alpha: [0.45, 0], color: [0x9a8e94, 0x4a4450], rotV: rand(-0.6, 0.6), depth: 52 });
    }
  }

  splitBurst(x: number, y: number, color: number) {
    this.emit({ tex: 'fx_glow', x, y, life: 0.25, scale: [0.4, 1.4], alpha: [1, 0], color, additive: true });
    this.emit({ tex: 'fx_ring', x, y, life: 0.3, scale: [0.05, 0.35], alpha: [0.9, 0], color, additive: true });
    for (let i = 0; i < 14; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(60, 160);
      this.emit({ tex: 'fx_spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.15, 0.35), drag: 3, scale: [0.5, 0.2], alpha: [1, 0], color, additive: true, stretch: true });
    }
  }

  perfect(x: number, y: number) {
    for (let r = 0; r < 3; r++) {
      this.emit({ tex: 'fx_ring', x, y, life: 0.5 + r * 0.15, scale: [0.05, 1.2 + r * 0.6], alpha: [1, 0], color: r % 2 ? 0x4dfcff : 0xff4df0, additive: true, depth: 75 });
    }
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const sp = rand(200, 360);
      this.emit({ tex: 'fx_spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.35, 0.6), drag: 2.5, scale: [0.8, 0.2], alpha: [1, 0], color: [0xffffff, i % 2 ? 0x4dfcff : 0xff4df0], additive: true, stretch: true, depth: 75 });
    }
  }

  dust(x: number, y: number, dir: number) {
    if (Math.random() > 0.35) return;
    this.emit({ tex: 'fx_smoke', x: x - dir * 10 + rand(-3, 3), y: y - 2, vx: -dir * rand(5, 20), vy: rand(-14, -4), life: rand(0.4, 0.8), drag: 2, scale: [0.12, 0.35], alpha: [0.5, 0], color: 0xb8a088 });
  }

  wreckSmoke(x: number, y: number) {
    if (Math.random() > 0.2) return;
    this.emit({ tex: 'fx_smoke', x: x + rand(-6, 6), y: y - 10, vx: rand(-4, 4), vy: rand(-26, -14), life: rand(1.4, 2.4), drag: 0.6, scale: [0.2, 0.9], alpha: [0.55, 0], color: [0x3a3238, 0x18161c], rotV: rand(-0.5, 0.5), depth: 48 });
    if (Math.random() < 0.3) this.emit({ tex: 'fx_glow', x: x + rand(-6, 6), y: y - 6, vx: rand(-4, 4), vy: rand(-20, -10), life: 0.5, scale: [0.18, 0.05], alpha: [0.9, 0], color: [0xffb040, 0xff3000], additive: true });
  }
}
