import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DataTools } from '../components/DataTools';
import { DeleteButton } from '../components/DeleteButton';
import { Note } from '../components/ui';
import { useData } from '../lib/data';
import { amount, signed } from '../lib/format';
import { profit, typeName } from '../lib/sessions';
import { colors } from '../lib/theme';

export default function SessionHistory() {
  const { sessions } = useData();
  const insets = useSafeAreaInsets();
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <FlatList
      data={[...sessions.items].reverse()}
      keyExtractor={(s) => s.id}
      extraData={openId}
      contentContainerStyle={[styles.page, { paddingBottom: 24 + insets.bottom }]}
      ListHeaderComponent={<DataTools kind="sessions" />}
      ListEmptyComponent={
        <Note>
          {sessions.status === 'ready'
            ? 'No sessions yet. Add one from the menu and it will show up here.'
            : sessions.status === 'error'
              ? 'Your saved sessions could not be read. Restart the app to try again.'
              : 'Loading…'}
        </Note>
      }
      renderItem={({ item }) => {
        const open = item.id === openId;
        return (
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              onPress={() => setOpenId(open ? null : item.id)}
              style={styles.summary}>
              <View style={{ flex: 1 }}>
                <Text style={styles.main}>{typeName[item.type]}</Text>
                <Text style={styles.detail}>{new Date(item.playedAt).toLocaleDateString()}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.main}>{signed(profit(item), 2)}</Text>
                <Text style={styles.detail}>{`${amount(item.buyIn)} in, ${amount(item.cashOut)} out`}</Text>
              </View>
            </Pressable>
            {open && (
              <View style={styles.more}>
                <DeleteButton what="session" onDelete={() => sessions.remove(item.id)} />
              </View>
            )}
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 8, width: '100%', maxWidth: 560, alignSelf: 'center' },
  row: { backgroundColor: colors.surface, borderRadius: 12 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  main: { color: colors.text, fontSize: 16, fontWeight: '600' },
  detail: { color: colors.muted, fontSize: 13 },
  more: { paddingHorizontal: 14, paddingBottom: 14 },
});
