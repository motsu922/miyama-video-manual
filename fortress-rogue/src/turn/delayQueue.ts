/**
 * ディレイ制ターン管理。
 * 各ユニットは「次回行動可能時刻 nextTime」を持ち、行動終了時にディレイを加算する。
 * nextTime が最小のユニットが次に行動する（同値なら最後の行動が古い方 → id の小さい方）。
 */
export interface TurnUnit {
  id: number;
  nextTime: number;
  alive: boolean;
  lastActSeq: number;
}

export function compareUnits(a: TurnUnit, b: TurnUnit): number {
  if (a.nextTime !== b.nextTime) return a.nextTime - b.nextTime;
  if (a.lastActSeq !== b.lastActSeq) return a.lastActSeq - b.lastActSeq;
  return a.id - b.id;
}

export function pickNext(units: readonly TurnUnit[]): TurnUnit | null {
  let best: TurnUnit | null = null;
  for (const u of units) {
    if (!u.alive) continue;
    if (!best || compareUnits(u, best) < 0) best = u;
  }
  return best;
}

export function computeDelay(baseDelay: number, movedPx: number, movePerPx: number, delayMult: number): number {
  return Math.round((baseDelay + movedPx * movePerPx) * delayMult);
}

export interface ForecastEntry {
  unitId: number;
  time: number;
}

/**
 * 今後 n 回の行動順を予測する。
 * @param expectedDelay ユニットが次に行動した場合に加算されるであろうディレイ（first: 現在行動中の分）
 */
export function forecast(
  units: readonly TurnUnit[],
  n: number,
  expectedDelay: (unitId: number, isCurrentAction: boolean) => number,
  currentId: number | null,
): ForecastEntry[] {
  const sim = units.filter((u) => u.alive).map((u) => ({ ...u }));
  const out: ForecastEntry[] = [];
  let seq = Math.max(0, ...sim.map((u) => u.lastActSeq)) + 1;
  // 現在行動中のユニットは、今の行動のディレイを加算済みとして扱う
  if (currentId !== null) {
    const cur = sim.find((u) => u.id === currentId);
    if (cur) {
      out.push({ unitId: cur.id, time: cur.nextTime });
      cur.nextTime += expectedDelay(cur.id, true);
      cur.lastActSeq = seq++;
    }
  }
  while (out.length < n && sim.length > 0) {
    const u = pickNext(sim);
    if (!u) break;
    out.push({ unitId: u.id, time: u.nextTime });
    u.nextTime += expectedDelay(u.id, false);
    u.lastActSeq = seq++;
  }
  return out;
}
