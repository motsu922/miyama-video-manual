import { describe, expect, it } from 'vitest';
import { computeDelay, forecast, pickNext } from '../src/turn/delayQueue';
import type { TurnUnit } from '../src/turn/delayQueue';
import { DEFAULT_DELAYS } from '../src/data/delays';

describe('delay queue', () => {
  it('picks the unit with the earliest next action time', () => {
    const units: TurnUnit[] = [
      { id: 0, nextTime: 300, alive: true, lastActSeq: 1 },
      { id: 1, nextTime: 200, alive: true, lastActSeq: 2 },
      { id: 2, nextTime: 100, alive: false, lastActSeq: 0 },
    ];
    expect(pickNext(units)?.id).toBe(1);
  });

  it('breaks ties by the least recent action', () => {
    const units: TurnUnit[] = [
      { id: 0, nextTime: 200, alive: true, lastActSeq: 5 },
      { id: 1, nextTime: 200, alive: true, lastActSeq: 3 },
    ];
    expect(pickNext(units)?.id).toBe(1);
  });

  it('low-delay units act more often', () => {
    const units: TurnUnit[] = [
      { id: 0, nextTime: 0, alive: true, lastActSeq: 0 },
      { id: 1, nextTime: 0, alive: true, lastActSeq: 0 },
    ];
    const order = forecast(units, 10, (id) => (id === 0 ? 100 : 300), null).map((e) => e.unitId);
    expect(order.filter((i) => i === 0).length).toBeGreaterThan(order.filter((i) => i === 1).length * 2);
  });

  it('delay table values from external data and movement add up', () => {
    expect(DEFAULT_DELAYS.normalShot).toBe(200);
    expect(DEFAULT_DELAYS.splitShot).toBe(300);
    expect(DEFAULT_DELAYS.terrainShot).toBe(350);
    expect(DEFAULT_DELAYS.moveOnly).toBe(100);
    expect(computeDelay(200, 50, 0.6, 1)).toBe(230);
    expect(computeDelay(200, 0, 0.6, 1.5)).toBe(300);
  });
});
