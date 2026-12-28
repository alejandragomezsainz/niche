// Deleting an account removes the login, every post and file, and all personal data.
import { useState } from 'react';
import { Body, Button, ErrorText, Field, Header, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/lib/session';
import { errorMessage } from '@/lib/errors';
import { unregisterPush } from '@/lib/push';

export default function DeleteAccount() {
  // Also reachable before approval (pending, declined or suspended accounts): App Store 5.1.1(v).
  const { signOut, stage, me } = useSession();
  const member = me?.status === 'active' || me?.status === 'suspended';
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');

  async function remove() {
    setError('');
    await unregisterPush().catch(() => {});
    const { data, error: e } = await supabase.functions.invoke('delete-account', { body: { confirm: typed.trim() } });
    if (e || !data?.deleted) {
      let code = 'unknown';
      try { code = (await (e as any)?.context?.json())?.code ?? code; } catch { /* keep unknown */ }
      return setError(errorMessage({ code }));
    }
    await signOut();
  }

  return (
    <Screen>
      <Header back={stage === 'active' ? 'Back to settings' : 'Back'} eyebrow="Permanent" title="Delete account" />
      {member ? (
        <>
          <Body>This deletes your login, profile, posts, photos and videos, comments, likes, check-ins, points and friendships. It cannot be undone.</Body>
          <Body muted small>Your membership number is not reused. Vouches you gave stay counted, without your name. Reports you made stay with the founder, without your name.</Body>
        </>
      ) : (
        <Body>This deletes your login, your request and everything you told us when you applied. It cannot be undone.</Body>
      )}
      <Field label="Type DELETE to confirm" value={typed} onChangeText={setTyped} autoCapitalize="characters" autoCorrect={false} />
      <ErrorText>{error}</ErrorText>
      <Button label="Delete my account" onPress={remove} disabled={typed.trim() !== 'DELETE'} />
    </Screen>
  );
}
