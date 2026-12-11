import { describe, expect, it } from 'vitest';
import { planAiAction, positionSafety, simulateMove } from '../src/ai/ai';
import { Battle } from '../src/core/battle';
import { Rng } from '../src/core/rng';
import type { Difficulty } from '../src/core/types';

function battle(seed: number, stageId = 'highland') {
  return new Battle({
    seed,
    stageId,
    mode: 'vsAi',
    units: [
      { tankId: 'storm', team: 0, controller: 'ai', name: 'A' },
      { tankId: 'storm', team: 1, controller: 'ai', name: 'B' },
    ],
  });
}

/** 指定難易度で1発撃ち、敵に与えたダメージを返す */
function shootOnce(seed: number, d: Difficulty, rngSeed: number) {
  const b = battle(seed);
  const me = b.active!;
  const plan = planAiAction(b, me.id, d, new Rng(rngSeed), false);
  if (!plan.shot) return { dmg: 0, ms: plan.thinkMs, self: 0 };
  b.apply({ type: 'weapon', weaponId: plan.shot.weaponId });
  b.apply({ type: 'face', facing: plan.shot.facing });
  b.apply({ type: 'aim', angle: plan.shot.angle });
  b.apply({ type: 'power', power: plan.shot.power });
  b.apply({ type: 'fire' });
  while (b.phase === 'flight' || b.phase === 'settling') b.step();
  const enemy = b.tanks.find((t) => t.team !== me.team)!;
  return { dmg: enemy.maxHp - enemy.hp, ms: plan.thinkMs, self: me.maxHp - me.hp };
}

describe('AI', () => {
  it('HARD reliably damages the enemy with the same physics as the player', () => {
    let total = 0;
    let hits = 0;
    for (let s = 1; s <= 5; s++) {
      const r = shootOnce(s, 'hard', s);
      total += r.dmg;
      if (r.dmg > 0) hits++;
      expect(r.self).toBe(0);
    }
    expect(hits).toBeGreaterThanOrEqual(4);
    expect(total).toBeGreaterThan(600);
  }, 30000);

  it('EASY is clearly less accurate than HARD', () => {
    let easy = 0;
    let hard = 0;
    for (let s = 1; s <= 6; s++) {
      easy += shootOnce(s, 'easy', 100 + s).dmg;
      hard += shootOnce(s, 'hard', 100 + s).dmg;
    }
    expect(hard).toBeGreaterThan(easy);
  }, 30000);

  it('thinks within a reasonable time budget', () => {
    const r = shootOnce(3, 'normal', 1);
    expect(r.ms).toBeLessThan(1500);
  }, 10000);

  it('movement simulation detects falling into a chasm and safety reflects edges', () => {
    const b = battle(4, 'sky');
    const me = b.tanks[0];
    // 左端の奈落へ向かって最大まで移動
    const sim = simulateMove(b.terrain, { ...me, x: 70, y: b.terrain.firstSolidBelow(70, 0) }, -200);
    expect(sim.ok).toBe(false);
    const safeMid = positionSafety(b.terrain, me.x, me.y);
    const edge = positionSafety(b.terrain, 60, b.terrain.firstSolidBelow(60, 0));
    expect(edge).toBeLessThan(safeMid);
  });
});
