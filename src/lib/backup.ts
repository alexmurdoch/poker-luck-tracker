import type { Card } from './poker';
import type { SessionRecord } from './sessions';
import type { HandRecord } from './stats';

const RANKS = '23456789TJQKA';
const SUITS = 'shdc';

const write = (c: Card) => RANKS[c >> 2] + SUITS[c & 3];

export type Backup = { hands: HandRecord[]; sessions: SessionRecord[] };

/** Every saved detail as one JSON object, with cards written like "As" and dates in ISO format. */
export const toBackup = ({ hands, sessions }: Backup) =>
  JSON.stringify(
    {
      hands: hands.map((h) => ({
        ...h,
        playedAt: new Date(h.playedAt).toISOString(),
        hero: h.hero.map(write),
        opponents: h.opponents.map((o) => o.map(write)),
        board: h.board.map(write),
      })),
      sessions: sessions.map((s) => ({ ...s, playedAt: new Date(s.playedAt).toISOString() })),
    },
    null,
    2,
  ) + '\n';

function check(ok: boolean, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

type Fields = Record<string, unknown>;

function readFields(value: unknown): Fields {
  check(typeof value === 'object' && value !== null, 'not a record');
  return value as Fields;
}

function readNumber(fields: Fields, name: string, min: number, max = Infinity): number {
  const n = fields[name];
  check(typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max, `bad ${name}`);
  return n;
}

function readId(fields: Fields): { id: string; playedAt: number } {
  check(typeof fields.id === 'string' && fields.id !== '', 'bad id');
  const playedAt = typeof fields.playedAt === 'string' ? Date.parse(fields.playedAt) : NaN;
  check(Number.isFinite(playedAt), 'bad playedAt');
  return { id: fields.id, playedAt };
}

function readSession(value: unknown): SessionRecord {
  const s = readFields(value);
  check(s.type === 'cash' || s.type === 'tourney', 'bad type');
  return { ...readId(s), type: s.type, buyIn: readNumber(s, 'buyIn', 0), cashOut: readNumber(s, 'cashOut', 0) };
}

function readHand(value: unknown): HandRecord {
  const h = readFields(value);
  const number = (name: string, min: number, max?: number) => readNumber(h, name, min, max);

  const readCards = (list: unknown): Card[] => {
    check(Array.isArray(list), 'cards are missing');
    return list.map((c) => {
      const rank = typeof c === 'string' && c.length === 2 ? RANKS.indexOf(c[0]) : -1;
      const suit = rank < 0 ? -1 : SUITS.indexOf(c[1]);
      check(suit >= 0, 'unknown card');
      return (rank << 2) | suit;
    });
  };
  const pair = (list: unknown) => {
    const cards = readCards(list);
    check(cards.length === 2, 'a hand needs two cards');
    return cards as [Card, Card];
  };
  const hero = pair(h.hero);
  check(Array.isArray(h.opponents) && h.opponents.length >= 1 && h.opponents.length <= 8, 'bad opponents');
  const opponents = h.opponents.map(pair);
  const board = readCards(h.board);
  check([0, 3, 4, 5].includes(board.length), 'bad board');
  const all = [...hero, ...opponents.flat(), ...board];
  check(new Set(all).size === all.length, 'the same card appears twice');

  const pot = number('pot', Number.MIN_VALUE);
  const hand: HandRecord = {
    ...readId(h),
    hero,
    opponents,
    board,
    bigBlind: number('bigBlind', Number.MIN_VALUE),
    pot,
    invested: number('invested', Number.MIN_VALUE, pot),
    equity: number('equity', 0, 1),
    variance: number('variance', 0, 1),
    share: number('share', 0, 1),
  };
  if (h.ways !== undefined) {
    const ways = h.ways;
    check(
      Array.isArray(ways) && ways.length <= 10 && ways.every((n) => typeof n === 'number' && n >= 0 && n <= 1),
      'bad ways',
    );
    hand.ways = ways;
  }
  return hand;
}

/** Reads a backup file. Throws unless everything in it is valid. */
export function readBackup(text: string): Backup {
  const data: unknown = JSON.parse(text.replace(/^\uFEFF/, ''));
  // The first backups were just a list of hands.
  if (Array.isArray(data)) return { hands: data.map(readHand), sessions: [] };
  const { hands, sessions } = readFields(data);
  check(Array.isArray(hands) && Array.isArray(sessions), 'not a backup');
  return { hands: hands.map(readHand), sessions: sessions.map(readSession) };
}

/** Adds items that aren't already saved. Existing ones are never changed. */
export function mergeById<T extends { id: string; playedAt: number }>(current: T[], incoming: T[]): T[] {
  const byId = new Map(incoming.map((item) => [item.id, item]));
  for (const item of current) byId.set(item.id, item);
  return [...byId.values()].sort((a, b) => a.playedAt - b.playedAt);
}
