import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, DateField, Note, NumberField, Panel, Stat, Tabs } from '../components/ui';
import { newId, useData } from '../lib/data';
import { dateOrder, formatDateInput, parseDateInput } from '../lib/dates';
import { signed } from '../lib/format';
import type { SessionRecord } from '../lib/sessions';

const order = dateOrder();
const datePattern = order.join('/');

export default function AddSession() {
  const { sessions } = useData();
  const insets = useSafeAreaInsets();
  const [type, setType] = useState<SessionRecord['type']>('cash');
  const [buyInText, setBuyIn] = useState('');
  const [cashOutText, setCashOut] = useState('');
  const [dateText, setDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const filled = buyInText !== '' && cashOutText !== '';
  const buyIn = Number(buyInText);
  const cashOut = Number(cashOutText);
  const invalid = Number.isNaN(buyIn) || Number.isNaN(cashOut);
  const playedAt = (now: number) => (dateText === '' ? now : parseDateInput(dateText, order, now));
  const badDate = playedAt(Date.now()) === null;

  const save = async () => {
    const now = Date.now();
    const date = playedAt(now);
    if (date === null) return;
    setSaving(true);
    setFailed(false);
    try {
      await sessions.add({ id: newId(now), playedAt: date, type, buyIn, cashOut });
      router.replace('/sessions');
    } catch (error) {
      console.error('Could not save session', error);
      setFailed(true);
      setSaving(false);
    }
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.page, { paddingBottom: 24 + insets.bottom }]}>
      <Tabs
        value={type}
        onChange={setType}
        options={[
          { value: 'cash', label: 'Cash game' },
          { value: 'tourney', label: 'Tourney' },
        ]}
      />
      <Panel>
        <NumberField label="Buy in" value={buyInText} onChange={setBuyIn} />
        <NumberField label="Cash out" value={cashOutText} onChange={setCashOut} />
        <Note>
          {type === 'cash'
            ? 'Include any top-ups in your buy in. If you lost it all, cash out is 0.'
            : 'Include fees, rebuys and add-ons in your buy in. If you didn’t cash, cash out is 0.'}
        </Note>
        {invalid && <Note error>One of the amounts is not a valid number.</Note>}
        <DateField
          label="Date (optional, leave blank for today)"
          placeholder={datePattern}
          value={dateText}
          onChange={(text) => setDate(formatDateInput(text, order))}
        />
        {badDate &&
          (dateText.length < datePattern.length ? (
            <Note>{`Enter the full date as ${datePattern}, or clear it to use today.`}</Note>
          ) : (
            <Note error>{`That isn’t a valid past date. Use ${datePattern}.`}</Note>
          ))}
      </Panel>
      <Panel>
        <Stat label="Profit" value={filled && !invalid ? signed(cashOut - buyIn, 2) : '–'} />
        <Button
          kind="primary"
          label="Save session"
          disabled={!filled || invalid || badDate || saving || sessions.status !== 'ready'}
          onPress={save}
        />
        {failed && <Note error>That session didn’t save. Try again.</Note>}
        {sessions.status === 'error' && (
          <Note error>Saved sessions could not be read, so new ones can’t be added. Restart the app.</Note>
        )}
      </Panel>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
});
