import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cardLabel, makeCard, RANKS, SUITS, type Card } from '../lib/poker';
import { colors, suitColors } from '../lib/theme';

export function CardFace({ card, small }: { card: Card | null; small?: boolean }) {
  return (
    <View style={[styles.card, small && styles.small, card === null && styles.empty]}>
      {card !== null && (
        <>
          <Text
            allowFontScaling={false}
            style={[styles.rank, small && styles.smallRank, { color: suitColors[card & 3] }]}>
            {RANKS[card >> 2]}
          </Text>
          <Text
            allowFontScaling={false}
            style={[styles.suitMark, small && styles.smallSuitMark, { color: suitColors[card & 3] }]}>
            {/* The extra character stops Android drawing the suit as an emoji. */}
            {SUITS[card & 3] + '\uFE0E'}
          </Text>
        </>
      )}
    </View>
  );
}

export function CardSlot({
  card,
  active,
  label,
  onPress,
}: {
  card: Card | null;
  active: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${card === null ? 'empty' : cardLabel(card)}`}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.slot, active && { borderColor: colors.accent }]}>
      <CardFace card={card} />
    </Pressable>
  );
}

const rankOrder = Array.from(RANKS, (_, i) => 12 - i);

/** Docked picker: tap a rank, then a suit. */
export function CardPicker({
  title,
  used,
  canClear,
  onPick,
  onClear,
  onClose,
}: {
  title: string;
  used: Set<Card>;
  canClear: boolean;
  onPick: (card: Card) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [rank, setRank] = useState<number | null>(null);

  return (
    <View style={[styles.picker, { paddingBottom: 12 + insets.bottom }]}>
      <View style={styles.pickerHeader}>
        <Text style={styles.pickerTitle}>{title}</Text>
        {canClear && (
          <Pressable accessibilityRole="button" onPress={onClear} style={styles.link}>
            <Text style={styles.linkText}>Clear card</Text>
          </Pressable>
        )}
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.link}>
          <Text style={styles.linkText}>Done</Text>
        </Pressable>
      </View>
      {[rankOrder.slice(0, 7), rankOrder.slice(7)].map((row, i) => (
        <View key={i} style={styles.keys}>
          {row.map((r) => {
            const gone = SUITS.every((_, s) => used.has(makeCard(r, s)));
            return (
              <Pressable
                key={r}
                accessibilityRole="button"
                accessibilityLabel={`Rank ${RANKS[r]}`}
                accessibilityState={{ selected: rank === r, disabled: gone }}
                disabled={gone}
                onPress={() => setRank(r)}
                style={[styles.key, rank === r && styles.keyActive, gone && { opacity: 0.25 }]}>
                <Text style={[styles.keyText, rank === r && { color: colors.onAccent }]}>{RANKS[r]}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={styles.keys}>
        {SUITS.map((suit, s) => {
          const off = rank === null || used.has(makeCard(rank, s));
          return (
            <Pressable
              key={suit}
              accessibilityRole="button"
              accessibilityLabel={['Spades', 'Hearts', 'Diamonds', 'Clubs'][s]}
              accessibilityState={{ disabled: off }}
              disabled={off}
              onPress={() => {
                onPick(makeCard(rank!, s));
                setRank(null);
              }}
              style={[styles.key, styles.suit, off && { opacity: 0.25 }]}>
              <Text style={[styles.keyText, { color: suitColors[s] }]}>
                {rank === null ? suit : RANKS[rank] + suit}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 48,
    height: 56,
    borderRadius: 7,
    backgroundColor: '#f7f8f5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  small: { width: 38, height: 46, borderRadius: 6 },
  empty: { backgroundColor: colors.raised },
  rank: { fontSize: 25, lineHeight: 30, fontWeight: '700' },
  smallRank: { fontSize: 20, lineHeight: 24 },
  suitMark: { position: 'absolute', top: 1, left: 4, fontSize: 17, lineHeight: 20 },
  smallSuitMark: { top: 0, left: 3, fontSize: 14, lineHeight: 17 },
  slot: { padding: 2, borderRadius: 11, borderWidth: 2, borderColor: 'transparent' },
  picker: {
    padding: 12,
    gap: 8,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  pickerHeader: { flexDirection: 'row', alignItems: 'center' },
  pickerTitle: { flex: 1, color: colors.text, fontSize: 15, fontWeight: '600' },
  link: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  linkText: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  keys: { flexDirection: 'row', gap: 6 },
  key: {
    flex: 1,
    height: 46,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.raised,
  },
  keyActive: { backgroundColor: colors.accent },
  suit: { backgroundColor: '#f7f8f5' },
  keyText: { color: colors.text, fontSize: 19, fontWeight: '700' },
});
