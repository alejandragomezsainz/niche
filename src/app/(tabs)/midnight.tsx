// Screen 4 — After Midnight. Friends only; every post is deleted from the server after four hours.
// While this tab is open, screen capture is blocked: Android blocks screenshots and recordings; iPhone blanks
// recordings (and, on current iOS, the screenshot image). On iPhone the author is also told about each screenshot.
import { useCallback, useState } from 'react';
import { Platform, Pressable, RefreshControl, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import * as ScreenCapture from 'expo-screen-capture';
import { useQueryClient } from '@tanstack/react-query';
import { fonts, radius } from '@/theme/tokens';
import { MidnightTheme, useTheme } from '@/theme/ThemeProvider';
import { AppHeader, Body, Empty, Eyebrow, Loading, Screen } from '@/components/ui';
import { Martini } from '@/components/Marks';
import { Media } from '@/components/Media';
import { ReportSheet, type ReportTarget } from '@/components/Sheet';
import { Icon } from '@/components/Icon';
import { useMidnight } from '@/lib/api';
import { useMe } from '@/lib/session';
import { rpc } from '@/lib/supabase';
import { confirm, notice } from '@/lib/confirm';
import { errorMessage } from '@/lib/errors';
import { timeLeft } from '@/lib/format';
import { cfg } from '@/lib/config';

function Midnight() {
  const { c } = useTheme();
  const me = useMe();
  const qc = useQueryClient();
  const q = useMidnight();
  const [report, setReport] = useState<ReportTarget | null>(null);
  const posts = q.data ?? [];

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === 'web') return;
      // Released again when the tab loses focus, so the rest of the app can be captured as normal.
      if (Platform.OS === 'android' || cfg.IOS_BLOCK_SCREEN_CAPTURE) {
        ScreenCapture.preventScreenCaptureAsync('midnight').catch(() => {});
      }
      const allow = () => { ScreenCapture.allowScreenCaptureAsync('midnight').catch(() => {}); };
      if (Platform.OS === 'android') return allow;
      if (cfg.IOS_SCREENSHOT_BLANKING) ScreenCapture.enableAppSwitcherProtectionAsync().catch(() => {});
      const sub = ScreenCapture.addScreenshotListener(() => {
        const ids = (qc.getQueryData<{ id: string; author_id: string }[]>(['midnight']) ?? [])
          .filter((p) => p.author_id !== me.id).map((p) => p.id);
        if (ids.length) rpc('report_screenshot', { p_post_ids: ids }).catch(() => {});
      });
      return () => {
        sub.remove();
        allow();
        if (cfg.IOS_SCREENSHOT_BLANKING) ScreenCapture.disableAppSwitcherProtectionAsync().catch(() => {});
      };
    }, [me.id, qc]),
  );

  async function remove(id: string) {
    if (!(await confirm('Delete now?', 'It is deleted from the server straight away.', 'Delete', true))) return;
    try {
      await rpc('delete_midnight_post', { p_post_id: id });
      await qc.invalidateQueries({ queryKey: ['midnight'] });
    } catch (e) {
      notice(errorMessage(e));
    }
  }

  return (
    <Screen refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { void q.refetch(); }} tintColor={c.muted} />}>
      <AppHeader title="After" italic="Midnight" />
      <Eyebrow>{`Open now · gone in ${Math.round(cfg.MIDNIGHT_LIFETIME_MINUTES / 60)} hours`}</Eyebrow>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: fonts.displayBold, fontSize: 46, lineHeight: 54, color: c.text, flexShrink: 1 }}>
          Out <Text style={{ fontFamily: fonts.displayItalic, color: c.accent }}>tonight?</Text>
        </Text>
        <Martini size={52} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable onPress={() => router.push({ pathname: '/new-post', params: { to: 'midnight' } })} accessibilityRole="button"
          style={{ borderWidth: 1, borderColor: c.line2, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 7 }}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: c.text }}>Post photo or video</Text>
        </Pressable>
        <Body small muted style={{ flex: 1 }}>{"Friends only. If someone screenshots yours, you're told."}</Body>
      </View>
      {q.isPending ? <Loading /> : posts.length === 0 ? <Empty>Nothing from your friends right now.</Empty> : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 16 }}>
          {posts.map((p, i) => {
            const mine = p.author_id === me.id;
            return (
              <View key={p.id} style={{ width: '48.4%', gap: 6 }}>
                <View style={{ width: '100%', aspectRatio: 0.8, borderRadius: radius.tile, overflow: 'hidden' }}>
                  <Media bucket="midnight" type={p.media_type} path={p.media_path} thumb={p.thumb_path} index={i}
                    style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
                  <View style={{ position: 'absolute', top: 8, right: 8, backgroundColor: 'rgba(6,12,30,0.82)', borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 }}>
                    <Text style={{ fontFamily: fonts.semibold, fontSize: 10, color: '#F4EEE0' }}>{timeLeft(p.expires_at).replace(' left', '')}</Text>
                  </View>
                  {p.media_type === 'photo' ? null : (
                    <View style={{ position: 'absolute', top: '42%', alignSelf: 'center' }}><Icon name="play" size={18} color="#F4EEE0" /></View>
                  )}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.medium, fontSize: 12, color: c.text }}>
                    {mine ? 'You' : p.first_name}
                    {p.place_name ? <Text style={{ fontFamily: fonts.body, color: c.muted }}>{` · ${p.place_name}`}</Text> : null}
                  </Text>
                  {mine ? (
                    <Pressable onPress={() => remove(p.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Delete">
                      <Text style={{ fontFamily: fonts.medium, fontSize: 10, color: c.muted }}>Delete</Text>
                    </Pressable>
                  ) : (
                    <Pressable onPress={() => setReport({ type: 'midnight_post', id: p.id })} hitSlop={8} accessibilityRole="button" accessibilityLabel="Report">
                      <Text style={{ fontFamily: fonts.medium, fontSize: 10, color: c.muted }}>Report</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      )}
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </Screen>
  );
}

export default function MidnightTab() {
  return (
    <MidnightTheme>
      <Midnight />
    </MidnightTheme>
  );
}
