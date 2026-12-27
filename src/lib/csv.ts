import type { Card } from './poker';
import { profit, typeName, type SessionRecord } from './sessions.ts';
import { actualBb, expectedBb, potBb, type HandRecord } from './stats.ts';

// Plain letters (As, Kd): what other poker tools read, and safe in any encoding.
const cards = (list: Card[]) => list.map((c) => '23456789TJQKA'[c >> 2] + 'shdc'[c & 3]).join(' ');
const round = (n: number, digits: number) => String(Number(n.toFixed(digits)));
const two = (n: number) => String(n).padStart(2, '0');
const time = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
const day = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

type Columns<T> = [string, (item: T) => string][];

const handColumns: Columns<HandRecord> = [
  ['Date', (h) => day(new Date(h.playedAt))],
  ['Time', (h) => time(new Date(h.playedAt))],
  ['Hand', (h) => cards(h.hero)],
  ['Opponents', (h) => h.opponents.map(cards).join(' | ')],
  ['Board', (h) => cards(h.board)],
  ['Result', (h) => (h.share === 1 ? 'Won' : h.share === 0 ? 'Lost' : 'Chopped')],
  ['Pot (bb)', (h) => round(potBb(h), 4)],
  ['Put in (bb)', (h) => round(h.invested / h.bigBlind, 4)],
  ['Net (bb)', (h) => round(actualBb(h), 4)],
  ['EV (bb)', (h) => round(expectedBb(h), 4)],
  ['Luck (bb)', (h) => round(actualBb(h) - expectedBb(h), 4)],
  ['Equity (%)', (h) => round(h.equity * 100, 4)],
  ['Pot share (%)', (h) => round(h.share * 100, 4)],
  ['Hand ID', (h) => h.id],
];

const sessionColumns: Columns<SessionRecord> = [
  ['Date', (s) => day(new Date(s.playedAt))],
  ['Time', (s) => time(new Date(s.playedAt))],
  ['Type', (s) => typeName[s.type]],
  ['Buy in', (s) => round(s.buyIn, 2)],
  ['Cash out', (s) => round(s.cashOut, 2)],
  ['Profit', (s) => round(profit(s), 2)],
  ['Session ID', (s) => s.id],
];

/** One row per item. No value can contain a comma or quote. */
const table = <T>(columns: Columns<T>, items: T[]) =>
  [columns.map(([name]) => name), ...items.map((item) => columns.map(([, value]) => value(item)))]
    .map((row) => row.join(',') + '\r\n')
    .join('');

export const handsToCsv = (hands: HandRecord[]) => table(handColumns, hands);
export const sessionsToCsv = (sessions: SessionRecord[]) => table(sessionColumns, sessions);

export const exportName = (what: string, extension: string, now = new Date()) =>
  `true-line-poker-${what}-${day(now)}.${extension}`;
