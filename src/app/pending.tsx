// Screen 9 — request sent ("Almost in"). Also shown, with different words, if a request was
// withdrawn or declined, or a membership is suspended. From here an applicant can apply again,
// use a Key, sign out or delete their account; nothing else in the app is reachable.
import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Body, Button, Card, ErrorText, Eyebrow, Field, Header, Row, Screen, Strong } from '@/components/ui';
import { supabase, rpc } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { cfg } from '@/lib/config';
import { errorMessage } from '@/lib/errors';
import { years } from '@/lib/format';
import { confirm } from '@/lib/confirm';
import { registerPush } from '@/lib/push';

type Application = { id: string; route: 'school' | 'university' | 'key'; status: string; year_from: number; year_to: number;
  professor_name: string | null; created_at: string };

const applyAgain = () => router.push('/(auth)');
const openKey = () => router.push('/key');

export default function Pending() {
  const { me, signOut, refresh } = useSession();
  const status = me?.status;
  const [name, setName] = useState('');
  const [sent, setSent] = useState(0);
  const [error, setError] = useState('');
  const [withdrawError, setWithdrawError] = useState('');
  const [now, setNow] = useState(() => Date.now()); // for "apply again from": updated on return to the app
  const { data: app } = useQuery({
    queryKey: ['my-application', me?.id],
    queryFn: async () => {
      const { data, error: e } = await supabase.from('applications').select('id, route, status, year_from, year_to, professor_name, created_at')
        .order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (e) throw e;
      return data as Application | null;
    },
    // Checks every 30 seconds while a request waits for an answer (or could not be read yet).
    refetchInterval: (q) => (status === 'pending' && (q.state.data === undefined || q.state.data?.status === 'pending') ? 30_000 : false),
  });

  // Ask for notifications here, so the approval reaches the phone even with the app closed.
  useEffect(() => {
    if (status === 'pending') registerPush().catch(() => false);
  }, [status]);

  // Once the request is decided, reload the profile: an approved member moves on to setup by itself.
  const appStatus = app?.status;
  useEffect(() => {
    if (status === 'pending' && appStatus && appStatus !== 'pending') refresh();
  }, [status, appStatus, refresh]);

  // Coming back to the app (for example from the approval notification) checks again straight away.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      setNow(Date.now());
      refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const deleteLink = <Button kind="link" label="Delete my account and data" onPress={() => router.push('/delete-account')} />;

  if (status === 'suspended') {
    return (
      <Screen>
        <Header eyebrow="Membership paused" title="Your account is suspended" />
        <Body muted>{`If you think this is a mistake, write to ${cfg.SUPPORT_EMAIL}.`}</Body>
        <Button kind="outline" label="Sign out" onPress={signOut} />
        {deleteLink}
      </Screen>
    );
  }

  if (me && status === 'rejected') {
    const again = new Date(new Date(me.status_changed_at).getTime() + cfg.REAPPLY_AFTER_DAYS * 86400000);
    const canApply = now >= again.getTime();
    return (
      <Screen>
        <Header eyebrow="Request closed" title="Not this time" />
        <Body muted>
          {canApply
            ? 'Your request was not approved. You can apply again now.'
            : `Your request was not approved. You can apply again from ${again.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}.`}
        </Body>
        {canApply ? <Button label="Apply again" onPress={applyAgain} /> : null}
        <Button kind="outline" label="Sign out" onPress={signOut} />
        {canApply ? <Button kind="link" label="I was sent a Key" onPress={openKey} /> : null}
        {deleteLink}
      </Screen>
    );
  }

  // Still an applicant, but the last request was withdrawn: nothing is waiting for an answer.
  if (app !== undefined && (app === null || app.status === 'withdrawn')) {
    return (
      <Screen footer={<Button kind="outline" label="Sign out" onPress={signOut} />}>
        <Header eyebrow="Request withdrawn" title="Nothing pending" />
        <Body muted>You withdrew your request. You can send a new one whenever you like, or use a Key if a member sent you one.</Body>
        <Button label="Apply again" onPress={applyAgain} />
        <Button kind="link" label="I was sent a Key" onPress={openKey} />
        {deleteLink}
      </Screen>
    );
  }

  const university = app?.route === 'university';
  async function ask() {
    setError('');
    if (name.trim().length < 3) return setError('Please enter their first and last name.');
    try {
      await rpc('ask_member_directly', { p_name: name.trim() });
      setSent((n) => n + 1);
      setName('');
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function withdraw() {
    setWithdrawError('');
    const ok = await confirm('Withdraw your request?',
      'Members will no longer be asked about it. You can send a new request at any time.', 'Withdraw', true);
    if (!ok) return;
    try {
      await rpc('withdraw_application');
      await refresh();
    } catch (e) {
      setWithdrawError(errorMessage(e));
    }
  }

  return (
    <Screen footer={<Button kind="outline" label="Sign out" onPress={signOut} />}>
      <Header eyebrow="Request sent" title="Almost in" />
      <Body muted>
        {university
          ? `Members from your university have been asked to accept you. ${cfg.UNIVERSITY_ACCEPTANCES_REQUIRED} need to. You'll get a notification as soon as it happens.`
          : "Members from your school have been asked to vouch for you. You only need one, and you'll get a notification as soon as it happens."}
      </Body>
      <Card>
        <Row><View style={{ flex: 1 }}><Body>{university ? 'University and years attended' : 'School and years attended'}</Body>
          {app ? <Body small muted>{years(app.year_from, app.year_to)}</Body> : null}</View><Strong>Received</Strong></Row>
        {!university ? <Row><Body style={{ flex: 1 }}>One professor</Body><Strong>Received</Strong></Row> : null}
        <Row last><Body style={{ flex: 1 }}>{university ? `Accepted by ${cfg.UNIVERSITY_ACCEPTANCES_REQUIRED} members` : 'Vouched for by a member'}</Body>
          <Strong>Waiting</Strong></Row>
      </Card>
      {!university ? (
        <Card outlined>
          <Eyebrow>Know a member? Ask them directly</Eyebrow>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <View style={{ flex: 1 }}><Field placeholder="Member's name" value={name} onChangeText={setName} /></View>
            <Button kind="smallFilled" label="Send" onPress={ask} disabled={sent >= cfg.ASK_MEMBER_MAX_NAMES} />
          </View>
          {sent > 0 ? <Body small muted>Sent. If they are a member from your school, they will see your request.</Body> : null}
          <ErrorText>{error}</ErrorText>
        </Card>
      ) : null}
      <Body small muted>
        {university
          ? 'Your answers are only shown to the members who decide. Anyone who declines is never revealed to you.'
          : `Joining through your university instead? ${cfg.UNIVERSITY_ACCEPTANCES_REQUIRED} members from it each have to accept you.`}
      </Body>
      <Button kind="link" label="Check again" onPress={async () => { await refresh(); }} />
      <Button kind="link" label="I was sent a Key" onPress={openKey} />
      <Button kind="link" label="Withdraw my request" onPress={withdraw} />
      <ErrorText>{withdrawError}</ErrorText>
      {deleteLink}
    </Screen>
  );
}
