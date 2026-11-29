import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '@/lib/store';
import { PurchaseProvider } from '@/lib/purchases';
import { activeSkin, colors } from '@/theme/tokens';

function Themed() {
  const { settings, ready } = useApp();
  if (!ready) return null;
  // Remount the navigator when the skin changes so every screen re-reads tokens.
  return (
    <PurchaseProvider>
      <StatusBar style={activeSkin.dark ? 'light' : 'dark'} />
      <Stack
        key={settings.skin}
        screenOptions={{
          headerTintColor: colors.ink,
          headerStyle: { backgroundColor: colors.bg },
          headerTitleStyle: { color: colors.ink },
          contentStyle: { backgroundColor: colors.bg },
          headerBackButtonDisplayMode: 'minimal',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        <Stack.Screen name="new-match" options={{ title: 'New Match' }} />
        <Stack.Screen name="match/[id]" options={{ title: 'Match' }} />
        <Stack.Screen name="join" options={{ title: 'Enter match code', presentation: 'modal' }} />
        <Stack.Screen name="approve/[id]" options={{ title: 'Review result' }} />
        <Stack.Screen name="stats/[id]" options={{ title: 'Player' }} />
        <Stack.Screen name="skins" options={{ title: 'Skins' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="account" options={{ title: 'Account' }} />
        <Stack.Screen name="privacy" options={{ title: 'Privacy' }} />
        <Stack.Screen name="support" options={{ title: 'Support' }} />
      </Stack>
    </PurchaseProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <Themed />
      </AppProvider>
    </SafeAreaProvider>
  );
}
