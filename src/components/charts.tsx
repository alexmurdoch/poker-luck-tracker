import { useState } from 'react';
import { Platform, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgTextBase, type TextProps } from 'react-native-svg';
import { amount, signed } from '../lib/format';
import { colors } from '../lib/theme';

// Browsers default SVG text to a serif font; native already uses the system one.
const chartFont = Platform.select({ web: 'system-ui, sans-serif' });
const SvgText = (props: TextProps) => <SvgTextBase fontFamily={chartFont} {...props} />;

const HEIGHT = 220;
const TOP = 12;
const BOTTOM = 24;

function useWidth() {
  const [width, setWidth] = useState(0);
  return {
    width,
    onLayout: (e: { nativeEvent: { layout: { width: number } } }) => setWidth(e.nativeEvent.layout.width),
  };
}

/** Round gridline values that cover the range. */
function niceTicks(min: number, max: number): number[] {
  const rough = Math.max(max - min, 1) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough)!;
  const first = Math.floor(min / step);
  const last = Math.max(Math.ceil(max / step), first + 1);
  return Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
}

/** Running totals in bb. Drag across the chart to read any hand. */
export function LuckLines({ expected, actual }: { expected: number[]; actual: number[] }) {
  const { width, onLayout } = useWidth();
  const [touched, setTouched] = useState<number | null>(null);
  const last = expected.length - 1;
  const index = touched === null ? last : Math.min(touched, last);

  const ticks = niceTicks(Math.min(...ends(expected), ...ends(actual)), Math.max(...ends(expected), ...ends(actual)));
  const low = ticks[0];
  const high = ticks[ticks.length - 1];
  const labels = ticks.map((t) => amount(t));
  const left = Math.max(...labels.map((l) => l.length)) * 7 + 10;
  const plotWidth = Math.max(width - left - 10, 1);
  const x = (i: number) => left + (i / Math.max(last, 1)) * plotWidth;
  const y = (v: number) => TOP + ((high - v) / (high - low)) * (HEIGHT - TOP - BOTTOM);
  const path = (values: number[]) =>
    values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');

  const scrub = (e: GestureResponderEvent) => {
    const i = Math.round(((e.nativeEvent.locationX - left) / plotWidth) * last);
    setTouched(Math.max(0, Math.min(last, i)));
  };

  const series = [
    { name: 'Expected', color: colors.expected, values: expected },
    { name: 'Actual', color: colors.actual, values: actual },
  ];

  return (
    <View style={{ gap: 8 }}>
      <View style={styles.legend}>
        {series.map((s) => (
          <View key={s.name} style={styles.legendItem}>
            <View style={[styles.lineKey, { backgroundColor: s.color }]} />
            <Text style={styles.legendValue}>{signed(s.values[index])} bb</Text>
            <Text style={styles.legendName}>{s.name}</Text>
          </View>
        ))}
        <Text style={styles.legendName}>{index === 0 ? 'Start' : `Hand ${index}`}</Text>
      </View>
      <View
        accessible
        accessibilityLabel={`Line graph over ${last} hands. Expected ${signed(expected[last])} big blinds, actual ${signed(actual[last])} big blinds.`}
        onLayout={onLayout}
        style={{ height: HEIGHT }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={scrub}
        onResponderMove={scrub}
        onResponderRelease={() => setTouched(null)}
        onResponderTerminate={() => setTouched(null)}>
        {width > 0 && (
          <View style={{ pointerEvents: 'none' }}>
            <Svg width={width} height={HEIGHT}>
              {ticks.map((t) => (
                <Line key={`l${t}`} x1={left} x2={width - 10} y1={y(t)} y2={y(t)} stroke={Math.abs(t) < 1e-9 ? colors.muted : colors.border} strokeWidth={1} />
              ))}
              {ticks.map((t, i) => (
                <SvgText key={`t${t}`} x={left - 8} y={y(t) + 4} fill={colors.muted} fontSize={12} textAnchor="end">
                  {labels[i]}
                </SvgText>
              ))}
              <SvgText x={left} y={HEIGHT - 4} fill={colors.muted} fontSize={12}>0</SvgText>
              <SvgText x={width - 10} y={HEIGHT - 4} fill={colors.muted} fontSize={12} textAnchor="end">
                {`${last} ${last === 1 ? 'hand' : 'hands'}`}
              </SvgText>
              {touched !== null && (
                <Line x1={x(index)} x2={x(index)} y1={TOP} y2={HEIGHT - BOTTOM} stroke={colors.muted} strokeWidth={1} />
              )}
              {series.map((s) => (
                <Path key={s.name} d={path(s.values)} stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" fill="none" />
              ))}
              {series.map((s) => (
                <Circle key={s.name} cx={x(index)} cy={y(s.values[index])} r={5} fill={s.color} stroke={colors.surface} strokeWidth={2} />
              ))}
            </Svg>
          </View>
        )}
      </View>
    </View>
  );
}

/** Smallest and largest value, without spreading a long history into Math.min. */
function ends(values: number[]): [number, number] {
  let low = values[0];
  let high = values[0];
  for (const v of values) {
    if (v < low) low = v;
    if (v > high) high = v;
  }
  return [low, high];
}

const CURVE_HEIGHT = 170;
const RANGE = 3.5;

/** Standard normal curve, shaded up to where you are. */
export function BellCurve({ z, label }: { z: number; label: string }) {
  const { width, onLayout } = useWidth();
  const you = Math.max(-RANGE, Math.min(RANGE, z));
  const base = CURVE_HEIGHT - 24;
  const x = (v: number) => 12 + ((v + RANGE) / (2 * RANGE)) * (width - 24);
  const y = (v: number) => base - Math.exp((-v * v) / 2) * (base - 28);
  const curve = (to: number) => {
    const n = 80;
    return Array.from({ length: n + 1 }, (_, i) => {
      const v = -RANGE + (i / n) * (to + RANGE);
      return `${i ? 'L' : 'M'}${x(v).toFixed(1)} ${y(v).toFixed(1)}`;
    }).join('');
  };

  return (
    <View accessible accessibilityLabel={`Bell curve. ${label}`} onLayout={onLayout} style={{ height: CURVE_HEIGHT }}>
      {width > 0 && (
        <Svg width={width} height={CURVE_HEIGHT}>
          <Path d={`${curve(you)}L${x(you)} ${base}L${x(-RANGE)} ${base}Z`} fill={colors.actual} fillOpacity={0.2} />
          <Path d={curve(RANGE)} stroke={colors.muted} strokeWidth={2} fill="none" strokeLinejoin="round" />
          <Line x1={12} x2={width - 12} y1={base} y2={base} stroke={colors.border} strokeWidth={1} />
          <Line x1={x(you)} x2={x(you)} y1={y(you)} y2={base} stroke={colors.actual} strokeWidth={2} />
          <Circle cx={x(you)} cy={y(you)} r={6} fill={colors.actual} stroke={colors.surface} strokeWidth={2} />
          <SvgText
            x={x(you) + (you < 0 ? -12 : 12) * (Math.abs(you) > 3 ? -1 : 1)}
            y={y(you) - 8}
            fill={colors.text}
            fontSize={13}
            fontWeight="600"
            textAnchor={(you < 0) === (Math.abs(you) > 3) ? 'start' : 'end'}>
            You
          </SvgText>
          <SvgText x={12} y={CURVE_HEIGHT - 6} fill={colors.muted} fontSize={12}>Unlucky</SvgText>
          <SvgText x={width / 2} y={CURVE_HEIGHT - 6} fill={colors.muted} fontSize={12} textAnchor="middle">As expected</SvgText>
          <SvgText x={width - 12} y={CURVE_HEIGHT - 6} fill={colors.muted} fontSize={12} textAnchor="end">Lucky</SvgText>
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4, alignItems: 'center' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  lineKey: { width: 14, height: 3, borderRadius: 2 },
  legendValue: { color: colors.text, fontSize: 14, fontWeight: '600' },
  legendName: { color: colors.muted, fontSize: 13 },
});
