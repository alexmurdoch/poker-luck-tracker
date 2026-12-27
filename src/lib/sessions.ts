export type SessionRecord = {
  id: string;
  playedAt: number;
  type: 'cash' | 'tourney';
  buyIn: number;
  cashOut: number;
};

export const typeName = { cash: 'Cash game', tourney: 'Tourney' } as const;

export const profit = (s: SessionRecord) => s.cashOut - s.buyIn;

/** `sessions` must be oldest first. */
export function summarizeSessions(sessions: SessionRecord[]) {
  const running = [0];
  const byType = { cash: 0, tourney: 0 };
  let boughtIn = 0;
  let winners = 0;
  for (const s of sessions) {
    running.push(running[running.length - 1] + profit(s));
    byType[s.type] += profit(s);
    boughtIn += s.buyIn;
    if (profit(s) > 0) winners++;
  }
  const count = sessions.length;
  const total = running[count];
  return {
    count,
    total,
    average: total / Math.max(count, 1),
    winRate: winners / Math.max(count, 1),
    /** Profit as a share of everything bought in for. Null if you never paid to play. */
    roi: boughtIn > 0 ? total / boughtIn : null,
    byType,
    /** Running profit, starting from 0 before the first session. */
    running,
  };
}
