import { Stack } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';
import { useMe } from '@/lib/session';
import { Body, Header, Screen } from '@/components/ui';

export default function AdminLayout() {
  const { c } = useTheme();
  const me = useMe();
  // The server refuses every admin call from anyone else; this only hides the screens.
  if (me.role !== 'founder') return <Screen><Header back="Back" title="Founder only" /><Body muted>This area is for the founder.</Body></Screen>;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />;
}
