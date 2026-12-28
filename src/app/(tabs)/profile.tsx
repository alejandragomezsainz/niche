// Profile (design update, section 4): photo, name, school · years · city, the membership card,
// three stat boxes (Friends, Keys, Places), then your posts in three columns.
import { Linking, Pressable, RefreshControl, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useTheme } from '@/theme/ThemeProvider';
import { AppHeader, Avatar, Body, Button, Chip, Eyebrow, Screen, Title } from '@/components/ui';
import { MembershipCard } from '@/components/Level';
import { fonts, radius } from '@/theme/tokens';
import { PostGrid } from '@/components/PostGrid';
import { socialLinks, useFeed, useProfile, useProgress } from '@/lib/api';
import { useMe, useSession } from '@/lib/session';
import { useFileUrl } from '@/lib/files';
import { pickMedia, uploadAvatar } from '@/lib/media';
import { rpc } from '@/lib/supabase';
import { notice } from '@/lib/confirm';
import { errorMessage } from '@/lib/errors';
import { years } from '@/lib/format';

function Stat({ n, label, onPress }: { n: number | string; label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${n} ${label}`}
      style={{ flex: 1, backgroundColor: c.panel, borderWidth: 1, borderColor: c.line, borderRadius: radius.card, paddingVertical: 14, alignItems: 'center', gap: 2 }}>
      <Text style={{ fontFamily: fonts.display, fontSize: 26, color: c.text }}>{n}</Text>
      <Text style={{ fontFamily: fonts.semibold, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase', color: c.muted }}>{label}</Text>
    </Pressable>
  );
}

export default function Profile() {
  const { c } = useTheme();
  const me = useMe();
  const { refresh } = useSession();
  const qc = useQueryClient();
  const profile = useProfile(me.id);
  const progress = useProgress();
  const posts = useFeed(me.id);
  const avatar = useFileUrl('avatars', me.photo_path);
  const affs = profile.data?.affiliations ?? [];
  const school = affs.find((a) => a.institution?.type === 'school');
  const uni = affs.find((a) => a.institution?.type === 'university');
  const keysLeft = progress.data?.keys_remaining ?? 0;
  const links = socialLinks(me);

  async function changePhoto() {
    try {
      const picked = await pickMedia(false);
      if (!picked) return;
      const path = await uploadAvatar(me.id, picked);
      await rpc('update_profile', { p_photo_path: path });
      await refresh();
    } catch (e) {
      notice(errorMessage(e));
    }
  }

  return (
    <Screen refreshControl={<RefreshControl refreshing={profile.isRefetching} tintColor={c.muted}
      onRefresh={() => { void Promise.all([qc.invalidateQueries({ queryKey: ['profile'] }), progress.refetch(), posts.refetch()]); }} />}>
      <AppHeader title="Profile" />
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        <Pressable onPress={changePhoto} accessibilityRole="button" accessibilityLabel="Change profile photo">
          <Avatar uri={avatar} first={me.first_name} last={me.last_name} size={64} />
        </Pressable>
        <View style={{ flex: 1, gap: 3 }}>
          <Title size={28}>{`${me.first_name} ${me.last_name}`}</Title>
          <Body small muted>
            {[school ? `${school.institution.name} · ${years(school.year_from, school.year_to)}` : uni?.institution.name, profile.data?.city]
              .filter(Boolean).join(' · ')}
          </Body>
          {!me.photo_path ? <Button kind="link" label="Add profile photo" onPress={changePhoto} style={{ alignSelf: 'flex-start', padding: 0 }} /> : null}
        </View>
      </View>
      {links.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {links.map((l) => (
            <Pressable key={l.key} onPress={() => { Linking.openURL(l.url).catch(() => notice('This link could not be opened.')); }}
              accessibilityRole="link" accessibilityLabel={`You on ${l.label}`}
              style={{ borderWidth: 1, borderColor: c.line2, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 }}>
              <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: c.text }}>{l.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <MembershipCard level={me.level} role={me.role} founding={me.is_founding_member} number={me.membership_number}
        kind={me.account_kind} city={profile.data?.city} points={progress.data?.points ?? 0} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Stat n={profile.data?.summary?.friend_count ?? 0} label="Friends" onPress={() => router.push('/friends')} />
        <Stat n={me.role === 'founder' ? '∞' : keysLeft} label="Keys" onPress={() => router.push('/keys')} />
        <Stat n={progress.data?.places_count ?? 0} label="Places" onPress={() => router.push('/map')} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Chip label="Send a Key" onPress={() => router.push('/keys')} />
        <Chip label="Settings" onPress={() => router.push('/settings')} />
        {me.role === 'founder' ? <Chip label="Admin" onPress={() => router.push('/admin')} /> : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Eyebrow>Your posts</Eyebrow>
        <Eyebrow muted>{(n => `${n} ${n === 1 ? 'post' : 'posts'}`)(profile.data?.summary?.post_count ?? 0)}</Eyebrow>
      </View>
      <PostGrid posts={posts.data?.pages.flat() ?? []} />
    </Screen>
  );
}
