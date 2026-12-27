import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { KeyboardAvoidingView } from 'react-native';
import { DataProvider } from '../lib/data';
import { colors } from '../lib/theme';

export default function Layout() {
  return (
    <DataProvider>
      <StatusBar style="light" />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.background }}>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            headerShadowVisible: false,
            contentStyle: { backgroundColor: colors.background },
          }}>
          <Stack.Screen name="index" options={{ title: 'True Line Poker' }} />
          <Stack.Screen name="add" options={{ title: 'Add a hand' }} />
          <Stack.Screen name="add-session" options={{ title: 'Add a session' }} />
          <Stack.Screen name="history" options={{ title: 'Hand history' }} />
          <Stack.Screen name="sessions" options={{ title: 'Session history' }} />
          <Stack.Screen name="stats" options={{ title: 'Stats' }} />
        </Stack>
      </KeyboardAvoidingView>
    </DataProvider>
  );
}
