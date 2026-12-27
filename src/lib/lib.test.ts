import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeById, readBackup, toBackup } from './backup.ts';
import { handsToCsv, sessionsToCsv } from './csv.ts';
import { dateOrder, formatDateInput, parseDateInput } from './dates.ts';
import { handsToOhh } from './ohh.ts';
import { evaluate, oddsSteps, RANKS, type Card } from './poker.ts';
import { summarizeSessions, type SessionRecord } from './sessions.ts';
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

test('CSV export has one full row per hand', () => {
  const lines = handsToCsv([
    {
      id: 'x1', playedAt: new Date(2026, 0, 5, 9, 3, 7).getTime(), hero: parse('As Kd') as [Card, Card],
      opponents: [parse('Qh Qc'), parse('Ts 9s')] as [Card, Card][], board: parse('2s 7h Jd'),
      bigBlind: 2, pot: 300, invested: 100, equity: 0.25, variance: 0.18, share: 1,
    },
    { ...allIn(0.5, 1 / 3, 90), id: 'x2' },
  ]).split('\r\n');
  assert.equal(lines.length, 4); // header, two hands, trailing newline
  assert.equal(lines[1], '2026-01-05,09:03:07,As Kd,Qh Qc | Ts 9s,2s 7h Jd,Won,150,50,100,-12.5,112.5,25,100,x1');
  assert.match(lines[2], /,Chopped,90,45,-15,0,-15,50,33\.3333,x2$/);
  assert.equal(new Set(lines.slice(0, 3).map((l) => l.split(',').length)).size, 1);
});

test('OHH export balances for every street, table size and result', () => {
  const deck = parse('As Ks Qd Qh 9c 8c Js Jd 5h 5d 3c 3d Ah Kh 7s 6s Tc Th');
  const holes = Array.from({ length: 9 }, (_, i) => [deck[i * 2], deck[i * 2 + 1]] as [Card, Card]);
  const board = parse('2s 7h Qc 8d 4c');
  const hands: HandRecord[] = [];
  for (const seen of [0, 3, 4, 5])
    for (let n = 1; n <= 8; n++)
      for (const share of [1, 0, 1 / 2, 1 / (n + 1)])
        for (const [invested, extra] of [[50, 0], [50, 1.5], [0.4, 0], [0.75, 0.3], [33.33, 7.77], [50, -20]])
          hands.push({
            id: `h${hands.length}`, playedAt: 1.79e12, hero: holes[0], opponents: holes.slice(1, n + 1),
            board: board.slice(0, seen), bigBlind: 1, invested, pot: Math.max(invested * 1.1, invested * (n + 1) + extra),
            equity: 0.5, variance: 0.25, share,
          });
  const blocks = handsToOhh(hands).trimEnd().split('\n\n');
  assert.equal(blocks.length, hands.length);
  blocks.forEach((block, i) => {
    const { ohh } = JSON.parse(block);
    const h = hands[i];
    const paid = new Map<number, number>();
    let total = 0;
    for (const r of ohh.rounds) {
      r.actions.forEach((a: any, k: number) => {
        assert.equal(a.action_number, k);
        if (a.action === 'Bet') assert.notEqual(r.street, 'Preflop');
        if (!a.amount) return;
        assert.ok(a.amount > 0);
        total += a.amount;
        if (a.player_id !== undefined) paid.set(a.player_id, (paid.get(a.player_id) ?? 0) + a.amount);
      });
    }
    near(total, ohh.pots[0].amount, 1e-6);
    near(ohh.pots[0].amount, h.pot, 0.0051);
    for (const p of ohh.players) near(paid.get(p.id)!, p.starting_stack, 1e-6);
    near(paid.get(0)!, h.invested, 0.0051);
    const wins = ohh.pots[0].player_wins;
    near(wins.reduce((s: number, w: any) => s + w.win_amount, 0), ohh.pots[0].amount, 1e-6);
    near(wins.find((w: any) => w.player_id === 0)?.win_amount ?? 0, h.share * h.pot, 0.011);
    assert.deepEqual(ohh.rounds.flatMap((r: any) => r.cards).join(' '), '2s 7h Qc 8d 4c'.split(' ').slice(0, h.board.length).join(' '));
    assert.equal(ohh.rounds.at(-1).street, 'Showdown');
  });
});

