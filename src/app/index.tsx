import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Note } from '../components/ui';
import { useData } from '../lib/data';
import { colors } from '../lib/theme';

const counted = (n: number, one: string) => `${n} ${n === 1 ? one : one + 's'} logged`;

export default function Menu() {
  const { hands, sessions } = useData();
  const failed = hands.status === 'error' || sessions.status === 'error';

  const items = [
    { href: '/add-session', title: 'Add a session', detail: 'Log a buy in and cash out', main: true },
    { href: '/add', title: 'Add a hand', detail: 'Get your odds and EV, then log the result', main: true },
    {
      href: '/sessions',
      title: 'Session history',
      detail: sessions.status === 'ready' ? counted(sessions.items.length, 'session') : ' ',
      main: false,
    },
    {
      href: '/history',
      title: 'Hand history',
      detail: hands.status === 'ready' ? counted(hands.items.length, 'hand') : ' ',
      main: false,
    },
    { href: '/stats', title: 'Stats', detail: 'How you’re running, and what you’ve won', main: false },
  ] as const;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      {failed && (
        <Note error>Some of your saved data could not be read. Nothing has been overwritten. Restart the app to try again.</Note>
      )}
      <View style={styles.grid}>
        {items.map((item) => (
          <Pressable
            key={item.href}
            accessibilityRole="button"
            onPress={() => router.push(item.href)}
            style={({ pressed }) => [styles.item, item.main && styles.main, pressed && { opacity: 0.7 }]}>
            <Text style={[styles.title, item.main && { color: colors.onAccent }]}>{item.title}</Text>
            <Text style={[styles.detail, item.main && { color: colors.onAccent }]}>{item.detail}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, padding: 16, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  // Two per line, with the odd one out filling its own line.
  item: { flexBasis: '45%', flexGrow: 1, minHeight: 104, backgroundColor: colors.surface, borderRadius: 14, padding: 14, gap: 4 },
  main: { backgroundColor: colors.accent },
  title: { color: colors.text, fontSize: 17, fontWeight: '700' },
  detail: { color: colors.muted, fontSize: 14 },
});
