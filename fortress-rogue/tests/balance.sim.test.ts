import { describe, it } from 'vitest';
import { planAiAction } from '../src/ai/ai';
import { Battle } from '../src/core/battle';
import { Rng } from '../src/core/rng';
import type { TankId } from '../src/data/tanks';

/** バランス確認用シミュレーション（BALANCE=1 のときのみ実行） */
const run = process.env.BALANCE === '1' ? describe : describe.skip;

function duel(a: TankId, b: TankId, seed: number, stageId: string) {
  const bt = new Battle({ seed, stageId, mode: 'vsAi', units: [
    { tankId: a, team: 0, controller: 'ai', difficulty: 'hard', name: 'A' },
    { tankId: b, team: 1, controller: 'ai', difficulty: 'hard', name: 'B' },
  ] });
  const rng = new Rng(seed);
  for (let k = 0; k < 120 && bt.phase !== 'over'; k++) {
    while (bt.phase !== 'aiming' && (bt.phase as string) !== 'over') bt.step();
    if ((bt.phase as string) === 'over') break;
    const p = planAiAction(bt, bt.activeId, 'normal', rng, false);
    if (p.shot) {
      bt.apply({ type: 'weapon', weaponId: p.shot.weaponId });
      bt.apply({ type: 'face', facing: p.shot.facing });
      bt.apply({ type: 'aim', angle: p.shot.angle });
      bt.apply({ type: 'power', power: p.shot.power });
      bt.apply({ type: 'fire' });
    } else bt.apply({ type: 'endTurn' });
    bt.step();
  }
  const weapons = bt.eventLog.filter((e) => e.type === 'fire').map((e) => (e as { weaponId: string }).weaponId);
  const falls = bt.eventLog.filter((e) => e.type === 'destroyed' && (e as { cause: string }).cause === 'fall').length;
  return { result: bt.result, turns: bt.turn, weapons, falls };
}

run('balance', () => {
  it('matchups', () => {
    const tanks: TankId[] = ['storm', 'vulcan', 'phantom'];
    for (const a of tanks)
      for (const b of tanks) {
        if (a === b) continue;
        let wins = 0;
        let turns = 0;
        let falls = 0;
        const wc: Record<string, number> = {};
        const N = 12;
        for (let s = 0; s < N; s++) {
          const r = duel(a, b, 100 + s, ['canyon', 'sky', 'highland'][s % 3]);
          if (r.result === 'victory') wins++;
          turns += r.turns;
          falls += r.falls;
          for (const w of r.weapons) wc[w] = (wc[w] ?? 0) + 1;
        }
        console.log(`${a} vs ${b}: A win ${wins}/${N}, avg turns ${(turns / N).toFixed(1)}, falls ${falls}, weapons ${JSON.stringify(wc)}`);
      }
  }, 600000);
});
