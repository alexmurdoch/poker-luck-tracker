import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors } from '../lib/theme';

export function Button({
  label,
  onPress,
  disabled,
  kind = 'secondary',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  kind?: 'primary' | 'secondary' | 'danger';
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        kind === 'primary' && styles.primary,
        (pressed || disabled) && { opacity: disabled ? 0.35 : 0.7 },
      ]}>
      <Text
        style={[
          styles.buttonText,
          kind === 'primary' && { color: colors.onAccent },
          kind === 'danger' && { color: colors.danger },
        ]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Panel({ title, right, children }: { title?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.panel}>
      {title && (
        <View style={styles.panelHeader}>
          <Text style={styles.title}>{title}</Text>
          {right}
        </View>
      )}
      {children}
    </View>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  onFocus,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  onFocus?: () => void;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        style={styles.input}
        value={value}
        onChangeText={(text) => onChange(text.replace(/[^\d.]/g, ''))}
        onFocus={onFocus}
        keyboardType="decimal-pad"
        placeholder="0"
        placeholderTextColor={colors.muted}
        selectTextOnFocus
      />
    </View>
  );
}

export function DateField({
  label,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (text: string) => void;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        style={styles.input}
        value={value}
        onChangeText={onChange}
        keyboardType="number-pad"
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
      />
    </View>
  );
}

export function Tabs<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <View accessibilityRole="tablist" style={styles.tabs}>
      {options.map((o) => (
        <Pressable
          key={o.value}
          accessibilityRole="tab"
          accessibilityState={{ selected: o.value === value }}
          onPress={() => onChange(o.value)}
          style={[styles.tab, o.value === value && { backgroundColor: colors.raised }]}>
          <Text style={[styles.tabText, o.value === value && { color: colors.text }]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

export function Note({ children, error }: { children: ReactNode; error?: boolean }) {
  return <Text style={[styles.note, error && { color: colors.danger }]}>{children}</Text>;
}

const styles = StyleSheet.create({
  button: {
    flexGrow: 1,
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.raised,
  },
  primary: { backgroundColor: colors.accent },
  buttonText: { color: colors.text, fontSize: 16, fontWeight: '600' },
  panel: { backgroundColor: colors.surface, borderRadius: 14, padding: 16, gap: 12 },
  panelHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.text, fontSize: 16, fontWeight: '600' },
  field: { width: '100%', gap: 6 },
  label: { color: colors.muted, fontSize: 13 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    color: colors.text,
    fontSize: 17,
  },
  tabs: { flexDirection: 'row', padding: 4, borderRadius: 12, backgroundColor: colors.surface },
  tab: { flex: 1, minHeight: 44, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  tabText: { color: colors.muted, fontSize: 15, fontWeight: '600' },
  stat: { flexBasis: '45%', flexGrow: 1, gap: 2 },
  statValue: { color: colors.text, fontSize: 21, fontWeight: '600' },
  note: { color: colors.muted, fontSize: 14, lineHeight: 20 },
});
