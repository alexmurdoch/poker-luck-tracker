import { useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BellCurve, LuckLines } from '../components/charts';
import { Note, Panel, Stat } from '../components/ui';
import { amount, percent, signed } from '../lib/format';
import { useHands } from '../lib/hands';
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
  const { hands, status } = useHands();
  const insets = useSafeAreaInsets();
  const [showCurve, setShowCurve] = useState(true);
  const s = useMemo(() => summarize(hands), [hands]);
  const odds = useMemo(() => luckOdds(hands), [hands]);

  if (!hands.length) {
    return (
      <View style={styles.page}>
        <Note>
          {status === 'ready'
            ? 'Log a hand and your stats will show up here.'
            : status === 'error'
              ? 'Your saved hands could not be read. Restart the app to try again.'
              : 'Loading…'}
        </Note>
      </View>
    );
  }

  const luck = odds && describeLuck(odds, s.luck);

  return (
    <ScrollView contentContainerStyle={[styles.page, { paddingBottom: 24 + insets.bottom }]}>
      <Panel>
        <View style={styles.wrap}>
          <Stat label="Average all-in EV" value={`${signed(s.averageExpected)} bb`} />
          <Stat label="Average result" value={`${signed(s.averageActual)} bb`} />
          <Stat label="Average equity" value={percent(s.averageEquity)} />
          <Stat label="Running against EV" value={`${signed(s.luck)} bb`} />
        </View>
      </Panel>

      <Panel title="Expected and actual winnings">
        <LuckLines expected={s.expected} actual={s.actual} />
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  headline: { color: colors.text, fontSize: 20, fontWeight: '700' },
});
