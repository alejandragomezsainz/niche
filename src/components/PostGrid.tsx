// Post grids. Profiles: three columns. Feed: two columns of uneven heights. Tapping opens the full post.
// The opened post is looked up by id in the latest list, so likes and comment counts stay current while it is open,
// and it closes by itself if the post is deleted.
import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fonts, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import type { FeedPost } from '@/lib/api';
import { Icon } from './Icon';
import { Media } from './Media';
import { PostCard } from './PostCard';
import { BackLink, Empty } from './ui';

function PostModal({ post, onClose }: { post: FeedPost | null; onClose: () => void }) {
  const { c } = useTheme();
  return (
    <Modal visible={!!post} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={{ paddingHorizontal: 20, paddingVertical: 12 }}><BackLink label="Close" onPress={onClose} /></View>
        <ScrollView>{post ? <PostCard post={post} index={0} onLeave={onClose} /> : null}</ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

export function PostGrid({ posts }: { posts: FeedPost[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = posts.find((p) => p.id === openId) ?? null;
  if (!posts.length) return <Empty>No posts yet.</Empty>;
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
        {posts.map((p, i) => (
          <Pressable key={p.id} onPress={() => setOpenId(p.id)} style={{ width: '32.4%', aspectRatio: 1, borderRadius: radius.tile, overflow: 'hidden' }}
            accessibilityRole="imagebutton" accessibilityLabel={p.caption ?? 'Post'}>
            <Media bucket="posts" type={p.media_type} path={p.media_path} thumb={p.thumb_path} preview index={i} style={{ width: '100%', height: '100%' }} />
          </Pressable>
        ))}
      </View>
      <PostModal post={open} onClose={() => setOpenId(null)} />
    </>
  );
}

// Heights vary by post (we keep no image sizes), but stay the same for a given post.
const RATIOS = [1.32, 0.86, 1.08, 1.45, 0.94, 1.2];
const ratioFor = (id: string) => RATIOS[[...id].reduce((n, ch) => n + ch.charCodeAt(0), 0) % RATIOS.length];

export function MasonryGrid({ posts }: { posts: FeedPost[] }) {
  const { c } = useTheme();
  const [openId, setOpenId] = useState<string | null>(null);
  const open = posts.find((p) => p.id === openId) ?? null;
  const cols: FeedPost[][] = [[], []];
  const heights = [0, 0];
  for (const p of posts) {
    const k = heights[0] <= heights[1] ? 0 : 1;
    cols[k].push(p);
    heights[k] += ratioFor(p.id) + 0.25;
  }
  return (
    <>
      <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 20 }}>
        {cols.map((col, k) => (
          <View key={k} style={{ flex: 1, gap: 14 }}>
            {col.map((p, i) => (
              <Pressable key={p.id} onPress={() => setOpenId(p.id)} accessibilityRole="imagebutton"
                accessibilityLabel={`${p.author_first_name}${p.place_name ? `, ${p.place_name}` : ''}`} style={{ gap: 6 }}>
                <View style={{ width: '100%', aspectRatio: 1 / ratioFor(p.id), borderRadius: radius.tile, overflow: 'hidden' }}>
                  <Media bucket="posts" type={p.media_type} path={p.media_path} thumb={p.thumb_path} preview index={i + k}
                    style={{ width: '100%', height: '100%' }} />
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.medium, fontSize: 12, color: c.text }}>
                    {p.author_first_name}
                    {p.place_name ? <Text style={{ color: c.muted, fontFamily: fonts.body }}>{` · ${p.place_name}`}</Text> : null}
                  </Text>
                  <Icon name={p.liked_by_me ? 'heartFill' : 'heart'} size={12} color={c.muted} />
                  <Text style={{ fontFamily: fonts.body, fontSize: 12, color: c.muted }}>{p.like_count}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        ))}
      </View>
      <PostModal post={open} onClose={() => setOpenId(null)} />
    </>
  );
}
