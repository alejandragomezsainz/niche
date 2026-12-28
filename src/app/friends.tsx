// Screen 10 — friends: applicants to confirm, friend requests, search, your friends.
import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Avatar, Body, Button, Card, Empty, Eyebrow, Field, Header, Row, Screen, Strong } from '@/components/ui';
import { useFriendRequests, useFriends, useRefreshSocial, useVouchRequests, type Person } from '@/lib/api';
import { useFileUrl } from '@/lib/files';
import { rpc } from '@/lib/supabase';
import { notice } from '@/lib/confirm';
import { errorMessage } from '@/lib/errors';
import { years } from '@/lib/format';
import { cfg, levelName } from '@/lib/config';

function PersonRow({ p, right, last }: { p: Person; right?: React.ReactNode; last?: boolean }) {
  const uri = useFileUrl('avatars', p.photo_path);
  return (
    <Row last={last} onPress={() => router.push(`/member/${p.id}`)}>
      <Avatar uri={uri} first={p.first_name} last={p.last_name} size={34} />
      <View style={{ flex: 1 }}>
        <Strong>{`${p.first_name} ${p.last_name}`}</Strong>
        {p.level ? <Body small muted>{levelName(p.level)}</Body> : null}
      </View>
      {right}
    </Row>
  );
}

export function VouchCard({ v }: { v: any }) {
  const qc = useQueryClient();
  const photo = useFileUrl('avatars', v.photo_path);
  async function answer(decision: 'vouch' | 'decline') {
    try {
      const r = await rpc<string>('respond_to_application', { p_application_id: v.application_id, p_decision: decision });
      await qc.invalidateQueries({ queryKey: ['vouch-requests'] });
      if (decision === 'vouch') notice(r === 'approved' ? `${v.first_name} is in` : 'Thank you', r === 'approved'
        ? 'They have been told and can now set up their profile.'
        : `Your acceptance is counted. ${cfg.UNIVERSITY_ACCEPTANCES_REQUIRED} are needed.`);
    } catch (e) {
      notice(errorMessage(e));
    }
  }
  const where = v.route === 'school' ? v.institution_name : v.institution_name;
  return (
    <Card outlined>
      <Eyebrow>{v.route === 'university' ? 'Accept a university applicant' : 'Confirm a new member'}</Eyebrow>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Avatar uri={photo} first={v.first_name} last={v.last_name} size={40} />
        <Body style={{ flex: 1 }}>
          {`${v.first_name} ${v.last_name} says they were at ${where}, ${years(v.year_from, v.year_to)}.`}
          {v.professor_name ? ` Professor named: ${v.professor_name}.` : ''}
          {v.university_name ? ` University: ${v.university_name}.` : ''}
          {' Do you know them?'}
        </Body>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button kind="smallFilled" label="Confirm" onPress={() => answer('vouch')} style={{ flex: 1, alignSelf: 'auto' }} />
        <Button kind="small" label="I don't know them" onPress={() => answer('decline')} style={{ flex: 1, alignSelf: 'auto' }} />
      </View>
      <Body small muted>They are never told who declined.</Body>
    </Card>
  );
}

export default function Friends() {
  const refreshSocial = useRefreshSocial();
  const [q, setQ] = useState('');
  const friends = useFriends();
  const requests = useFriendRequests();
  const vouches = useVouchRequests();
  const search = useQuery({
    queryKey: ['search', q],
    enabled: q.trim().length >= 2,
    queryFn: () => rpc<Person[]>('search_members', { p_query: q.trim() }),
  });

  // Every friendship change refreshes what friends can see (posts, map, plans, search) as well as the lists here.
  async function act(fn: string, args: Record<string, unknown>) {
    try {
      await rpc(fn, args);
    } catch (e) {
      notice(errorMessage(e));
    }
    await refreshSocial();
  }

  const statusButton = (p: Person) => {
    switch (p.friend_status) {
      case 'friends': return <Button kind="small" label="Friends" onPress={() => router.push(`/member/${p.id}`)} />;
      case 'requested': return <Button kind="small" label="Requested" onPress={() => act('remove_friend', { p_user_id: p.id })} />;
      case 'incoming': return <Button kind="smallFilled" label="Accept" onPress={() => act('respond_friend_request', { p_user_id: p.id, p_accept: true })} />;
      default: return <Button kind="smallFilled" label="Add friend" onPress={() => act('send_friend_request', { p_user_id: p.id })} />;
    }
  };

  return (
    <Screen>
      <Header back="Back to profile" title="Friends" />
      {(vouches.data ?? []).map((v) => <VouchCard key={v.application_id} v={v} />)}
      {(requests.data ?? []).length ? (
        <View>
          <Eyebrow>Friend requests</Eyebrow>
          {(requests.data ?? []).map((p, i, arr) => (
            <PersonRow key={p.id} p={p} last={i === arr.length - 1} right={
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Button kind="smallFilled" label="Accept" onPress={() => act('respond_friend_request', { p_user_id: p.id, p_accept: true })} />
                <Button kind="small" label="Decline" onPress={() => act('respond_friend_request', { p_user_id: p.id, p_accept: false })} />
              </View>
            } />
          ))}
        </View>
      ) : null}
      <Field placeholder="Find members by name" value={q} onChangeText={setQ} autoCorrect={false} />
      {q.trim().length >= 2 ? (
        <View>
          {(search.data ?? []).map((p, i, arr) => <PersonRow key={p.id} p={p} last={i === arr.length - 1} right={statusButton(p)} />)}
          {search.data && search.data.length === 0 ? <Empty>No members found.</Empty> : null}
        </View>
      ) : (
        <View>
          <Eyebrow>{`Your friends · ${friends.data?.length ?? 0}`}</Eyebrow>
          {(friends.data ?? []).map((p, i, arr) => <PersonRow key={p.id} p={p} last={i === arr.length - 1} />)}
          {friends.data && friends.data.length === 0 ? <Empty>Search for members you know.</Empty> : null}
        </View>
      )}
    </Screen>
  );
}
