// Confirm an email address with a one-time code. The reply is the same whether or not the
// address belongs to a member, so this screen never reveals who is in Niché.
import { useState } from 'react';
import { router } from 'expo-router';
import { Body, Button, ErrorText, Field, Header, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { getDraft } from '@/lib/draft';
import { useSession } from '@/lib/session';
import { useShowPending } from '@/lib/joining';

export default function Email() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [withPassword, setWithPassword] = useState(false);
  const signin = getDraft()?.kind === 'signin';
  const { refresh } = useSession();
  const showPending = useShowPending();

  // Only the App Review account has a password (set by a script). Members never do,
  // so a wrong guess reveals nothing about who is a member.
  async function passwordSignIn() {
    setError('');
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (e) return setError('That email and password do not match.');
    const me = await refresh(); // members move on by themselves
    if (me) showPending();
    else router.dismissTo({ pathname: '/(auth)', params: { reason: 'no_membership' } });
  }

  async function send() {
    setError('');
    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return setError('Please enter a valid email address.');
    const { error: e } = await supabase.auth.signInWithOtp({ email: clean, options: { shouldCreateUser: true } });
    if (e && !/rate|seconds/i.test(e.message)) return setError('We could not send a code. Please try again.');
    if (e) return setError('Please wait a minute before asking for another code.');
    router.push({ pathname: '/code', params: { email: clean } });
  }

  return (
    <Screen>
      <Header back="Back" eyebrow={signin ? 'Sign in' : 'One more step'} title="Your email" />
      <Body muted>{signin ? 'We will email you a six-digit code. No passwords.' : 'We will email you a six-digit code to confirm it is you. Your request is sent once you enter it.'}</Body>
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email"
        keyboardType="email-address" textContentType="emailAddress" autoFocus onSubmitEditing={send} />
      {withPassword ? (
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none"
          textContentType="password" onSubmitEditing={passwordSignIn} />
      ) : null}
      <ErrorText>{error}</ErrorText>
      {withPassword ? <Button label="Sign in" onPress={passwordSignIn} /> : <Button label="Send code" onPress={send} />}
      {signin ? (
        <Button kind="link" label={withPassword ? 'Use an email code instead' : 'App Review? Sign in with a password'}
          onPress={() => { setError(''); setWithPassword(!withPassword); }} />
      ) : null}
    </Screen>
  );
}
