import { describe, expect, it } from 'vitest';
import { simulateShot } from '../src/combat/shot';
import { FIXED_DT, GRAVITY } from '../src/data/balance';
import { WEAPONS } from '../src/data/weapons';
import { launchVelocity, stepProjectile } from '../src/physics/projectile';
import type { HitboxView, Projectile } from '../src/physics/projectile';
import { dropToGround, moveStep, settleStep } from '../src/physics/tankBody';
import type { TankBody } from '../src/physics/tankBody';
import { Material, Terrain } from '../src/terrain/terrain';

function flat(w = 2000, h = 400, top = 300): Terrain {
  const t = new Terrain(w, h);
  for (let y = top; y < h; y++) for (let x = 0; x < w; x++) t.set(x, y, Material.Dirt);
  return t;
}

function shell(angle: number, power: number, x = 100, y = 299, weapon = WEAPONS.normal): Projectile {
  const v = launchVelocity(weapon, angle, power, 1);
  return { id: 1, ownerId: 99, weaponId: weapon.id, generation: 0, x, y, vx: v.vx, vy: v.vy, t: 0, prevVy: v.vy, warhead: weapon.warhead, alive: true };
}

describe('projectile physics', () => {
  it('lands near the analytic range on flat ground without wind', () => {
    const terrain = flat();
    const r = simulateShot({ terrain, tanks: [], wind: 0 }, shell(45, 80));
    const v = (WEAPONS.normal.muzzleSpeed * 80) / 100;
    const analytic = (v * v) / GRAVITY;
    expect(r.impacts).toHaveLength(1);
    expect(Math.abs(r.impacts[0].x - 100 - analytic)).toBeLessThan(6);
  });

  it('angle, power and wind each change the trajectory', () => {
    const terrain = flat();
    const base = simulateShot({ terrain, tanks: [], wind: 0 }, shell(45, 70)).impacts[0].x;
    const steeper = simulateShot({ terrain, tanks: [], wind: 0 }, shell(60, 70)).impacts[0].x;
    const stronger = simulateShot({ terrain, tanks: [], wind: 0 }, shell(45, 80)).impacts[0].x;
    const tail = simulateShot({ terrain, tanks: [], wind: 8 }, shell(45, 70)).impacts[0].x;
    const head = simulateShot({ terrain, tanks: [], wind: -8 }, shell(45, 70)).impacts[0].x;
    expect(steeper).toBeLessThan(base);
    expect(stronger).toBeGreaterThan(base);
    expect(tail).toBeGreaterThan(base + 20);
    expect(head).toBeLessThan(base - 20);
  });

  it('weapon wind factor and mass change wind influence', () => {
    const terrain = flat();
    const drift = (w: typeof WEAPONS.normal) =>
      simulateShot({ terrain, tanks: [], wind: 8 }, shell(60, 70, 100, 299, w)).impacts[0].x -
      simulateShot({ terrain, tanks: [], wind: 0 }, shell(60, 70, 100, 299, w)).impacts[0].x;
    expect(Math.abs(drift(WEAPONS.terrain))).toBeLessThan(Math.abs(drift(WEAPONS.normal)));
  });

  it('is deterministic', () => {
    const terrain = flat();
    const a = simulateShot({ terrain, tanks: [], wind: 3 }, shell(52.3, 66.1));
    const b = simulateShot({ terrain, tanks: [], wind: 3 }, shell(52.3, 66.1));
    expect(a.impacts[0]).toEqual(b.impacts[0]);
  });

  it('does not tunnel through a 1px wall even at very high speed', () => {
    const terrain = new Terrain(1000, 400);
    for (let y = 0; y < 400; y++) terrain.set(500, y, Material.Rock);
    const p = shell(0, 100, 100, 200);
    p.vx = 20000; // 1ステップで約166px進む速度
    const w = WEAPONS.normal;
    let col = null;
    for (let i = 0; i < 10 && !col; i++) col = stepProjectile(p, w, { terrain, tanks: [], wind: 0 }, FIXED_DT);
    expect(col?.kind).toBe('terrain');
    expect(Math.floor(col!.x)).toBe(500);
  });

  it('does not tunnel through a tank hitbox', () => {
    const terrain = new Terrain(2000, 400);
    const tank: HitboxView = { id: 5, x: 600, y: 210, w: 4, h: 20, alive: true };
    const p = shell(0, 100, 100, 200);
    p.vx = 30000;
    let col = null;
    for (let i = 0; i < 10 && !col; i++) col = stepProjectile(p, WEAPONS.normal, { terrain, tanks: [tank], wind: 0 }, FIXED_DT);
    expect(col?.kind).toBe('tank');
  });

  it('split shell spawns multiple bomblets', () => {
    const terrain = flat();
    const r = simulateShot({ terrain, tanks: [], wind: 0 }, shell(50, 75, 100, 299, WEAPONS.split));
    expect(r.impacts.length).toBe(WEAPONS.split.split!.count);
    const xs = r.impacts.map((i) => i.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(40);
  });
});

describe('tank body', () => {
  function body(x: number): TankBody {
    return { x, y: 0, vy: 0, grounded: false, slope: 0, halfSpan: 10, fellOut: false };
  }

  it('drops to ground and falls when support is destroyed', () => {
    const t = flat(400, 400, 300);
    const b = body(200);
    dropToGround(b, t);
    expect(b.y).toBe(300);
    expect(b.grounded).toBe(true);
    t.carve(200, 300, 30, 'circle', 1);
    for (let i = 0; i < 240; i++) settleStep(b, t, FIXED_DT);
    expect(b.y).toBeGreaterThan(310);
    expect(b.grounded).toBe(true);
  });

  it('falls out of the stage over a gap', () => {
    const t = flat(400, 400, 300);
    for (let x = 150; x < 260; x++) for (let y = 0; y < 400; y++) t.set(x, y, 0);
    const b = body(200);
    b.y = 300;
    let out = false;
    for (let i = 0; i < 600 && !out; i++) out = settleStep(b, t, FIXED_DT);
    expect(out).toBe(true);
  });

  it('climbs gentle slopes and stops at steep walls', () => {
    const t = new Terrain(400, 400);
    for (let x = 0; x < 400; x++) {
      const top = x < 200 ? 300 - Math.floor((x - 0) * 0.3) : 100; // 200以降は壁
      for (let y = Math.max(0, top); y < 400; y++) t.set(x, y, Material.Dirt);
    }
    const b = body(50);
    dropToGround(b, t);
    const y0 = b.y;
    let moved = 0;
    for (let i = 0; i < 2000; i++) moved += moveStep(b, t, 1, { speed: 50, climbMaxDeg: 45 }, FIXED_DT);
    expect(b.y).toBeLessThan(y0 - 20); // 登った
    expect(b.x).toBeLessThan(200); // 壁で停止
    expect(moved).toBeGreaterThan(100);
  });
});
