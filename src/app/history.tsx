import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CardFace } from '../components/cards';
import { Button, Note } from '../components/ui';
import { amount, percent, signed } from '../lib/format';
import { useHands } from '../lib/hands';
import type { Card } from '../lib/poker';
import { actualBb, expectedBb, potBb, type HandRecord } from '../lib/stats';
import { colors } from '../lib/theme';

const outcome = (share: number) => (share === 1 ? 'Won' : share === 0 ? 'Lost' : 'Chopped');

const Cards = ({ cards }: { cards: Card[] }) => (
  <View style={styles.cards}>
    {cards.map((c) => (
      <CardFace key={c} card={c} small />
    ))}
  </View>
);

function Row({ hand, open, onToggle }: { hand: HandRecord; open: boolean; onToggle: () => void }) {
  const { removeHand } = useHands();
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => {
          setConfirming(false);
          onToggle();
        }}
        style={styles.summary}>
        <Cards cards={hand.hero} />
        <View style={{ flex: 1 }}>
          <Text style={styles.outcome}>{outcome(hand.share)}</Text>
          <Text style={styles.detail}>{new Date(hand.playedAt).toLocaleDateString()}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.outcome}>{amount(potBb(hand), 1)} bb pot</Text>
          <Text style={styles.detail}>{percent(hand.equity, 0)} equity</Text>
        </View>
      </Pressable>
      {open && (
        <View style={styles.more}>
          <View style={styles.group}>
            <Text style={styles.detail}>Against</Text>
            {hand.opponents.map((o) => (
              <Cards key={o[0]} cards={o} />
            ))}
          </View>
          <View style={styles.group}>
            <Text style={styles.detail}>Board</Text>
            {hand.board.length ? <Cards cards={hand.board} /> : <Text style={styles.detail}>Preflop all-in</Text>}
          </View>
          <Note>{`Expected ${signed(expectedBb(hand))} bb, got ${signed(actualBb(hand))} bb.`}</Note>
          <View style={styles.group}>
            {confirming ? (
              <>
                <Button label="Keep" onPress={() => setConfirming(false)} />
                <Button
                  kind="danger"
                  label="Delete for good"
                  onPress={() => removeHand(hand.id).catch(() => setFailed(true))}
                />
              </>
            ) : (
              <Button kind="danger" label="Delete hand" onPress={() => setConfirming(true)} />
            )}
          </View>
          {failed && <Note error>That hand wasn’t deleted. Try again.</Note>}
        </View>
      )}
    </View>
  );
}

export default function History() {
  const { hands, status } = useHands();
  const insets = useSafeAreaInsets();
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <FlatList
      data={[...hands].reverse()}
      keyExtractor={(h) => h.id}
      extraData={openId}
      contentContainerStyle={[styles.page, { paddingBottom: 24 + insets.bottom }]}
      ListEmptyComponent={
        <Note>
          {status === 'ready'
            ? 'No hands yet. Add one from the menu and it will show up here.'
            : status === 'error'
              ? 'Your saved hands could not be read. Restart the app to try again.'
              : 'Loading…'}
        </Note>
      }
      renderItem={({ item }) => (
        <Row hand={item} open={item.id === openId} onToggle={() => setOpenId(item.id === openId ? null : item.id)} />
      )}
    />
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 8, width: '100%', maxWidth: 560, alignSelf: 'center' },
  row: { backgroundColor: colors.surface, borderRadius: 12 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  cards: { flexDirection: 'row', gap: 3 },
  outcome: { color: colors.text, fontSize: 16, fontWeight: '600' },
  detail: { color: colors.muted, fontSize: 13 },
  more: { gap: 12, paddingHorizontal: 14, paddingBottom: 14 },
  group: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
});
