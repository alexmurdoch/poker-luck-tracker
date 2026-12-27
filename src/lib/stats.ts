import type { Card } from './poker';

export type HandRecord = {
  id: string;
  playedAt: number;
  hero: [Card, Card];
  opponents: [Card, Card][];
  board: Card[];
  /** Size of a big blind in the units of `pot`. 1 for new hands, which are entered in bb. */
  bigBlind: number;
  /** `invested` is what you put into `pot`. */
  pot: number;
  invested: number;
  equity: number;
  variance: number;
  /** Chance of each k-way share of the pot (see Odds.ways). Missing on the earliest saved hands. */
  ways?: number[];
  /** Share of the pot actually received: 1 won, 0 lost, 1/n for an n-way chop. */
  share: number;
};

export const potBb = (h: HandRecord) => h.pot / h.bigBlind;
export const expectedBb = (h: HandRecord) => (h.equity * h.pot - h.invested) / h.bigBlind;
export const actualBb = (h: HandRecord) => (h.share * h.pot - h.invested) / h.bigBlind;

/** Standard normal CDF (Abramowitz & Stegun 7.1.26, error < 1.5e-7). */
export function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly =
    t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const tail = 0.5 * poly * Math.exp(-x * x);
  return z >= 0 ? 1 - tail : tail;
}

export type Summary = {
  count: number;
  averageEquity: number;
  averageExpected: number;
  averageActual: number;
  /** Running totals in bb, starting from 0 before the first hand. */
  expected: number[];
  actual: number[];
  /** Total won above (or below) expectation, in bb. */
  luck: number;
  /** One standard deviation of `luck`, in bb. */
  deviation: number;
};

/** `hands` must be oldest first. */
export function summarize(hands: HandRecord[]): Summary {
  const expected = [0];
  const actual = [0];
  let equity = 0;
  let variance = 0;
  for (const h of hands) {
    expected.push(expected[expected.length - 1] + expectedBb(h));
    actual.push(actual[actual.length - 1] + actualBb(h));
    equity += h.equity;
    variance += h.variance * potBb(h) ** 2;
  }
  const count = hands.length;
  const ev = expected[count];
  const won = actual[count];
  const luck = won - ev;
  const deviation = Math.sqrt(variance);
  const per = Math.max(count, 1);
  return {
    count,
    averageEquity: equity / per,
    averageExpected: ev / per,
    averageActual: won / per,
    expected,
    actual,
    luck,
    deviation,
  };
}

/** The z-score with this much of the normal curve to its left. */
export function normalQuantile(p: number): number {
  let low = -6;
  let high = 6;
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    if (normalCdf(mid) < p) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

/** Every share of the pot this hand could have paid, with its chance. */
function outcomes(h: HandRecord): { share: number; chance: number }[] {
  let ways = h.ways;
  if (!ways) {
    // Rebuild win and chop chances from the mean and variance. Exact heads-up.
    const square = h.variance + h.equity ** 2;
    const chop = Math.max(0, Math.min(1, 4 * (h.equity - square)));
    ways = [0, Math.max(0, h.equity - chop / 2), chop];
  }
  const list = ways.map((chance, k) => ({ share: k ? 1 / k : 0, chance: k ? chance : 0 }));
  list[0].chance = Math.max(0, 1 - list.reduce((sum, o) => sum + o.chance, 0));
  return list.filter((o) => o.chance > 1e-12);
}

const MAX_EXACT_HANDS = 200;
const MAX_TOTALS = 2000;

export type LuckOdds = {
  /** Chance of the same hands paying less, the same, or more than they did. */
  worse: number;
  same: number;
  better: number;
};

/**
 * Compares your results with everyone who could have played the same hands.
 * Null when no outcome was ever in doubt, so luck played no part.
 */
export function luckOdds(hands: HandRecord[]): LuckOdds | null {
  const { luck, deviation } = summarize(hands);
  if (deviation === 0) return null;
  if (hands.length > MAX_EXACT_HANDS) {
    // By now the totals follow a normal curve closely.
    const worse = normalCdf(luck / deviation);
    return { worse, same: 0, better: 1 - worse };
  }

  // Build up the chance of every possible total winnings, one hand at a time.
  let unit = 1e-4; // bb
  let mine = 0;
  let totals = new Map([[0, 1]]);
  for (const h of hands) {
    const paid = (share: number) => Math.round((share * potBb(h)) / unit);
    const options = outcomes(h);
    const next = new Map<number, number>();
    for (const [total, chance] of totals) {
      for (const o of options) {
        const key = total + paid(o.share);
        next.set(key, (next.get(key) ?? 0) + chance * o.chance);
      }
    }
    mine += paid(h.share);
    totals = next;
    // Merge neighbouring totals when there are too many to track.
    while (totals.size > MAX_TOTALS) {
      const merged = new Map<number, number>();
      for (const [total, chance] of totals) {
        const key = Math.round(total / 2);
        merged.set(key, (merged.get(key) ?? 0) + chance);
      }
      totals = merged;
      mine = Math.round(mine / 2);
      unit *= 2;
    }
  }

  const odds = { worse: 0, same: 0, better: 0 };
  for (const [total, chance] of totals) {
    odds[total < mine ? 'worse' : total > mine ? 'better' : 'same'] += chance;
  }
  return odds;
}
