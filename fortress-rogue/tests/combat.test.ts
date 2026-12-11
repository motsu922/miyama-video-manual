import { describe, expect, it } from 'vitest';
import { computeHit } from '../src/combat/damage';
import { DEFAULT_HIT } from '../src/data/hit';
import { TANKS } from '../src/data/tanks';
import { WEAPONS } from '../src/data/weapons';

const target = { id: 1, x: 100, y: 200, facing: 1 as const, def: TANKS.storm };
const wh = WEAPONS.normal.warhead;

describe('hit classification', () => {
  it('direct hit = 100%', () => {
    const r = computeHit(target, { x: 110, y: 195, directTankId: 1 }, wh, 1, DEFAULT_HIT)!;
    expect(r.hitType).toBe('direct');
    expect(r.damage).toBe(wh.damage);
  });

  it('weak point precision hit = 150%', () => {
    const wp = TANKS.storm.weakPoints[0];
    const r = computeHit(target, { x: 100 + wp.x + wp.w / 2, y: 200 + wp.y + wp.h / 2, directTankId: 1 }, wh, 1, DEFAULT_HIT)!;
    expect(r.hitType).toBe('weak');
    expect(r.damage).toBe(Math.round(wh.damage * 1.5));
  });

  it('weak point is mirrored by facing', () => {
    const wp = TANKS.vulcan.weakPoints[0]; // 後部
    const px = wp.x + wp.w / 2;
    const left = { ...target, def: TANKS.vulcan, facing: -1 as const };
    const r = computeHit(left, { x: 100 - px, y: 200 + wp.y + wp.h / 2, directTankId: 1 }, wh, 1, DEFAULT_HIT)!;
    expect(r.hitType).toBe('weak');
  });

  it('near miss = 80%', () => {
    const r = computeHit(target, { x: 100 + 13 + 4, y: 199 }, wh, 1, DEFAULT_HIT)!;
    expect(r.hitType).toBe('near');
    expect(r.damage).toBe(Math.round(wh.damage * 0.8));
  });

  it('blast damage is at most 50% and decays with distance', () => {
    const close = computeHit(target, { x: 100 + 13 + 8, y: 199 }, wh, 1, DEFAULT_HIT)!;
    const far = computeHit(target, { x: 100 + 13 + 25, y: 199 }, wh, 1, DEFAULT_HIT)!;
    expect(close.hitType).toBe('blast');
    expect(close.damage).toBeLessThanOrEqual(wh.damage * 0.5);
    expect(far.damage).toBeLessThan(close.damage);
    expect(computeHit(target, { x: 100 + 13 + 40, y: 199 }, wh, 1, DEFAULT_HIT)).toBeNull();
  });

  it('multipliers are adjustable via the hit table', () => {
    const r = computeHit(target, { x: 110, y: 195, directTankId: 1 }, wh, 1, { ...DEFAULT_HIT, direct: 2 })!;
    expect(r.damage).toBe(wh.damage * 2);
  });

  it('firepower and armor scale damage', () => {
    const r = computeHit({ ...target, def: TANKS.vulcan }, { x: 110, y: 195, directTankId: 1 }, wh, TANKS.vulcan.firepower, DEFAULT_HIT)!;
    expect(r.damage).toBe(Math.round(wh.damage * TANKS.vulcan.firepower * TANKS.vulcan.armor));
  });
});
