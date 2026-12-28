// Niche Wish: the feed banner and the voting screen. What each level sees follows the design
// update, section 5. The only bright colour in the app is used here and nowhere else.
import { Pressable, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { fonts, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { useProgress, useWish, type Wish, type WishItem } from '@/lib/api';
import { useFileUrl } from '@/lib/files';
import { canVoteWish, pointsToInsider } from '@/lib/levels';
import { useMe } from '@/lib/session';
import { rpc } from '@/lib/supabase';
import { notice } from '@/lib/confirm';
import { errorMessage } from '@/lib/errors';
import { cfg } from '@/lib/config';
import { Body, Empty, Eyebrow, Figure, Loading, Placeholder, Progress } from './ui';

function SmallPill({ label, bg, color, border }: { label: string; bg: string; color: string; border?: string }) {
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 5,
      borderWidth: border ? 1 : 0, borderColor: border }}>
      <Text style={{ fontFamily: fonts.semibold, fontSize: 11, color }}>{label}</Text>
    </View>
  );
}

/** The banner on the feed. Hidden when the founder has not set this week's items. */
export function VoteBanner({ onOpen }: { onOpen: () => void }) {
  const { c, vote } = useTheme();
  const me = useMe();
  const wish = useWish();
  const progress = useProgress();
  if (!wish.data || wish.data.items.length === 0) return null;
  const closed = !wish.data.is_open;
  // After the close with too few votes there are no results to show.
  const noResults = closed && !wish.data.results_visible;

  if (canVoteWish(me)) {
    return (
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel="Open Niche Wish"
        style={{ backgroundColor: vote.bg, borderRadius: radius.card, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: fonts.semibold, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase', color: vote.text, opacity: 0.8 }}>Niche Wish</Text>
          <Text style={{ fontFamily: fonts.vote, fontSize: 24, lineHeight: 28, color: vote.text }}>
            {noResults ? 'This week\u2019s vote has closed' : closed ? 'This week\u2019s results are in' : 'This week\u2019s vote is open'}
          </Text>
        </View>
        <SmallPill label={noResults ? 'Closed' : closed ? 'Results' : 'Vote'} bg={vote.chipBg} color={vote.chipText} />
      </Pressable>
    );
  }
  const away = pointsToInsider(progress.data?.points);
  return (
    <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel="Open Niche Wish"
      style={{ backgroundColor: c.panel, borderWidth: 1, borderColor: c.line, borderRadius: radius.card, padding: 18, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text style={{ flex: 1, fontFamily: fonts.vote, fontSize: 24, lineHeight: 28, color: c.text }}>
          {noResults ? 'This week\u2019s vote has closed' : closed ? 'This week\u2019s results are in' : 'Insiders are voting'}
        </Text>
        <SmallPill label={noResults ? 'Closed' : closed ? 'See results' : 'Results Sunday'} bg="transparent" color={c.text} border={c.line2} />
      </View>
      <Body small muted>{`${away} points to Insider`}</Body>
      <Progress value={(progress.data?.points ?? 0) / cfg.LEVELS.INSIDER_THRESHOLD} />
    </Pressable>
  );
}

function ItemCard({ item, wish, voter, onVote }: { item: WishItem; wish: Wish; voter: boolean; onVote: (id: string) => void }) {
  const { c } = useTheme();
  const uri = useFileUrl('wish', item.photo_path);
  return (
    <View style={{ width: '48.4%', backgroundColor: c.panel, borderRadius: radius.card, borderWidth: 1, borderColor: c.line, overflow: 'hidden' }}>
      {uri ? (
        <Image source={{ uri }} style={{ width: '100%', aspectRatio: 1 }} contentFit="cover" accessibilityIgnoresInvertColors />
      ) : (
        <Placeholder index={item.slot} style={{ width: '100%', aspectRatio: 1 }} />
      )}
      <View style={{ padding: 12, gap: 8 }}>
        <Text numberOfLines={2} style={{ fontFamily: fonts.display, fontSize: 17, lineHeight: 21, color: c.text }}>{item.name}</Text>
        {wish.results_visible && item.pct !== null ? <Figure size={22}>{`${item.pct}%`}</Figure> : null}
        {voter && wish.is_open ? (
          <Pressable onPress={() => onVote(item.id)} accessibilityRole="button" accessibilityState={{ selected: item.voted }}
            accessibilityLabel={item.voted ? `Voted for ${item.name}` : `Vote for ${item.name}`}
            style={{ alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 6, borderWidth: 1,
              borderColor: item.voted ? c.fill : c.line2, backgroundColor: item.voted ? c.fill : 'transparent' }}>
            <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color: item.voted ? c.onfill : c.text }}>{item.voted ? 'Voted' : 'Vote'}</Text>
          </Pressable>
        ) : !wish.results_visible ? (
          wish.is_open ? <Eyebrow muted>Results Sunday</Eyebrow> : item.voted ? <Eyebrow>Your vote</Eyebrow> : null
        ) : item.voted ? <Eyebrow>Your vote</Eyebrow> : null}
      </View>
    </View>
  );
}

/** The Niche Wish screen (shown inside the feed when its pill is chosen). */
export function WishView() {
  const { c, vote } = useTheme();
  const me = useMe();
  const qc = useQueryClient();
  const wish = useWish();
  const progress = useProgress();
  const voter = canVoteWish(me);
  if (wish.isPending) return <Loading />;
  const w = wish.data;
  if (!w || w.items.length === 0) return <Empty>This week&apos;s items are not out yet.</Empty>;

  async function castVote(id: string) {
    try {
      await rpc('wish_vote', { p_item_id: id });
      await qc.invalidateQueries({ queryKey: ['wish'] });
    } catch (e) {
      notice(errorMessage(e));
    }
  }

  const when = w.is_open ? 'closes Sunday' : 'closed';
  return (
    <View style={{ gap: 14 }}>
      {voter ? (
        <View style={{ backgroundColor: vote.bg, borderRadius: radius.card, padding: 20, gap: 6 }}>
          <Text style={{ fontFamily: fonts.semibold, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase', color: vote.text, opacity: 0.85 }}>
            {`Week ${w.week_number} · ${when}`}
          </Text>
          <Text style={{ fontFamily: fonts.vote, fontSize: 40, lineHeight: 44, color: vote.text }}>
            {w.is_open ? 'Pick the one.' : 'The results.'}
          </Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 13, color: vote.text }}>Chosen by the founder. Voted by Insiders and Directors.</Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 12, color: vote.text, opacity: 0.85 }}>
            {w.is_open
              ? w.results_visible
                ? 'Percentages update a few votes at a time, so no single vote shows.'
                : `Percentages appear once ${cfg.WISH_LIVE_RESULTS_MIN_VOTES} votes are in.`
              : w.results_visible ? 'Final results.' : 'Too few votes this week to show results.'}
          </Text>
        </View>
      ) : (
        <View style={{ backgroundColor: c.panel, borderWidth: 1, borderColor: c.line, borderRadius: radius.card, padding: 20, gap: 6 }}>
          <Eyebrow>{`Week ${w.week_number} · ${when}`}</Eyebrow>
          <Text style={{ fontFamily: fonts.vote, fontSize: 34, lineHeight: 38, color: c.text }}>
            {w.is_open ? 'Insiders are voting.' : w.results_visible ? 'The results.' : 'Too few votes this week.'}
          </Text>
          <Body muted>{`Reach Insider to vote. You are ${pointsToInsider(progress.data?.points)} points away.`}</Body>
        </View>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 }}>
        {w.items.map((it) => <ItemCard key={it.id} item={it} wish={w} voter={voter} onVote={castVote} />)}
      </View>
    </View>
  );
}
