// The feed (design update, section 4): Posts and Niche Wish pills, the vote banner, then the
// latest posts as a two-column grid or one at a time. Newest first, no ranking.
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View, type NativeScrollEvent } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import { fonts, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { useFeed } from '@/lib/api';
import { cfg } from '@/lib/config';
import { PostCard } from '@/components/PostCard';
import { MasonryGrid } from '@/components/PostGrid';
import { VoteBanner, WishView } from '@/components/Wish';
import { AppHeader, Button, Empty, Eyebrow, Loading, PillRow } from '@/components/ui';
import { Icon } from '@/components/Icon';

type View_ = 'grid' | 'single';
const VIEW_KEY = 'niche.feedView';
const readView = (): View_ => {
  try {
    return globalThis.localStorage?.getItem(VIEW_KEY) === 'single' ? 'single' : 'grid';
  } catch {
    return 'grid';
  }
};

function ViewSwitch({ value, onChange }: { value: View_; onChange: (v: View_) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', borderWidth: 1, borderColor: c.line, borderRadius: radius.pill, padding: 3 }} accessibilityRole="radiogroup">
      {(['grid', 'single'] as const).map((v) => (
        <Pressable key={v} onPress={() => onChange(v)} accessibilityRole="radio" accessibilityState={{ selected: value === v }}
          accessibilityLabel={v === 'grid' ? 'Grid' : 'One post at a time'}
          style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: value === v ? c.fill : 'transparent' }}>
          <Icon name={v} size={14} color={value === v ? c.onfill : c.muted} />
        </Pressable>
      ))}
    </View>
  );
}

export default function Feed() {
  const { c } = useTheme();
  const qc = useQueryClient();
  const feed = useFeed();
  const [section, setSection] = useState<'posts' | 'wish'>('posts');
  const [view, setViewState] = useState<View_>(readView);
  const posts = feed.data?.pages.flat() ?? [];
  const setView = (v: View_) => {
    setViewState(v);
    try { globalThis.localStorage?.setItem(VIEW_KEY, v); } catch { /* not fatal */ }
  };
  const nearEnd = ({ layoutMeasurement, contentOffset, contentSize }: NativeScrollEvent) =>
    layoutMeasurement.height + contentOffset.y >= contentSize.height - 600;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        onScroll={(e) => { if (section === 'posts' && nearEnd(e.nativeEvent) && feed.hasNextPage && !feed.isFetchingNextPage) void feed.fetchNextPage(); }}
        scrollEventThrottle={200}
        refreshControl={<RefreshControl refreshing={feed.isRefetching} tintColor={c.muted}
          onRefresh={() => { void Promise.all([feed.refetch(), qc.invalidateQueries({ queryKey: ['wish'] })]); }} />}
        contentContainerStyle={{ gap: 16, paddingBottom: 120 }}>
        <View style={{ paddingHorizontal: 20, gap: 14 }}>
          {/* Design update: "Niché" on Posts, "Niche *Wish*" on Niche Wish. */}
          <AppHeader title={section === 'wish' ? 'Niche' : cfg.APP_NAME} italic={section === 'wish' ? 'Wish' : undefined} />
          <PillRow value={section} onChange={setSection}
            options={[{ value: 'posts', label: 'Posts' }, { value: 'wish', label: 'Niche Wish' }]} />
          {section === 'posts' ? <VoteBanner onOpen={() => setSection('wish')} /> : <WishView />}
        </View>

        {section === 'posts' ? (
          <>
            <View style={{ paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Eyebrow style={{ flex: 1 }}>Latest from members</Eyebrow>
              <Pressable onPress={() => router.push('/new-post')} accessibilityRole="button"
                style={{ borderWidth: 1, borderColor: c.line2, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 }}>
                <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: c.text }}>New post</Text>
              </Pressable>
              <ViewSwitch value={view} onChange={setView} />
            </View>
            {feed.isPending ? <Loading /> : posts.length === 0 ? (
              <View style={{ paddingHorizontal: 20, gap: 12 }}>
                <Empty>Nothing here yet. Add friends, or be the first to post.</Empty>
                <Button kind="outline" label="Find friends" onPress={() => router.push('/friends')} />
              </View>
            ) : view === 'grid' ? (
              <MasonryGrid posts={posts} />
            ) : (
              posts.map((p, i) => <PostCard key={p.id} post={p} index={i} />)
            )}
            {feed.isFetchingNextPage ? <Loading /> : null}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