test('a backup restores exactly, and bad files are refused', () => {
  const full: HandRecord = {
    id: 'a', playedAt: 1.79e12 + 123, hero: parse('As Kd') as [Card, Card],
    opponents: [parse('Qh Qc'), parse('2c 2d')] as [Card, Card][], board: parse('Ts 9h 3c'),
    bigBlind: 2, pot: 300.5, invested: 100, equity: 0.123456789012345, variance: 0.1, ways: [0, 0.1, 0.05, 0], share: 1 / 3,
  };
  const old: HandRecord = { ...full, id: 'b', playedAt: 1.78e12, board: [] };
  delete old.ways;
  const sessions: SessionRecord[] = [
    { id: 's1', playedAt: 1.79e12, type: 'cash', buyIn: 200, cashOut: 350.5 },
    { id: 's2', playedAt: 1.791e12, type: 'tourney', buyIn: 55, cashOut: 0 },
  ];
  const saved = { hands: [full, old], sessions };
  assert.deepEqual(readBackup(toBackup(saved)), saved);
  // The first version of the backup was a bare list of hands.
  const list = JSON.stringify(JSON.parse(toBackup(saved)).hands);
  assert.deepEqual(readBackup(list), { hands: [full, old], sessions: [] });
  const goodSession = JSON.parse(toBackup(saved)).sessions[0];
  for (const b of [{ type: 'other' }, { buyIn: -5 }, { cashOut: null }, { id: '' }])
    assert.throws(() => readBackup(JSON.stringify({ hands: [], sessions: [{ ...goodSession, ...b }] })));

  // Existing hands win, new ones slot in by date, and nothing is duplicated.
  const merged = mergeById([full], [{ ...full, share: 0 }, old, old]);
  assert.deepEqual(merged, [old, full]);

  const good = JSON.parse(toBackup(saved)).hands[0];
  const bad = [
    { ...good, id: 5 }, { ...good, playedAt: 'soon' }, { ...good, hero: ['As'] }, { ...good, hero: ['As', 'As'] },
    { ...good, hero: ['As', '1x'] }, { ...good, hero: ['As', 'Ks '] }, { ...good, opponents: [] }, { ...good, board: ['Ts'] },
    { ...good, pot: -1 }, { ...good, pot: '300' }, { ...good, invested: 999 }, { ...good, equity: 2 }, { ...good, bigBlind: 0 },
    { ...good, ways: ['x'] }, null, 7,
  ];
  for (const b of bad) assert.throws(() => readBackup(JSON.stringify([good, b])), JSON.stringify(b));
  assert.throws(() => readBackup('{}'));
  assert.throws(() => readBackup('not json'));
});

test('session summary', () => {
  const s = (type: 'cash' | 'tourney', buyIn: number, cashOut: number): SessionRecord => ({ id: 'x', playedAt: new Date(2026, 0, 5, 9, 3, 7).getTime(), type, buyIn, cashOut });
  const all = [s('cash', 100, 250), s('tourney', 50, 0), s('cash', 100, 100)];
  const sum = summarizeSessions(all);
  assert.deepEqual(sum.running, [0, 150, 100, 100]);
  assert.deepEqual(sum.byType, { cash: 150, tourney: -50 });
  assert.equal(sum.roi, 0.4);
  near(sum.winRate, 1 / 3, 1e-12);
  assert.equal(summarizeSessions([]).total, 0);
  assert.equal(summarizeSessions([s('tourney', 0, 20)]).roi, null);
  assert.equal(sessionsToCsv(all).split('\r\n')[2], '2026-01-05,09:03:07,Tourney,50,0,-50,x');
});

test('typed dates', () => {
  const uk = dateOrder('22/11/2001');
  const us = dateOrder('11/22/2001');
  assert.deepEqual([uk, us, dateOrder('2001-11-22'), dateOrder('?')].map((o) => o.join('/')), [
    'DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY/MM/DD', 'DD/MM/YYYY',
  ]);
  const type = (keys: string) => [...keys].reduce((text, key) => formatDateInput(text + key, uk), '');
  assert.equal(type('05122026'), '05/12/2026');
  assert.equal(type('5/1/2026'), '05/01/2026');
  assert.equal(type('051220269'), '05/12/2026');
  assert.equal(formatDateInput('05/', uk), '05');

  const now = new Date(2026, 11, 27, 9).getTime();
  const noon = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime();
  assert.equal(parseDateInput('05/12/2026', uk, now), noon(2026, 12, 5));
  assert.equal(parseDateInput('05/12/2026', us, now), noon(2026, 5, 12));
  assert.equal(parseDateInput('29/02/2024', uk, now), noon(2024, 2, 29));
  assert.equal(parseDateInput('27/12/2026', uk, now), now);
  for (const bad of ['', '5', '05/12/20', '31/02/2026', '29/02/2026', '00/01/2026', '01/13/2026', '28/12/2026', '01/01/0026'])
    assert.equal(parseDateInput(bad, uk, now), null, bad);
});

test('normal CDF', () => {
  near(normalCdf(0), 0.5, 1e-6);
  near(normalCdf(1.959964), 0.975, 1e-6);
  near(normalCdf(-2.326348), 0.01, 1e-6);
  near(normalQuantile(0.975), 1.959964, 1e-4);
});
