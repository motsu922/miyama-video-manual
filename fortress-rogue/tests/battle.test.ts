import { describe, expect, it } from 'vitest';
import { planAiAction } from '../src/ai/ai';
import { Battle } from '../src/core/battle';
import type { BattleSetup } from '../src/core/types';
import { Rng } from '../src/core/rng';

const setup = (seed = 42, stageId = 'canyon', enemyTank: 'storm' | 'vulcan' | 'phantom' = 'storm'): BattleSetup => ({
  seed,
  stageId,
  mode: 'vsAi',
  units: [
    { tankId: 'storm', team: 0, controller: 'human', name: 'P1' },
    { tankId: enemyTank, team: 1, controller: 'ai', difficulty: 'normal', name: 'CPU' },
  ],
});

function runUntilAiming(b: Battle, max = 20000) {
  for (let i = 0; i < max && b.phase !== 'aiming' && b.phase !== 'over'; i++) b.step();
}

/** AI同士で決着まで戦わせる */
function autoPlay(b: Battle, maxTurns = 80) {
  const rng = new Rng(7);
  for (let turn = 0; turn < maxTurns && b.phase !== 'over'; turn++) {
    runUntilAiming(b);
    if ((b.phase as string) === 'over') break;
    const me = b.active!;
    const plan = planAiAction(b, me.id, 'hard', rng, false);
    if (plan.shot) {
      b.apply({ type: 'weapon', weaponId: plan.shot.weaponId });
      b.apply({ type: 'face', facing: plan.shot.facing });
      b.apply({ type: 'aim', angle: plan.shot.angle });
      b.apply({ type: 'power', power: plan.shot.power });
      b.apply({ type: 'fire' });
    } else b.apply({ type: 'endTurn' });
    b.step();
  }
  runUntilAiming(b);
}

describe('Battle', () => {
  it('places tanks on the ground and starts with the earliest unit', () => {
    const b = new Battle(setup());
    expect(b.tanks.every((t) => t.grounded)).toBe(true);
    expect(b.phase).toBe('aiming');
    const a = b.active!;
    expect(b.tanks.every((t) => t.nextTime >= a.nextTime)).toBe(true);
  });

  it('firing destroys terrain, advances the delay clock and passes the turn', () => {
    const b = new Battle(setup());
    const first = b.active!;
    const before = b.terrain.countSolid();
    const t0 = first.nextTime;
    b.apply({ type: 'aim', angle: 30 });
    b.apply({ type: 'power', power: 30 });
    b.apply({ type: 'fire' });
    expect(b.phase).toBe('flight');
    runUntilAiming(b);
    expect(b.terrain.countSolid()).toBeLessThan(before);
    expect(first.nextTime).toBe(t0 + b.delayFor(first, true, undefined, 0));
    const ev = b.eventLog.map((e) => e.type);
    expect(ev).toContain('explosion');
    expect(ev).toContain('turnEnd');
  });

  it('movement is limited per turn and adds delay', () => {
    const b = new Battle(setup(3, 'highland'));
    const t = b.active!;
    const def = b.defOf(t);
    b.apply({ type: 'move', dir: 1 });
    for (let i = 0; i < 2000; i++) b.step();
    expect(t.moveUsed).toBeLessThanOrEqual(def.moveRange + 0.001);
    b.apply({ type: 'move', dir: 0 });
    const t0 = t.nextTime;
    const moved = t.moveUsed;
    b.apply({ type: 'endTurn' });
    runUntilAiming(b);
    if (t.alive) expect(t.nextTime - t0).toBe(Math.round((100 + moved * b.delays.movePerPx) * def.delayMult));
  });

  it('wind is updated at the start of each action, not during flight', () => {
    const b = new Battle(setup(11));
    const winds: number[] = [];
    for (let k = 0; k < 6 && b.phase !== 'over'; k++) {
      winds.push(b.wind);
      b.apply({ type: 'aim', angle: 80 });
      b.apply({ type: 'power', power: 20 });
      b.apply({ type: 'fire' });
      const w = b.wind;
      while (b.phase === 'flight') {
        b.step();
        if (b.phase === 'flight') expect(b.wind).toBe(w);
      }
      runUntilAiming(b);
    }
    expect(new Set(winds).size).toBeGreaterThan(1);
  });

  it('a heavier weapon delays the next action more than a light one', () => {
    const light = new Battle(setup(5));
    const heavy = new Battle(setup(5));
    const a = light.active!;
    const b = heavy.active!;
    expect(heavy.delayFor(b, true, undefined, 0)).toBe(light.delayFor(a, true, undefined, 0));
    heavy.apply({ type: 'weapon', weaponId: 'terrain' });
    expect(heavy.delayFor(b, true)).toBeGreaterThan(light.delayFor(a, true));
    const f = heavy.forecast(5);
    expect(f).toHaveLength(5);
    expect(f[0].unitId).toBe(b.id);
  });

  it('a phantom (low delay) acts more often than a vulcan (high delay)', () => {
    const b = new Battle({
      seed: 9,
      stageId: 'highland',
      mode: 'vsAi',
      units: [
        { tankId: 'phantom', team: 0, controller: 'human', name: 'P' },
        { tankId: 'vulcan', team: 1, controller: 'ai', name: 'V' },
      ],
    });
    const order = b.forecast(12).map((e) => e.unitId);
    expect(order.filter((i) => i === 0).length).toBeGreaterThan(order.filter((i) => i === 1).length);
  });

  it('replays to an identical state from seed + recorded commands', () => {
    const b = new Battle(setup(1234));
    autoPlay(b, 6);
    const rec = b.record();
    const r = Battle.replay(rec.setup, rec.commands, b.tick);
    expect(r.stateHash()).toBe(b.stateHash());
    expect(r.terrain.serialize().data).toBe(rec.terrain.data);
  });

  it('a tank whose ground is destroyed down to the void falls out and is destroyed', () => {
    const b = new Battle(setup(8, 'sky'));
    const enemy = b.tanks[1];
    // 敵の真下を奈落まで掘り抜く
    for (let y = enemy.y - 10; y < b.terrain.height; y += 20) b.terrain.carve(enemy.x, y, 30, 'circle', 1);
    for (let i = 0; i < 600 && enemy.alive; i++) b.step();
    expect(enemy.alive).toBe(false);
    expect(enemy.deathCause).toBe('fall');
    b.apply({ type: 'endTurn' });
    runUntilAiming(b);
    expect(b.phase).toBe('over');
    expect(b.result).toBe('victory');
  });

  it('AI vs AI battles reach a decision', () => {
    for (const seed of [1, 2]) {
      const b = new Battle(setup(seed, seed === 1 ? 'canyon' : 'highland', 'phantom'));
      autoPlay(b, 80);
      expect(b.phase).toBe('over');
      expect(b.result === 'victory' || b.result === 'defeat').toBe(true);
    }
  }, 60000);
});
