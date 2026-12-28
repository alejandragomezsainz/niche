import { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import {
  BodoniModa_400Regular, BodoniModa_400Regular_Italic, BodoniModa_500Medium, BodoniModa_500Medium_Italic, BodoniModa_600SemiBold,
} from '@expo-google-fonts/bodoni-moda';
import { CormorantGaramond_600SemiBold_Italic } from '@expo-google-fonts/cormorant-garamond';
import { DMSans_400Regular, DMSans_500Medium, DMSans_700Bold } from '@expo-google-fonts/dm-sans';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { SessionProvider, useSession } from '@/lib/session';
import { Body, Button, Header, Screen } from '@/components/ui';

SplashScreen.preventAutoHideAsync().catch(() => {});

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

function Navigator() {
  const { stage, me, offline, refresh } = useSession();
  const { c, name, setName, voteChoice, setVoteChoice } = useTheme();

  // Follow the theme and vote colour saved in the member's settings.
  useEffect(() => {
    const saved = me?.private?.theme;
    if (saved && saved !== name) setName(saved);
    const vote = me?.private?.vote_colour ?? null;
    if (vote !== voteChoice) setVoteChoice(vote);
  }, [me?.private?.theme, me?.private?.vote_colour]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (stage !== 'loading' || offline) SplashScreen.hideAsync().catch(() => {});
  }, [stage, offline]);

  // Only the first load waits here (behind the splash screen). Later reloads of the profile keep
  // the current screen in place: the session holds its last stage until the new one is known.
  if (stage === 'loading' && offline) {
    return (
      <Screen>
        <Header eyebrow="No connection" title="Can't reach Niché" />
        <Body muted>Check your connection, then try again.</Body>
        <Button label="Try again" onPress={() => { void refresh(); }} />
      </Screen>
    );
  }
  if (stage === 'loading') return null;

  // Applicants can still open the gate and the Key screen from their pending screen (to apply
  // again, or to use a Key instead). Suspended members cannot.
  const canApply = stage === 'signed_out' || stage === 'no_profile' || (stage === 'waiting' && me?.status !== 'suspended');
  const signedIn = stage === 'no_profile' || stage === 'waiting' || stage === 'setup' || stage === 'active';

  return (
    <>
      <StatusBar style={c.dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="index" />
        <Stack.Protected guard={canApply}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={stage === 'waiting'}>
          <Stack.Screen name="pending" />
        </Stack.Protected>
        {/* Anyone signed in can delete their account, whatever its status (App Store 5.1.1(v)). */}
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="delete-account" />
        </Stack.Protected>
        <Stack.Protected guard={stage === 'setup'}>
          <Stack.Screen name="setup" />
        </Stack.Protected>
        <Stack.Protected guard={stage === 'active'}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="new-post" options={{ presentation: 'modal' }} />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="friends" />
          <Stack.Screen name="member/[id]" />
          <Stack.Screen name="place/[id]" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="blocked" />
          <Stack.Screen name="keys" />
          <Stack.Screen name="admin" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    BodoniModa_400Regular, BodoniModa_400Regular_Italic, BodoniModa_500Medium, BodoniModa_500Medium_Italic, BodoniModa_600SemiBold,
    CormorantGaramond_600SemiBold_Italic, DMSans_400Regular, DMSans_500Medium, DMSans_700Bold,
  });
  if (!fontsLoaded) return null;
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <SessionProvider>
            <Navigator />
          </SessionProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
