import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CardPicker, CardSlot } from '../components/cards';
import { Button, Note, NumberField, Panel, Stat } from '../components/ui';
import { amount, percent, signed } from '../lib/format';
import { useHands } from '../lib/hands';
import { calculateOdds, type Card, type Odds } from '../lib/poker';
import { colors } from '../lib/theme';

const MAX_OPPONENTS = 8;

type Slots = (Card | null)[];
/** Row 0 is the board, row 1 is you, rows 2+ are opponents. */
type Position = { row: number; index: number };

const rowName = (row: number, rows: number) =>
  row === 0 ? 'Board' : row === 1 ? 'Your hand' : rows === 3 ? 'Opponent' : `Opponent ${row - 1}`;

export default function AddHand() {
  const { status, addHand } = useHands();
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<Slots[]>([Array(5).fill(null), [null, null], [null, null]]);
  const [active, setActive] = useState<Position | null>({ row: 1, index: 0 });
  const [potText, setPot] = useState('');
  const [investedText, setInvested] = useState('');
  const [result, setResult] = useState<{ key: string; odds: Odds } | null>(null);
  const [choosingChop, setChoosingChop] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const board = rows[0].filter((c) => c !== null);
  const players = rows.slice(1);
  const handsReady = players.every((p) => p.every((c) => c !== null));
  const boardReady = [0, 3, 4, 5].includes(board.length);
  const key = handsReady && boardReady ? JSON.stringify([players, board]) : null;
  const odds = result && result.key === key ? result.odds : null;

  useEffect(() => {
    if (!key) return;
    const [hands, cards] = JSON.parse(key) as [[Card, Card][], Card[]];
    return calculateOdds(hands, cards, (o) => setResult({ key, odds: o }));
  }, [key]);

  // All amounts are entered in big blinds.
  const pot = Number(potText);
  const invested = Number(investedText);

  const problem =
    [pot, invested].some(Number.isNaN)
      ? 'One of the amounts is not a valid number.'
      : invested > pot && pot > 0
        ? 'You can’t have put in more than the total pot.'
        : null;
  const chipsReady = !problem && pot > 0 && invested > 0;
  const ev = odds && chipsReady ? odds.equity * pot - invested : null;

  const setCard = ({ row, index }: Position, card: Card | null) => {
    setRows(rows.map((r, i) => (i === row ? r.map((c, j) => (j === index ? card : c)) : r)));
    setChoosingChop(false);
  };

  const pick = (card: Card) => {
    if (!active) return;
    setCard(active, card);
    const { row, index } = active;
    if (index + 1 < rows[row].length) setActive({ row, index: index + 1 });
    else if (row > 0 && row + 1 < rows.length) setActive({ row: row + 1, index: 0 });
    else setActive(null);
  };

  const removeOpponent = (row: number) => {
    setRows(rows.filter((_, i) => i !== row));
    setActive(null);
    setChoosingChop(false);
  };

  const save = async (share: number) => {
    if (!odds || !chipsReady || saving) return;
    setSaving(true);
    setSaveFailed(false);
    try {
      const now = Date.now();
      await addHand({
        id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
        playedAt: now,
        hero: players[0] as [Card, Card],
        opponents: players.slice(1) as [Card, Card][],
        board,
        bigBlind: 1,
        pot,
        invested,
        equity: odds.equity,
        variance: odds.variance,
        ways: odds.ways,
        share,
      });
      router.replace('/history');
    } catch (error) {
      console.error('Could not save hand', error);
      setSaveFailed(true);
      setSaving(false);
    }
  };

  // Once every runout has been counted, results that can't happen can't be logged.
  const possible = (chance: number) => !odds?.exact || chance > 0;
  const chopWays = players.map((_, i) => i + 1).filter((n) => n > 1 && possible(odds?.ways[n] ?? 0));
  const canSave = !!odds && chipsReady && !saving && status === 'ready';

  const slots = (row: number) => (
    <View style={styles.cards}>
      {rows[row].map((card, index) => (
        <CardSlot
          key={index}
          card={card}
          label={`${rowName(row, rows.length)} card ${index + 1}`}
          active={active?.row === row && active.index === index}
          onPress={() => {
            Keyboard.dismiss();
            setActive({ row, index });
          }}
        />
      ))}
    </View>
  );

  const closePicker = () => setActive(null);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.page, { paddingBottom: 24 + insets.bottom }]}>
        <Panel>
          {rows.slice(1).map((_, i) => (
            <View key={i} style={styles.player}>
              <Text style={styles.name}>{rowName(i + 1, rows.length)}</Text>
              {slots(i + 1)}
              <View style={styles.remove}>
                {i > 0 && rows.length > 3 && (
                  <Text
                    accessibilityRole="button"
                    accessibilityLabel={`Remove opponent ${i}`}
                    onPress={() => removeOpponent(i + 1)}
                    style={styles.removeText}>
                    ✕
                  </Text>
                )}
              </View>
            </View>
          ))}
          {players.length <= MAX_OPPONENTS && (
            <Button
              label="Add opponent"
              onPress={() => {
                setRows([...rows, [null, null]]);
                setActive({ row: rows.length, index: 0 });
              }}
            />
          )}
        </Panel>

        <Panel title="Board when the chips went in">
          {slots(0)}
          <Note>{boardReady ? 'Leave empty for a preflop all-in.' : 'Add all three flop cards to get your odds.'}</Note>
        </Panel>

        <Panel title="Chips, in big blinds">
          <View style={styles.wrap}>
            <NumberField label="Total pot (including your own bet)" value={potText} onChange={setPot} onFocus={closePicker} />
            <NumberField label="You put in" value={investedText} onChange={setInvested} onFocus={closePicker} />
          </View>
          {problem ? (
            <Note error>{problem}</Note>
          ) : (
            <Note>Count the blinds in the total pot too. Leave out any side pot you can’t win.</Note>
          )}
        </Panel>

        <Panel title="Your odds">
          {odds ? (
            <>
              <View style={styles.wrap}>
                <Stat label="Win" value={percent(odds.win)} />
                <Stat label="Chop" value={percent(odds.tie)} />
                <Stat label="Expected value" value={ev === null ? '–' : `${signed(ev, 2)} bb`} />
                <Stat label="Expected pot share" value={ev === null ? '–' : `${amount(odds.equity * pot)} bb`} />
              </View>
              {ev === null ? (
                <Note>Fill in the pot and what you put in to see your EV.</Note>
              ) : (
                <Note>
                  {`Your pot equity is ${percent(odds.equity)}.`}
                  {odds.exact ? '' : ' Preflop odds are simulated, accurate to about 0.3%.'}
                </Note>
              )}
            </>
          ) : (
            <Note>{key ? 'Working out your odds…' : 'Pick everyone’s cards to see your odds.'}</Note>
          )}
        </Panel>

        <Panel title={choosingChop ? 'How many players split it?' : 'What happened?'}>
          <View style={styles.wrap}>
            {choosingChop ? (
              <>
                {chopWays.map((n) => (
                  <Button key={n} label={String(n)} disabled={!canSave} onPress={() => save(1 / n)} />
                ))}
                <Button label="Back" onPress={() => setChoosingChop(false)} />
              </>
            ) : (
              <>
                <Button kind="primary" label="Won" disabled={!canSave || !possible(odds!.win)} onPress={() => save(1)} />
                <Button label="Lost" disabled={!canSave || !possible(odds!.lose)} onPress={() => save(0)} />
                <Button
                  label="Chopped"
                  disabled={!canSave || chopWays.length === 0}
                  onPress={() => (chopWays.length === 1 ? save(1 / chopWays[0]) : setChoosingChop(true))}
                />
              </>
            )}
          </View>
          {saveFailed && <Note error>That hand didn’t save. Try again.</Note>}
          {status === 'error' && <Note error>Saved hands could not be read, so new ones can’t be added. Restart the app.</Note>}
        </Panel>
      </ScrollView>

      {active && (
        <CardPicker
          key={`${active.row}-${active.index}`}
          title={`${rowName(active.row, rows.length)}, card ${active.index + 1}`}
          used={new Set(rows.flat().filter((c) => c !== null))}
          canClear={rows[active.row][active.index] !== null}
          onPick={pick}
          onClear={() => setCard(active, null)}
          onClose={closePicker}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
  player: { flexDirection: 'row', alignItems: 'center' },
  name: { flex: 1, color: colors.text, fontSize: 16 },
  cards: { flexDirection: 'row', gap: 4 },
  remove: { width: 44, alignItems: 'flex-end' },
  removeText: { color: colors.muted, fontSize: 18, padding: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
});
