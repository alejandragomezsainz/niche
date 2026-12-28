// Screen 18 — notifications.
import { useEffect, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTheme } from '@/theme/ThemeProvider';
import { Avatar, Body, Button, Card, Empty, Header, Loading, Row, Screen } from '@/components/ui';
import { rpc, supabase } from '@/lib/supabase';
import { useFriendRequests, useRefreshSocial } from '@/lib/api';
import { notice } from '@/lib/confirm';
import { errorMessage } from '@/lib/errors';
import { useFileUrl } from '@/lib/files';
import { timeAgo } from '@/lib/format';
import { levelName } from '@/lib/config';

type N = { id: number; type: string; actor_id: string | null; entity_id: string | null; payload: any; created_at: string; read_at: string | null;
  actor: { first_name: string; last_name: string; photo_path: string | null } | null };

function describe(n: N): { text: string; href?: Href } {
  const who = n.actor ? `${n.actor.first_name} ${n.actor.last_name.charAt(0)}.` : 'Someone';
  switch (n.type) {
    case 'friend_request': return { text: `${who} sent you a friend request`, href: `/member/${n.actor_id}` };
    case 'friend_accepted': return { text: `${who} accepted your friend request`, href: `/member/${n.actor_id}` };
    case 'vouch_request': return { text: 'Someone is waiting for you to confirm them', href: '/friends' };
    case 'approved': return { text: 'Your request was approved. Welcome.' };
    case 'rejected': return { text: 'Your request was not approved this time.' };
    case 'like': return { text: `${who} liked your post`, href: '/profile' };
    case 'comment': return { text: `${who} commented on your post`, href: '/profile' };
    case 'points': return { text: `You earned ${n.payload?.points} points at ${n.payload?.place_name}`, href: n.entity_id ? `/place/${n.entity_id}` : undefined };
    case 'level_up': return { text: `You are now ${levelName(n.payload?.level) === 'Insider' ? 'an Insider' : `a ${levelName(n.payload?.level)}`}`, href: '/profile' };
    case 'weekly_plan': return { text: `This week's plan for ${n.payload?.city_name ?? 'your city'} is out`, href: '/weekend' };
    case 'midnight_reminder': return { text: 'After Midnight is open. Out tonight?', href: '/midnight' };
    case 'screenshot': return { text: `${who} took a screenshot of your After Midnight post`, href: '/midnight' };
    case 'key_redeemed': return { text: `${who} joined with your Key`, href: n.actor_id ? `/member/${n.actor_id}` : undefined };
    case 'report': return { text: 'A new report needs your review', href: '/admin/reports' };
    case 'application_needs_founder': return { text: 'An application needs your decision', href: '/admin/applications' };
    case 'test': return { text: 'Test notification: pushes are working' };
    default: return { text: 'Update' };
  }
}

function Item({ n, last, pending, busy, onAccept }: {
  n: N; last: boolean; pending?: boolean; busy?: boolean; onAccept?: (id: string) => void;
}) {
  const { c } = useTheme();
  const uri = useFileUrl('avatars', n.actor?.photo_path);
  const d = describe(n);
  const body = (
    <View style={{ flex: 1 }}>
      <Body>{d.text}</Body>
      <Body small muted>{timeAgo(n.created_at)}</Body>
    </View>
  );
  // Accept is offered only while the request is still waiting. Older requests read like any other update.
  if (pending && n.actor_id && onAccept) {
    return (
      <Card outlined style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Avatar uri={uri} first={n.actor?.first_name} last={n.actor?.last_name} size={32} />
        {body}
        <Button kind="smallFilled" label="Accept" busy={busy} onPress={() => onAccept(n.actor_id!)} />
      </Card>
    );
  }
  return (
    <Row last={last} onPress={d.href ? () => router.push(d.href!) : undefined}>
      {!n.read_at ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.accent }} /> : <View style={{ width: 6 }} />}
      {body}
    </Row>
  );
}

export default function Notifications() {
  const qc = useQueryClient();
  const { c } = useTheme();
  const refreshSocial = useRefreshSocial();
  const requests = useFriendRequests();
  const [accepting, setAccepting] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ['notifications', 'full'],
    queryFn: async () => {
      const { data, error } = await supabase.from('notifications')
        .select('*, actor:profiles!notifications_actor_id_fkey(first_name, last_name, photo_path)')
        .order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      return data as unknown as N[];
    },
  });
  useEffect(() => {
    rpc('mark_notifications_read').then(() => qc.invalidateQueries({ queryKey: ['notifications'] })).catch(() => {});
  }, [qc]);

  async function accept(id: string) {
    if (accepting) return;
    setAccepting(id);
    try {
      await rpc('respond_friend_request', { p_user_id: id, p_accept: true });
      await Promise.all([refreshSocial(), qc.invalidateQueries({ queryKey: ['notifications'] })]);
    } catch (e) {
      notice(errorMessage(e));
      // It may have been withdrawn or answered elsewhere: show the current requests.
      await qc.invalidateQueries({ queryKey: ['friend-requests'] });
    } finally {
      setAccepting(null);
    }
  }

  const items = q.data ?? [];
  // Requests still waiting for an answer, newest notification per person. Everything else is listed below.
  const waiting = new Set((requests.data ?? []).map((p) => p.id));
  const seen = new Set<string>();
  const pendingRequests = items.filter((n) => n.type === 'friend_request' && n.actor_id && waiting.has(n.actor_id)
    && (seen.has(n.actor_id) ? false : (seen.add(n.actor_id), true)));
  const shown = new Set(pendingRequests.map((n) => n.id));
  const rest = items.filter((n) => !shown.has(n.id));
  return (
    <Screen refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { void Promise.all([q.refetch(), requests.refetch()]); }} tintColor={c.muted} />}>
      <Header back="Back to feed" title="Notifications" />
      {q.isPending || requests.isPending ? <Loading /> : items.length === 0 ? <Empty>Nothing yet.</Empty> : null}
      {requests.isPending ? null : (
        <>
          {pendingRequests.map((n) => <Item key={n.id} n={n} last pending busy={accepting === n.actor_id} onAccept={accept} />)}
          <View>{rest.map((n, i) => <Item key={n.id} n={n} last={i === rest.length - 1} />)}</View>
        </>
      )}
    </Screen>
  );
}
