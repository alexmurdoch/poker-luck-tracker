import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { readBackup, toBackup, type Backup } from '../lib/backup';
import { exportName, handsToCsv, sessionsToCsv } from '../lib/csv';
import { useData } from '../lib/data';
import { pickText, shareFile } from '../lib/files';
import { handsToOhh } from '../lib/ohh';
import { colors } from '../lib/theme';
import { Button, Note, Panel } from './ui';

type Kind = 'hands' | 'sessions';
type Format = { name: string; purpose: string; extension: string; mimeType: string; what: string; build: () => string };

function formatsFor(kind: Kind, data: Backup): Format[] {
  const backup: Format = {
    name: 'Backup (.json)',
    purpose: 'For moving to a new phone or reinstalling. Keeps all your hands and sessions, and Import backup loads them back in.',
    extension: 'json',
    mimeType: 'application/json',
    what: 'backup',
    build: () => toBackup(data),
  };
  const pokerTracker: Format = {
    name: 'PokerTracker 4 (.ohh)',
    purpose:
      'For looking at your all-ins in PokerTracker. Blinds, stacks and betting are filled in, so ignore stats like VPIP or position.',
    extension: 'ohh',
    mimeType: 'application/octet-stream',
    what: 'hands',
    build: () => handsToOhh(data.hands),
  };
  const spreadsheet: Format = {
    name: 'Spreadsheet (.csv)',
    purpose: `Your ${kind}, for Excel, Google Sheets and any tracker that accepts CSV.`,
    extension: 'csv',
    mimeType: 'text/csv',
    what: kind,
    build: () => (kind === 'hands' ? handsToCsv(data.hands) : sessionsToCsv(data.sessions)),
  };
  if (!data[kind].length) return [backup];
  return kind === 'hands' ? [backup, pokerTracker, spreadsheet] : [backup, spreadsheet];
}

const counted = (n: number, one: string) => `${n} ${n === 1 ? one : one + 's'}`;

export function DataTools({ kind }: { kind: Kind }) {
  const { hands, sessions } = useData();
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  // A backup needs both lists, so wait until both have loaded.
  if (hands.status !== 'ready' || sessions.status !== 'ready') return null;
  const hasData = hands.items.length + sessions.items.length > 0;

  const run = async (task: () => Promise<void>, failure: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await task();
    } catch (error) {
      console.error(failure, error);
      setMessage({ text: failure, error: true });
    }
    setBusy(false);
  };

  const exportAs = (f: Format) =>
    run(async () => {
      await shareFile(exportName(f.what, f.extension), f.build(), f.mimeType);
      setChoosing(false);
    }, 'Your data couldn’t be exported. Try again.');

  const importBackup = () =>
    run(async () => {
      const text = await pickText();
      if (text === null) return;
      const incoming = readBackup(text);
      const newHands = await hands.merge(incoming.hands);
      const newSessions = await sessions.merge(incoming.sessions);
      const added = [newHands && counted(newHands, 'hand'), newSessions && counted(newSessions, 'session')].filter(Boolean);
      setMessage({
        text: added.length ? `Added ${added.join(' and ')}.` : 'Nothing to add. You already have everything in that file.',
      });
    }, 'That file couldn’t be imported, so check your history before trying again. Choose a .json backup made by this app.');

  return (
    <View style={{ gap: 8 }}>
      {choosing ? (
        <Panel title="Export data">
          {formatsFor(kind, { hands: hands.items, sessions: sessions.items }).map((f) => (
            <Pressable
              key={f.extension}
              accessibilityRole="button"
              disabled={busy}
              onPress={() => exportAs(f)}
              style={({ pressed }) => [styles.format, (pressed || busy) && { opacity: 0.6 }]}>
              <Text style={styles.name}>{f.name}</Text>
              <Note>{f.purpose}</Note>
            </Pressable>
          ))}
          <Button label="Cancel" disabled={busy} onPress={() => setChoosing(false)} />
        </Panel>
      ) : (
        <View style={styles.row}>
          {hasData && <Button label="Export data" disabled={busy} onPress={() => setChoosing(true)} />}
          <Button label="Import backup" disabled={busy} onPress={importBackup} />
        </View>
      )}
      {message && <Note error={message.error}>{message.text}</Note>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  format: { backgroundColor: colors.raised, borderRadius: 10, padding: 14, gap: 4 },
  name: { color: colors.text, fontSize: 16, fontWeight: '600' },
});
