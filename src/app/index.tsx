import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { Note } from '../components/ui';
import { signed } from '../lib/format';
import { useHands } from '../lib/hands';
import { summarize } from '../lib/stats';
import { colors } from '../lib/theme';

export default function Menu() {
  const { hands, status } = useHands();
  const { luck, count } = summarize(hands);
  const ready = status === 'ready';

  const items = [
    { href: '/add', title: 'Add a hand', detail: 'Get your odds and EV, then log the result' },
    {
      href: '/history',
      title: 'Hand history',
      detail: ready ? `${count} ${count === 1 ? 'hand' : 'hands'} logged` : ' ',
    },
    {
      href: '/stats',
      title: 'Stats',
      detail: ready && count ? `Running ${signed(luck)} bb against EV` : 'Expected against actual results',
    },
  ] as const;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      {status === 'error' && (
        <Note error>Your saved hands could not be read. Nothing has been overwritten. Restart the app to try again.</Note>
      )}
      {items.map((item, i) => (
        <Pressable
          key={item.href}
          accessibilityRole="button"
          onPress={() => router.push(item.href)}
          style={({ pressed }) => [styles.item, i === 0 && styles.main, pressed && { opacity: 0.7 }]}>
          <Text style={[styles.title, i === 0 && { color: colors.onAccent }]}>{item.title}</Text>
          <Text style={[styles.detail, i === 0 && { color: colors.onAccent }]}>{item.detail}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, padding: 16, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
  item: { backgroundColor: colors.surface, borderRadius: 14, padding: 20, gap: 4 },
  main: { backgroundColor: colors.accent },
  title: { color: colors.text, fontSize: 20, fontWeight: '700' },
  detail: { color: colors.muted, fontSize: 14 },
});
