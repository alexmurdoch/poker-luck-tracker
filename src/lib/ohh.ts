import { evaluate, type Card } from './poker.ts';
import { potBb, type HandRecord } from './stats.ts';

/*
 * Open Hand History export (https://hh-specs.handhistory.org), read by PokerTracker 4.
 *
 * Real: cards, board, pot, what you put in, what you won, time of logging.
 * Stand-ins, because the app doesn't record them: seats, blinds, stacks (set to
 * what each player put in), how the betting went, how the pot was split between
 * opponents, and blinds of $0.50/$1 so that $1 = 1 bb.
 */

const code = (c: Card) => '23456789TJQKA'[c >> 2] + 'shdc'[c & 3];
const cents = (bb: number) => Math.round(bb * 100);
const money = (n: number) => n / 100;

type Action = { action_number: number; player_id?: number; [key: string]: unknown };

/** What each player put in, in cents, hero first. Anything over is dead money. */
function contributions(hero: number, pot: number, opponents: number): number[] {
  let rest = pot - hero;
  const filled = Array.from({ length: opponents }, () => {
    const put = Math.min(hero, rest);
    rest -= put;
    return put;
  });
  if (filled.every((n) => n > 0)) return [hero, ...filled];
  return [hero, ...filled.map(() => Math.floor((pot - hero) / opponents))];
}

/** Who gets paid, in cents, keyed by player (0 is the hero). */
function winnings(h: HandRecord, pot: number): [number, number][] {
  const heroWins = cents(h.share * potBb(h));
  const rest = pot - heroWins;
  if (rest <= 0) return [[0, pot]];

  let others = h.opponents.map((_, i) => i + 1);
  if (h.board.length === 5) {
    const scores = h.opponents.map((hole) => {
      const m = [0, 0, 0, 0];
      for (const c of [...hole, ...h.board]) m[c & 3] |= 1 << (c >> 2);
      return evaluate(m[0], m[1], m[2], m[3]);
    });
    const best = Math.max(...scores);
    others = others.filter((i) => scores[i - 1] === best);
  } else {
    // The final board isn't recorded, so the first opponents stand in as winners.
    others = others.slice(0, h.share > 0 ? Math.max(1, Math.round(1 / h.share) - 1) : 1);
  }
  const each = Math.floor(rest / others.length);
  const paid = others.map((p, i): [number, number] => [p, i ? each : rest - each * (others.length - 1)]);
  return heroWins > 0 ? [[0, heroWins], ...paid] : paid;
}

function toOhh(h: HandRecord) {
  const pot = cents(potBb(h));
  const hands = [h.hero, ...h.opponents];
  const count = hands.length;
  const put = contributions(cents(h.invested / h.bigBlind), pot, count - 1);
  const dead = pot - put.reduce((a, b) => a + b, 0);

  const left = [...put];
  let street: number[] = put.map(() => 0);
  let actions: Action[] = [];
  const rounds: object[] = [];

  const add = (action: string, player?: number, extra: object = {}) =>
    actions.push({ action_number: actions.length, ...(player === undefined ? {} : { player_id: player }), action, ...extra });
  const pay = (action: string, player: number, amount: number) => {
    const paid = Math.min(amount, left[player]);
    left[player] -= paid;
    street[player] += paid;
    add(action, player, { amount: money(paid), is_allin: left[player] === 0 });
  };
  const endRound = (name: string, cards: Card[] = []) => {
    rounds.push({ id: rounds.length, street: name, cards: cards.map(code), actions });
    actions = [];
    street = put.map(() => 0);
  };
  const shove = (order: number[], opening: string) => {
    for (const p of order) {
      if (!left[p]) continue;
      const toCall = Math.max(...street) - street[p];
      pay(toCall === 0 && !street.some(Boolean) ? opening : left[p] > toCall ? 'Raise' : 'Call', p, left[p]);
    }
  };

  // Hero posts the small blind and the first opponent the big blind.
  const seats = put.map((_, i) => i);
  const preflop = [...seats.slice(2), 0, 1];
  const postflop = count === 2 ? [1, 0] : seats;
  pay('Post SB', 0, 50);
  pay('Post BB', 1, 100);
  if (dead > 0) add('Add to Pot', undefined, { amount: money(dead), description: 'Dead money from folded players' });
  add('Dealt Cards', 0, { cards: h.hero.map(code) });

  const streets: [string, Card[]][] = [
    ['Flop', h.board.slice(0, 3)],
    ['Turn', h.board.slice(3, 4)],
    ['River', h.board.slice(4, 5)],
  ];
  const seen = streets.filter(([, cards]) => cards.length);
  if (!seen.length) {
    shove(preflop, 'Raise');
    endRound('Preflop');
  } else {
    for (const p of preflop) {
      const toCall = 100 - street[p];
      if (left[p] && toCall > 0) pay('Call', p, toCall);
      else if (left[p]) add('Check', p);
    }
    endRound('Preflop');
    seen.forEach(([name, cards], i) => {
      if (i === seen.length - 1) shove(postflop, 'Bet');
      else for (const p of postflop) if (left[p]) add('Check', p);
      endRound(name, cards);
    });
  }
  hands.forEach((hole, p) => add('Shows Cards', p, { cards: hole.map(code) }));
  endRound('Showdown');

  return {
    ohh: {
      spec_version: '1.4.9',
      internal_version: '1.4.0',
      site_name: 'True Line Poker',
      network_name: 'True Line Poker',
      game_number: h.id,
      start_date_utc: new Date(h.playedAt).toISOString().replace(/\.\d+Z$/, 'Z'),
      table_name: 'True Line Poker',
      game_type: 'Holdem',
      bet_limit: { bet_type: 'NL', bet_cap: 0 },
      table_size: count,
      currency: 'USD',
      dealer_seat: count === 2 ? 1 : count,
      small_blind_amount: 0.5,
      big_blind_amount: 1,
      ante_amount: 0,
      hero_player_id: 0,
      flags: ['Anonymous'],
      players: put.map((n, i) => ({
        id: i,
        seat: i + 1,
        name: i ? `Opponent ${i}` : 'Hero',
        starting_stack: money(n),
      })),
      rounds,
      pots: [
        {
          number: 0,
          amount: money(pot),
          rake: 0,
          player_wins: winnings(h, pot).map(([p, n]) => ({ player_id: p, win_amount: money(n) })),
        },
      ],
    },
  };
}

/** One JSON object per hand, separated by a blank line as the spec requires. */
export const handsToOhh = (hands: HandRecord[]) => hands.map((h) => JSON.stringify(toOhh(h)) + '\n').join('\n');
