import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluate, oddsSteps, RANKS, type Card } from './poker.ts';
import { luckOdds, normalCdf, normalQuantile, summarize, type HandRecord } from './stats.ts';

const parse = (s: string): Card[] =>
  s.split(' ').filter(Boolean).map((c) => (RANKS.indexOf(c[0]) << 2) | 'shdc'.indexOf(c[1]));

const rate = (cards: Card[]) => {
  const m = [0, 0, 0, 0];
  for (const c of cards) m[c & 3] |= 1 << (c >> 2);
  return evaluate(m[0], m[1], m[2], m[3]);
};

const odds = (hands: string[], board = '') => {
  const steps = oddsSteps(hands.map((h) => parse(h) as [Card, Card]), parse(board));
  for (;;) {
    const s = steps.next();
    if (s.done) return s.value;
  }
};

const near = (actual: number, expected: number, tolerance: number) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);

test('all 2,598,960 five-card hands fall into the known category counts', () => {
  const counts = new Array(9).fill(0);
  const m = [0, 0, 0, 0];
  const deal = (from: number, left: number) => {
    if (!left) {
      counts[evaluate(m[0], m[1], m[2], m[3]) >> 26]++;
      return;
    }
    for (let c = from; c <= 52 - left; c++) {
      m[c & 3] ^= 1 << (c >> 2);
      deal(c + 1, left - 1);
      m[c & 3] ^= 1 << (c >> 2);
    }
  };
  deal(0, 5);
  assert.deepEqual(counts, [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40]);
});

test('a seven-card score equals the best of its 21 five-card hands', () => {
  for (let n = 0; n < 50_000; n++) {
    const deck = Array.from({ length: 52 }, (_, i) => i);
    const seven = Array.from({ length: 7 }, () => deck.splice(Math.floor(Math.random() * deck.length), 1)[0]);
    let best = 0;
    for (let i = 0; i < 7; i++)
      for (let j = i + 1; j < 7; j++) best = Math.max(best, rate(seven.filter((_, k) => k !== i && k !== j)));
    assert.equal(rate(seven), best);
  }
});

test('ranks close hands correctly', () => {
  const beats = (a: string, b: string) => assert.ok(rate(parse(a)) > rate(parse(b)), `${a} > ${b}`);
  beats('2s 3h 4d 5c 6s', 'As 2h 3d 4c 5s');
  beats('As Ah Kd Kc 3s', 'As Ah Qd Qc Ks');
  beats('3s 3h 3d 2c 2s', '2s 2h 2d Ac As');
  beats('As Ah 7d 6c 5s', 'As Ah 7d 6c 4s');
});

test('preflop odds match published figures', () => {
  near(odds(['As Ah', 'Kd Kc']).equity, 0.819, 0.01);
  near(odds(['As Ks', 'Qd Qh']).equity, 0.46, 0.01);
  const same = odds(['As Kh', 'Ad Kc']);
  near(same.equity, 0.5, 0.01);
  assert.ok(same.tie > 0.9);
});

test('postflop odds are exact', () => {
  // Nine spades are left, but the Qs makes quads and the 8s fills up the queens.
  const turn = odds(['As Ks', 'Qd Qh'], '2s 7s Qc 8d');
  assert.equal(turn.exact, true);
  near(turn.win, 7 / 44, 1e-9);
  const river = odds(['As Ah', 'Kd Kc'], '2s 7h 9d Jc 3s');
  assert.equal(river.win, 1);
  assert.equal(river.variance, 0);
});

test('a board that plays for everyone splits nine ways', () => {
  const hands = ['2s 3s', '2h 3h', '2d 3d', '2c 3c', '4s 5h', '4h 5s', '4d 5c', '4c 5d', '6s 7h'];
  const o = odds(hands, 'Ts Js Qs Ks As');
  assert.equal(o.ways[9], 1);
  near(o.equity, 1 / 9, 1e-12);
});

test('equities of all nine players add up to one', () => {
  const hands = ['As Ah', 'Kd Kc', 'Qs Qh', 'Js Ts', '9h 8h', '7d 7c', 'Ac Kh', '5s 4s', '2d 2c'];
  let sum = 0;
  hands.forEach((h, i) => (sum += odds([h, ...hands.filter((_, j) => j !== i)], '3s 6h Jd').equity));
  near(sum, 1, 1e-9);
});

test('summary tracks both lines', () => {
  const hand = (share: number): HandRecord => ({
    id: '', playedAt: 0, hero: [0, 1], opponents: [[2, 3]], board: [],
    bigBlind: 2, pot: 200, invested: 100, equity: 0.5, variance: 0.25, share,
  });
  const s = summarize([hand(1), hand(1), hand(1), hand(0)]);
  assert.deepEqual(s.expected, [0, 0, 0, 0, 0]);
  assert.deepEqual(s.actual, [0, 50, 100, 150, 100]);
  assert.equal(s.deviation, 100);
});

const allIn = (equity: number, share: number, pot = 100): HandRecord => ({
  id: '', playedAt: 0, hero: [0, 1], opponents: [[2, 3]], board: [], bigBlind: 1,
  pot, invested: pot / 2, equity, variance: equity * (1 - equity), share,
});

test('losing one flip puts you with everyone else who would have lost it', () => {
  const lost = luckOdds([allIn(0.47, 0)])!;
  near(lost.better, 0.47, 1e-9);
  near(lost.same, 0.53, 1e-9);
  near(lost.worse, 0, 1e-9);
  const won = luckOdds([allIn(0.47, 1)])!;
  near(won.worse, 0.53, 1e-9);
});

test('luck odds count chops, with or without saved chances', () => {
  // 40% win, 20% chop, 40% lose.
  const old = { ...allIn(0.5, 0.5), variance: 0.45 - 0.25 };
  for (const h of [old, { ...old, ways: [0, 0.4, 0.2] }]) {
    const o = luckOdds([h])!;
    near(o.worse, 0.4, 1e-9);
    near(o.same, 0.2, 1e-9);
    near(o.better, 0.4, 1e-9);
  }
});

test('luck odds match the binomial over several hands', () => {
  // Won 2 of 4 flips: worse is 0 or 1 wins (5/16), same is 6/16.
  const o = luckOdds([allIn(0.5, 1), allIn(0.5, 0), allIn(0.5, 1), allIn(0.5, 0)])!;
  near(o.worse, 5 / 16, 1e-9);
  near(o.same, 6 / 16, 1e-9);
  assert.equal(luckOdds([allIn(1, 1)]), null);
  assert.equal(luckOdds([]), null);
});

test('luck odds agree with the normal curve over many uneven hands', () => {
  const hands = Array.from({ length: 200 }, (_, i) =>
    allIn(0.3 + ((i * 37) % 50) / 100, i % 9 < 5 ? 1 : 0, 20 + ((i * 53) % 181) + i / 1000));
  const { luck, deviation } = summarize(hands);
  const o = luckOdds(hands)!;
  near(o.worse + o.same + o.better, 1, 1e-9);
  near(o.worse + o.same / 2, normalCdf(luck / deviation), 0.01);
});

test('normal CDF', () => {
  near(normalCdf(0), 0.5, 1e-6);
  near(normalCdf(1.959964), 0.975, 1e-6);
  near(normalCdf(-2.326348), 0.01, 1e-6);
  near(normalQuantile(0.975), 1.959964, 1e-4);
});
