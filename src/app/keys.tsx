// Send a Key: a single-use invitation that skips the request.
import { Share, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Body, Button, Card, Empty, Eyebrow, Header, Row, Screen, Strong, Title } from '@/components/ui';
import { rpc, supabase } from '@/lib/supabase';
import { notice } from '@/lib/confirm';
import { errorMessage } from '@/lib/errors';
import { cfg } from '@/lib/config';
import { useProgress } from '@/lib/api';

type Key = { id: string; code: string; expires_at: string; redeemed_at: string | null; cancelled_at: string | null };

export default function Keys() {
  const qc = useQueryClient();
  const progress = useProgress();
  const q = useQuery({
    queryKey: ['keys'],
    queryFn: async () => {
      const { data } = await supabase.from('invite_keys').select('id, code, expires_at, redeemed_at, cancelled_at')
        .is('cancelled_at', null).order('created_at', { ascending: false });
      return (data ?? []) as Key[];
    },
  });
  const left = progress.data?.keys_remaining ?? 0;

  async function share(code: string) {
    await Share.share({ message: `You're invited to ${cfg.APP_NAME}. Download the app, tap "I was sent a Key" and enter: ${code}` });
  }

  async function create() {
    try {
      const [k] = await rpc<{ id: string; code: string }[]>('create_key');
      await Promise.all([q.refetch(), progress.refetch()]);
      await share(k.code);
    } catch (e) {
      notice(errorMessage(e));
    }
  }

  return (
    <Screen>
      <Header back="Back to profile" eyebrow="Invitations" title="Keys" />
      <Card>
        <Title size={26}>{`${left} ${left === 1 ? 'Key' : 'Keys'} left`}</Title>
        <Body small muted>{`Each Key lets one person skip the request. It works once and expires after ${cfg.KEY_VALID_DAYS} days. You receive more as your level rises.`}</Body>
        <Button label="Send a Key" onPress={create} disabled={left < 1} />
      </Card>
      <Eyebrow>Your Keys</Eyebrow>
      {(q.data ?? []).length === 0 ? <Empty>No Keys sent yet.</Empty> : (
        <View>
          {(q.data ?? []).map((k, i, arr) => {
            const expired = new Date(k.expires_at) < new Date();
            return (
              <Row key={k.id} last={i === arr.length - 1}>
                <View style={{ flex: 1 }}>
                  <Strong>{k.code}</Strong>
                  <Body small muted>{k.redeemed_at ? 'Used' : expired ? 'Expired' : `Valid until ${new Date(k.expires_at).toLocaleDateString()}`}</Body>
                </View>
                {!k.redeemed_at && !expired ? (
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <Button kind="small" label="Share" onPress={() => share(k.code)} />
                    <Button kind="small" label="Cancel" onPress={async () => { await rpc('cancel_key', { p_key_id: k.id }); await Promise.all([q.refetch(), qc.invalidateQueries({ queryKey: ['progress'] })]); }} />
                  </View>
                ) : null}
              </Row>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
