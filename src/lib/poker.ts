/** Cards are 0-51: rank = card >> 2 (0 = deuce, 12 = ace), suit = card & 3. */
export type Card = number;

export const RANKS = '23456789TJQKA';
export const SUITS = ['♠', '♥', '♦', '♣'] as const;

export const makeCard = (rank: number, suit: number): Card => (rank << 2) | suit;
export const cardLabel = (c: Card) => RANKS[c >> 2] + SUITS[c & 3];

// Lookup tables indexed by a 13-bit mask of ranks.
const POP = new Uint8Array(8192);
const STRAIGHT = new Uint8Array(8192); // high card rank of the best straight, 0 if none
const HIGH = new Uint16Array(8192); // mask of only the highest rank
const TOP5 = new Uint16Array(8192); // mask of only the five highest ranks

for (let m = 1; m < 8192; m++) {
  POP[m] = POP[m >> 1] + (m & 1);
  HIGH[m] = 1 << (31 - Math.clz32(m));
  let t = m;
  while (POP[t] > 5) t &= t - 1;
  TOP5[m] = t;
  for (let hi = 12; hi >= 3; hi--) {
    const need = hi === 3 ? 0b1000000001111 : 0b11111 << (hi - 4);
    if ((m & need) === need) {
      STRAIGHT[m] = hi;
      break;
    }
  }
}

const score = (category: number, main: number, kickers = 0) =>
  category * 0x4000000 + main * 0x2000 + kickers;

/**
 * Scores a 5-7 card hand given one rank mask per suit. Higher is better, equal
 * is a tie. Category (score >> 26): 0 high card ... 8 straight flush.
 */
export function evaluate(a: number, b: number, c: number, d: number): number {
  // With 7 cards or fewer, a flush rules out quads and full houses.
  const flush = POP[a] > 4 ? a : POP[b] > 4 ? b : POP[c] > 4 ? c : POP[d] > 4 ? d : 0;
  if (flush) {
    return STRAIGHT[flush] ? score(8, STRAIGHT[flush]) : score(5, TOP5[flush]);
  }

  const any = a | b | c | d;
  const pairs = (a & b) | (c & d) | ((a | b) & (c | d)); // ranks held 2+ times
  if (pairs) {
    const quads = a & b & c & d;
    if (quads) return score(7, quads, HIGH[any & ~quads]);
    const trips = (a & b & (c | d)) | (c & d & (a | b)); // ranks held 3+ times
    if (trips) {
      const top = HIGH[trips];
      const full = pairs & ~top;
      if (full) return score(6, top, HIGH[full]);
    }
    if (STRAIGHT[any]) return score(4, STRAIGHT[any]);
    if (trips) {
      const rest = any & ~trips;
      const k1 = HIGH[rest];
      return score(3, trips, k1 | HIGH[rest & ~k1]);
    }
    const p1 = HIGH[pairs];
    const p2 = HIGH[pairs & ~p1];
    if (p2) return score(2, p1 | p2, HIGH[any & ~(p1 | p2)]);
    const rest = any & ~p1;
    const k1 = HIGH[rest];
    const k2 = HIGH[rest & ~k1];
    return score(1, p1, k1 | k2 | HIGH[rest & ~(k1 | k2)]);
  }
  return STRAIGHT[any] ? score(4, STRAIGHT[any]) : score(0, TOP5[any]);
}

export type Odds = {
  /** ways[k] = probability of being one of exactly k players sharing the pot (k=1: outright win). */
  ways: number[];
  win: number;
  tie: number;
  lose: number;
  /** Expected share of the pot. */
  equity: number;
  /** Variance of the share of the pot, used for the luck curve. */
  variance: number;
  /** True if every possible runout was counted, false if they were sampled. */
  exact: boolean;
};

export const PREFLOP_SAMPLES = 100_000;

/**
 * Odds for hands[0] against the rest. Exact from the flop on, sampled preflop.
 * Written as a generator so the UI can run it in slices without freezing.
 */
export function* oddsSteps(
  hands: [Card, Card][],
  board: Card[],
  samples = PREFLOP_SAMPLES,
): Generator<void, Odds> {
  const players = hands.length;
  const base = [0, 0, 0, 0];
  for (const c of board) base[c & 3] |= 1 << (c >> 2);

  // Each player's hole cards as four suit masks.
  const holes = new Uint16Array(players * 4);
  hands.forEach((h, p) => h.forEach((c) => (holes[p * 4 + (c & 3)] |= 1 << (c >> 2))));

  const used = new Set([...board, ...hands.flat()]);
  const deck = Array.from({ length: 52 }, (_, i) => i).filter((c) => !used.has(c));
  const counts = new Array<number>(players + 1).fill(0);
  let total = 0;

  const showdown = (a: number, b: number, c: number, d: number) => {
    total++;
    const hero = evaluate(a | holes[0], b | holes[1], c | holes[2], d | holes[3]);
    let sharing = 1;
    for (let i = 4; i < holes.length; i += 4) {
      const v = evaluate(a | holes[i], b | holes[i + 1], c | holes[i + 2], d | holes[i + 3]);
      if (v > hero) return;
      if (v === hero) sharing++;
    }
    counts[sharing]++;
  };

  const s = [0, 0, 0, 0];
  const missing = 5 - board.length;
  const exact = missing <= 2;

  if (missing === 0) {
    showdown(base[0], base[1], base[2], base[3]);
  } else if (exact) {
    for (let i = 0; i < deck.length; i++) {
      for (let j = missing === 2 ? i + 1 : i; j < (missing === 2 ? deck.length : i + 1); j++) {
        s[0] = base[0]; s[1] = base[1]; s[2] = base[2]; s[3] = base[3];
        s[deck[i] & 3] |= 1 << (deck[i] >> 2);
        s[deck[j] & 3] |= 1 << (deck[j] >> 2);
        showdown(s[0], s[1], s[2], s[3]);
      }
    }
  } else {
    for (let n = 1; n <= samples; n++) {
      s[0] = base[0]; s[1] = base[1]; s[2] = base[2]; s[3] = base[3];
      // Partial Fisher-Yates: the first `missing` deck slots become the runout.
      for (let i = 0; i < missing; i++) {
        const j = i + Math.floor(Math.random() * (deck.length - i));
        const card = deck[j];
        deck[j] = deck[i];
        deck[i] = card;
        s[card & 3] |= 1 << (card >> 2);
      }
      showdown(s[0], s[1], s[2], s[3]);
      if (n % 1000 === 0) yield;
    }
  }

  const ways = counts.map((n) => n / total);
  let equity = 0;
  let square = 0;
  let tie = 0;
  for (let k = 1; k <= players; k++) {
    equity += ways[k] / k;
    square += ways[k] / (k * k);
    if (k > 1) tie += ways[k];
  }
  return {
    ways,
    win: ways[1],
    tie,
    lose: Math.max(0, 1 - ways[1] - tie),
    equity,
    variance: Math.max(0, square - equity * equity),
    exact,
  };
}

/** Runs the calculation in ~12ms slices, handing control back to the UI in between. */
export function calculateOdds(
  hands: [Card, Card][],
  board: Card[],
  onDone: (odds: Odds) => void,
): () => void {
  const steps = oddsSteps(hands, board);
  let timer: ReturnType<typeof setTimeout>;
  const slice = () => {
    const until = Date.now() + 12;
    do {
      const step = steps.next();
      if (step.done) return onDone(step.value);
    } while (Date.now() < until);
    timer = setTimeout(slice, 0);
  };
  timer = setTimeout(slice, 0);
  return () => clearTimeout(timer);
}
