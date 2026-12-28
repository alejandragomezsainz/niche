import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Body, Button, ErrorText, Field, Header, Screen } from '@/components/ui';
import { AppError, supabase } from '@/lib/supabase';
import { getDraft, setDraft } from '@/lib/draft';
import { errorCode, submitDraft, useShowPending } from '@/lib/joining';
import { errorMessage } from '@/lib/errors';
import { useSession } from '@/lib/session';
import { notice } from '@/lib/confirm';

// Refusals the next screen already explains (the pending request, the date to apply again, the app).
const SELF_EXPLAINED = ['application_pending', 'reapply_later', 'already_member'];

export default function Code() {
  const { email } = useLocalSearchParams<{ email: string }>();
  const { refresh } = useSession();
  const showPending = useShowPending();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  async function verify() {
    setError('');
    const { error: e } = await supabase.auth.verifyOtp({ email: String(email), token: code.trim(), type: 'email' });
    if (e) return setError('That code is not right, or it has expired.');
    const draft = getDraft();
    let failed = ''; // the server's reason, if the request was refused
    if (draft && draft.kind !== 'signin') {
      try {
        await submitDraft(draft);
        setDraft(null);
      } catch (err) {
        failed = errorCode(err) || 'unknown';
      }
    }
    // Load the profile of the person now signed in (not the signed-out state this screen began with).
    const me = await refresh();
    if (me) {
      // Members and approved Key holders move on by themselves; applicants see their request.
      // A refused Key would not explain itself there, so say why first.
      if (failed && !SELF_EXPLAINED.includes(failed)) notice(errorMessage(new AppError(failed)));
      showPending();
      return;
    }
    // Signed in, but no request yet: back to the form (the gate or the Key screen), with the
    // reason if the request was refused. From there it is sent without another code.
    const form = draft?.kind === 'key' ? '/key' : '/(auth)';
    const reason = failed || (draft?.kind === 'signin' ? 'no_membership' : '');
    if (router.canDismiss()) router.dismissTo({ pathname: form, params: reason ? { reason } : {} });
    else setError(errorMessage(new AppError(failed || 'unknown')));
  }

  return (
    <Screen>
      <Header back="Back" eyebrow="Check your email" title="Enter the code" />
      <Body muted>{`We sent a six-digit code to ${email}. It expires in one hour.`}</Body>
      <Field label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6}
        autoComplete="one-time-code" textContentType="oneTimeCode" autoFocus onSubmitEditing={verify} />
      <ErrorText>{error}</ErrorText>
      <Button label="Continue" onPress={verify} disabled={code.trim().length < 6} />
    </Screen>
  );
}
