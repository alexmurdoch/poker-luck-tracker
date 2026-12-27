import { useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BellCurve, RunningLines } from '../components/charts';
import { Note, Panel, Stat, Tabs } from '../components/ui';
import { useData } from '../lib/data';
import { amount, percent, signed } from '../lib/format';
import { summarizeSessions } from '../lib/sessions';
import { luckOdds, normalQuantile, summarize, type LuckOdds } from '../lib/stats';
import { colors } from '../lib/theme';

// On web the "on" handle has its own prop, which defaults to teal and isn't in the RN types.
const webThumb = Platform.select({ web: { activeThumbColor: colors.text } as object });

/** With fewer hands than this, results don't form a bell shape. */
const CURVE_HANDS = 10;

function describeLuck(odds: LuckOdds, luck: number) {
  const lucky = luck >= 0;
  const beaten = lucky ? odds.worse : odds.better;
  const tail = Math.max(1 - beaten, 1e-6);
  const share = tail > 0.1 ? percent(tail, 0) : `About 1 in ${amount(1 / tail, 0)}`;
  return {
    headline: `${lucky ? 'Luckier' : 'Unluckier'} than ${percent(beaten)} of players`,
    detail: `${share} would run this ${lucky ? 'well or better' : 'badly or worse'} with the same hands.`,
    z: normalQuantile(odds.worse + odds.same / 2),
  };
}

export default function Stats() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'hands' | 'sessions'>('hands');

  return (
    <ScrollView contentContainerStyle={[styles.page, { paddingBottom: 24 + insets.bottom }]}>
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: 'hands', label: 'Hands' },
          { value: 'sessions', label: 'Sessions' },
        ]}
      />
      {tab === 'hands' ? <HandStats /> : <SessionStats />}
    </ScrollView>
  );
}

function Empty({ what, status }: { what: string; status: 'loading' | 'ready' | 'error' }) {
  return (
    <Note>
      {status === 'ready'
        ? `Log a ${what} and your stats will show up here.`
        : status === 'error'
          ? `Your saved ${what}s could not be read. Restart the app to try again.`
          : 'Loading…'}
    </Note>
  );
}

function SessionStats() {
  const { items, status } = useData().sessions;
  const s = useMemo(() => summarizeSessions(items), [items]);

  if (!items.length) return <Empty what="session" status={status} />;

  return (
    <>
      <Panel>
        <View style={styles.wrap}>
          <Stat label="Total profit" value={signed(s.total, 2)} />
          <Stat label="Average per session" value={signed(s.average, 2)} />
          <Stat label="Return on buy ins" value={s.roi === null ? '–' : `${signed(s.roi * 100)}%`} />
          <Stat label="Winning sessions" value={percent(s.winRate, 0)} />
          <Stat label="Cash game profit" value={signed(s.byType.cash, 2)} />
          <Stat label="Tourney profit" value={signed(s.byType.tourney, 2)} />
        </View>
      </Panel>
      <Panel title="Profit over time">
        <RunningLines noun="session" series={[{ name: 'Profit', color: colors.expected, values: s.running }]} />
      </Panel>
    </>
  );
}

function HandStats() {
  const { items: hands, status } = useData().hands;
  const [showCurve, setShowCurve] = useState(true);
  const s = useMemo(() => summarize(hands), [hands]);
  const odds = useMemo(() => luckOdds(hands), [hands]);

  if (!hands.length) return <Empty what="hand" status={status} />;

  const luck = odds && describeLuck(odds, s.luck);

  return (
    <>
      <Panel>
        <View style={styles.wrap}>
          <Stat label="Average all-in EV" value={`${signed(s.averageExpected)} bb`} />
          <Stat label="Average result" value={`${signed(s.averageActual)} bb`} />
          <Stat label="Average equity" value={percent(s.averageEquity)} />
          <Stat label="Running against EV" value={`${signed(s.luck)} bb`} />
        </View>
      </Panel>

      <Panel title="Expected and actual winnings">
        <RunningLines
          noun="hand"
          unit=" bb"
          series={[
            { name: 'Expected', color: colors.expected, values: s.expected },
            { name: 'Actual', color: colors.actual, values: s.actual },
          ]}
        />
      </Panel>

      <Panel
        title="Luck curve"
        right={
          <Switch
            accessibilityLabel="Show luck curve"
            value={showCurve}
            onValueChange={setShowCurve}
            trackColor={{ true: colors.accent, false: colors.border }}
            thumbColor={colors.text}
            {...webThumb}
          />
        }>
        {showCurve &&
          (luck ? (
            <>
              <Text style={styles.headline}>{luck.headline}</Text>
              {s.count >= CURVE_HANDS && <BellCurve z={luck.z} label={luck.headline} />}
              <Note>{luck.detail}</Note>
              {s.count < CURVE_HANDS && (
                <Note>{`The bell curve shows up once you have logged ${CURVE_HANDS} hands.`}</Note>
              )}
            </>
          ) : (
            <Note>Every hand so far was already decided when the chips went in, so luck hasn’t played a part.</Note>
          ))}
      </Panel>
    </>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  headline: { color: colors.text, fontSize: 20, fontWeight: '700' },
});
