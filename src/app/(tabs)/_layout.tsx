// The tab bar: a floating pill with Feed · Map · Weekend · Midnight · Profile; the active item is a filled pill.
import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Localization from 'expo-localization';
import { fonts, palettes, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { registerPush } from '@/lib/push';
import { supabase } from '@/lib/supabase';

const LABELS: Record<string, string> = { feed: 'Feed', map: 'Map', weekend: 'Weekend', midnight: 'Midnight', profile: 'Profile' };

function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const { c: base, name } = useTheme();
  const insets = useSafeAreaInsets();
  const onMidnight = state.routes[state.index]?.name === 'midnight' && name === 'navy';
  const c = onMidnight ? palettes.navyMidnight : base;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 14,
      paddingBottom: Math.max(insets.bottom, 12) }}>
      <View style={{ flexDirection: 'row', backgroundColor: c.panel, borderWidth: 1, borderColor: c.line,
        borderRadius: radius.tabbar, padding: 5 }} accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          return (
            <Pressable key={route.key} style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: radius.pill,
              backgroundColor: focused ? c.fill : 'transparent' }}
              accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={LABELS[route.name]}
              onPress={() => {
                if (!focused) navigateToTab(route.key);
              }}>
              <Text numberOfLines={1} style={{ fontFamily: focused ? fonts.semibold : fonts.medium, fontSize: 11.5,
                color: focused ? c.onfill : c.muted }}>{LABELS[route.name]}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const { c } = useTheme();
  useEffect(() => {
    // The phone's time zone decides when the midnight reminder arrives.
    const tz = Localization.getCalendars()[0]?.timeZone;
    if (tz) supabase.rpc('update_device_info', { p_tz: tz }).then(() => {});
    registerPush().catch(() => {});
  }, []);
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }}>
      <Tabs.Screen name="feed" />
      <Tabs.Screen name="map" />
      <Tabs.Screen name="weekend" />
      <Tabs.Screen name="midnight" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
