import { Redirect, Tabs } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useApp } from '@/lib/store';
import { colors } from '@/theme/tokens';

export default function TabLayout() {
  const { ready, settings } = useApp();
  if (!ready) return null;
  if (!settings.onboarded) return <Redirect href="/onboarding" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.ink,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontSize: 13, fontWeight: '700' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Score',
          tabBarAccessibilityLabel: 'Score tab',
          tabBarIcon: ({ color }) => <SymbolView name="target" tintColor={color} size={26} />,
        }}
      />
      <Tabs.Screen
        name="leaderboards"
        options={{
          title: 'Leaderboards',
          tabBarAccessibilityLabel: 'Leaderboards tab',
          tabBarIcon: ({ color }) => <SymbolView name="list.number" tintColor={color} size={26} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarAccessibilityLabel: 'Profile tab',
          tabBarIcon: ({ color }) => <SymbolView name="person.crop.circle" tintColor={color} size={26} />,
        }}
      />
    </Tabs>
  );
}
