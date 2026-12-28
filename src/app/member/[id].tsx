// Screen 16 — another member's profile. The Message button arrives with chat in V2.
import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius } from '@/theme/tokens';
import { Avatar, Body, Button, Header, Loading, Screen, Title } from '@/components/ui';
import { LevelBadge } from '@/components/Level';
import { PostGrid } from '@/components/PostGrid';
import { ActionSheet, ReportSheet, type ReportTarget } from '@/components/Sheet';
import { Icon } from '@/components/Icon';
import { socialLinks, useFeed, useProfile, useRefreshSocial } from '@/lib/api';
import { useFileUrl } from '@/lib/files';
import { rpc } from '@/lib/supabase';
import { confirm, notice } from '@/lib/confirm';
import { errorMessage } from '@/lib/errors';
import { years } from '@/lib/format';
import { useMe } from '@/lib/session';

function Count({ n, label }: { n: number; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Title size={24}>{n}</Title>
      <Body small muted>{label}</Body>
    </View>
  );
}

export default function Member() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const { c } = useTheme();
  const qc = useQueryClient();
  const refreshSocial = useRefreshSocial();
  const q = useProfile(String(id));
  const posts = useFeed(String(id));
  const p = q.data?.profile;
  const avatar = useFileUrl('avatars', p?.photo_path);
  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState<ReportTarget | null>(null);

  if (String(id) === me.id) {
    router.replace('/profile');
    return null;
  }
  if (q.isPending) return <Screen><Loading /></Screen>;
  if (!p) return <Screen><Header back="Back" title="Not available" /><Body muted>This profile is not available.</Body></Screen>;

  const status: string = q.data?.summary?.friend_status ?? 'none';
  const affs = q.data?.affiliations ?? [];
  const school = affs.find((a) => a.institution?.type === 'school');
  const uni = affs.find((a) => a.institution?.type === 'university');

  // Every friendship change refreshes what friends can see (posts, map, plans, search), not just this profile.
  async function act(fn: string, args: Record<string, unknown>) {
    try {
      await rpc(fn, args);
    } catch (e) {
      notice(errorMessage(e));
    }
    await refreshSocial();
  }

  async function block() {
    if (!(await confirm(`Block ${p.first_name}?`, 'You will not see each other anywhere in Niché, and your friendship ends. They are not told.', 'Block', true))) return;
    try {
      await rpc('block_member', { p_user_id: id });
    } catch (e) {
      notice(errorMessage(e));
      return;
    }
    // They disappear everywhere (map, Weekend, search, After Midnight), as when blocking from a post.
    void qc.invalidateQueries();
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  const links = socialLinks(p);

  const friendButton = status === 'friends'
    ? <Button kind="small" label="Friends" onPress={async () => {
        if (await confirm(`Remove ${p.first_name}?`, 'You will no longer see each other\'s friends-only posts or city.', 'Remove', true)) await act('remove_friend', { p_user_id: id });
      }} style={{ flex: 1, alignSelf: 'auto' }} />
    : status === 'requested'
    ? <Button kind="small" label="Requested" onPress={() => act('remove_friend', { p_user_id: id })} style={{ flex: 1, alignSelf: 'auto' }} />
    : status === 'incoming'
    ? <Button kind="smallFilled" label="Accept friend" onPress={() => act('respond_friend_request', { p_user_id: id, p_accept: true })} style={{ flex: 1, alignSelf: 'auto' }} />
    : <Button kind="smallFilled" label="Add friend" onPress={() => act('send_friend_request', { p_user_id: id })} style={{ flex: 1, alignSelf: 'auto' }} />;

  return (
    <Screen>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
        <Header back="Back" title="" />
        <Pressable onPress={() => setMenu(true)} hitSlop={12} accessibilityLabel="More options" accessibilityRole="button" style={{ paddingTop: 4 }}>
          <Icon name="more" size={20} color={c.muted} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        <Avatar uri={avatar} first={p.first_name} last={p.last_name} size={60} />
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Title size={26}>{`${p.first_name} ${p.last_name.charAt(0)}.`}</Title>
            <LevelBadge level={p.level} role={p.role} />
          </View>
          <Body small muted>
            {[school ? `${school.institution.name} ${years(school.year_from, school.year_to)}` : null, uni?.institution.name, q.data?.city]
              .filter(Boolean).join(' · ')}
          </Body>
        </View>
      </View>
      {links.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {links.map((l) => (
            <Pressable key={l.key} onPress={() => { Linking.openURL(l.url).catch(() => notice('This link could not be opened.')); }}
              accessibilityRole="link" accessibilityLabel={`${p.first_name} on ${l.label}`}
              style={{ borderWidth: 1, borderColor: c.line2, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 }}>
              <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: c.text }}>{l.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>{friendButton}</View>
      <View style={{ flexDirection: 'row', paddingVertical: 6 }}>
        <Count n={q.data?.summary?.post_count ?? 0} label="posts" />
        <Count n={q.data?.summary?.friend_count ?? 0} label="friends" />
        <Count n={q.data?.summary?.mutual_count ?? 0} label="mutual" />
      </View>
      <PostGrid posts={posts.data?.pages.flat() ?? []} />
      <ActionSheet visible={menu} onClose={() => setMenu(false)} actions={[
        { label: `Report ${p.first_name}`, onPress: () => setReport({ type: 'member', id: String(id) }) },
        // The founder can be reported but not blocked (the server refuses too).
        ...(p.role === 'founder' ? [] : [{ label: `Block ${p.first_name}`, onPress: block, destructive: true }]),
      ]} />
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </Screen>
  );
}
