// One post in the feed: author, place, photo or video, likes, comments, and a menu with Report and Block.
// Likes and counts come from the cached post lists, so every copy of a post (feed, profile, opened post) agrees.
import { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { fonts, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { setLikedInCache, useComments, type Comment, type FeedPost } from '@/lib/api';
import { useFileUrl } from '@/lib/files';
import { rpc } from '@/lib/supabase';
import { errorMessage } from '@/lib/errors';
import { confirm, notice } from '@/lib/confirm';
import { timeAgo } from '@/lib/format';
import { useMe } from '@/lib/session';
import { Avatar, Body, Button, Field } from './ui';
import { Icon } from './Icon';
import { Media } from './Media';
import { ActionSheet, ReportSheet, type ReportTarget } from './Sheet';

export function PostCard({ post, index, onLeave }: { post: FeedPost; index: number; onLeave?: () => void }) {
  const { c } = useTheme();
  const me = useMe();
  const qc = useQueryClient();
  const avatar = useFileUrl('avatars', post.author_photo_path);
  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  // The comment whose menu is open. Kept while the sheet fades out, so its options do not vanish mid-animation.
  const [commentMenu, setCommentMenu] = useState<Comment | null>(null);
  const [commentMenuOpen, setCommentMenuOpen] = useState(false);
  const openCommentMenu = (cm: Comment) => { setCommentMenu(cm); setCommentMenuOpen(true); };
  const liking = useRef(false);
  const comments = useComments(post.id, open);
  const mine = post.author_id === me.id;
  const liked = post.liked_by_me;
  const likes = post.like_count;

  async function like() {
    if (liking.current) return;
    liking.current = true;
    const next = !liked;
    setLikedInCache(qc, post.id, next);
    try {
      // The server says where the like ended up; if that differs from what we showed, fetch the true count.
      const on = await rpc<boolean>('toggle_like', { p_post_id: post.id });
      if (on !== next) {
        setLikedInCache(qc, post.id, on);
        void qc.invalidateQueries({ queryKey: ['feed'] });
      }
    } catch (e) {
      setLikedInCache(qc, post.id, !next);
      notice(errorMessage(e));
    } finally {
      liking.current = false;
    }
  }

  async function comment() {
    if (!draft.trim()) return;
    try {
      await rpc('add_comment', { p_post_id: post.id, p_body: draft.trim() });
      setDraft('');
      await Promise.all([qc.invalidateQueries({ queryKey: ['comments', post.id] }), qc.invalidateQueries({ queryKey: ['feed'] })]);
    } catch (e) {
      notice(errorMessage(e));
    }
  }

  async function deleteComment(cm: Comment) {
    if (!(await confirm('Delete this comment?', 'It is removed for everyone.', 'Delete', true))) return;
    try {
      await rpc('delete_comment', { p_comment_id: cm.id });
      await Promise.all([qc.invalidateQueries({ queryKey: ['comments', post.id] }), qc.invalidateQueries({ queryKey: ['feed'] })]);
    } catch (e) {
      notice(errorMessage(e));
    }
  }

  async function block() {
    if (!(await confirm(`Block ${post.author_first_name}?`, 'You will not see each other anywhere in Niché, and your friendship ends. They are not told.', 'Block', true))) return;
    try {
      await rpc('block_member', { p_user_id: post.author_id });
      await qc.invalidateQueries();
    } catch (e) {
      notice(errorMessage(e));
    }
  }

  async function remove() {
    if (!(await confirm('Delete this post?', 'It is removed for everyone.', 'Delete', true))) return;
    try {
      await rpc('delete_post', { p_post_id: post.id });
      await Promise.all([qc.invalidateQueries({ queryKey: ['feed'] }), qc.invalidateQueries({ queryKey: ['profile'] })]);
    } catch (e) {
      notice(errorMessage(e));
    }
  }

  // Your own comments, and any comment on your post, can be deleted. Anyone else's can be reported.
  const commentActions = (cm: Comment) => [
    ...(cm.author_id === me.id || mine ? [{ label: 'Delete comment', onPress: () => { void deleteComment(cm); }, destructive: true }] : []),
    ...(cm.author_id === me.id ? [] : [{ label: 'Report comment', onPress: () => setReport({ type: 'comment', id: cm.id }) }]),
  ];

  return (
    <View style={{ paddingBottom: 18, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20 }}>
        <Pressable onPress={() => { onLeave?.(); router.push(`/member/${post.author_id}`); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}
          accessibilityRole="link" accessibilityLabel={`${post.author_first_name} ${post.author_last_name}`}>
          <Avatar uri={avatar} first={post.author_first_name} last={post.author_last_name} size={34} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: c.text }}>{post.author_first_name} {post.author_last_name}</Text>
            <Text style={{ fontFamily: fonts.body, fontSize: 11, color: c.muted }}>
              {[post.place_name, post.audience === 'friends' ? 'Friends only' : 'All members', timeAgo(post.created_at)].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </Pressable>
        <Pressable onPress={() => setMenu(true)} hitSlop={12} accessibilityLabel="Post options" accessibilityRole="button">
          <Icon name="more" size={20} color={c.muted} />
        </Pressable>
      </View>

      <View style={{ marginHorizontal: 20, borderRadius: radius.tile, overflow: 'hidden' }}>
        <Media bucket="posts" type={post.media_type} path={post.media_path} thumb={post.thumb_path} index={index}
          style={{ width: '100%', aspectRatio: 4 / 5 }} />
      </View>

      <View style={{ paddingHorizontal: 20, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          <Pressable onPress={like} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessibilityRole="button"
            accessibilityLabel={liked ? 'Unlike' : 'Like'} accessibilityState={{ selected: liked }}>
            <Icon name={liked ? 'heartFill' : 'heart'} size={18} color={c.text} />
            <Text style={{ fontFamily: fonts.body, fontSize: 12, color: c.muted }}>{likes} {likes === 1 ? 'like' : 'likes'}</Text>
          </Pressable>
          <Pressable onPress={() => setOpen((o) => !o)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
            accessibilityRole="button" accessibilityLabel="Comments">
            <Icon name="comment" size={17} color={c.text} />
            <Text style={{ fontFamily: fonts.body, fontSize: 12, color: c.muted }}>{post.comment_count} {post.comment_count === 1 ? 'comment' : 'comments'}</Text>
          </Pressable>
        </View>
        {post.caption ? (
          <Body><Text style={{ fontFamily: fonts.semibold }}>{post.author_first_name} </Text>{post.caption}</Body>
        ) : null}
        {open ? (
          <View style={{ gap: 6 }}>
            {(comments.data ?? []).map((cm) => (
              <Pressable key={cm.id} onLongPress={() => openCommentMenu(cm)} accessibilityHint="Press and hold for options"
                accessibilityActions={[{ name: 'longpress', label: 'Options' }]} onAccessibilityAction={() => openCommentMenu(cm)}>
                <Body><Text style={{ fontFamily: fonts.semibold }}>{cm.first_name} </Text>{cm.body}</Body>
              </Pressable>
            ))}
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <View style={{ flex: 1 }}><Field placeholder="Add a comment" value={draft} onChangeText={setDraft} maxLength={1000} onSubmitEditing={comment} /></View>
              <Button kind="smallFilled" label="Send" onPress={comment} disabled={!draft.trim()} />
            </View>
            <Text style={{ fontFamily: fonts.body, fontSize: 10, color: c.ph }}>Press and hold a comment to delete or report it.</Text>
          </View>
        ) : null}
      </View>

      <ActionSheet visible={menu} onClose={() => setMenu(false)}
        actions={mine
          ? [{ label: 'Delete post', onPress: remove, destructive: true }]
          : [
              { label: 'Report post', onPress: () => setReport({ type: 'post', id: post.id }) },
              { label: `Block ${post.author_first_name}`, onPress: block, destructive: true },
            ]} />
      <ActionSheet visible={commentMenuOpen} onClose={() => setCommentMenuOpen(false)} title="Comment"
        actions={commentMenu ? commentActions(commentMenu) : []} />
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </View>
  );
}
