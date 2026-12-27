import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { KeyboardAvoidingView } from 'react-native';
import { HandsProvider } from '../lib/hands';
import { colors } from '../lib/theme';

export default function Layout() {
  return (
    <HandsProvider>
      <StatusBar style="light" />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.background }}>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            headerShadowVisible: false,
            contentStyle: { backgroundColor: colors.background },
          }}>
          <Stack.Screen name="index" options={{ title: 'Poker Luck Tracker' }} />
          <Stack.Screen name="add" options={{ title: 'Add a hand' }} />
          <Stack.Screen name="history" options={{ title: 'Hand history' }} />
          <Stack.Screen name="stats" options={{ title: 'Stats' }} />
        </Stack>
      </KeyboardAvoidingView>
    </HandsProvider>
  );
}
