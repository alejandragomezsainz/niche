import { View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Avatar, Body, Button, Card, Empty, Eyebrow, Header, Screen, Strong } from '@/components/ui';
import { rpc } from '@/lib/supabase';
import { useFileUrl } from '@/lib/files';
import { confirm, notice } from '@/lib/confirm';
import { errorMessage } from '@/lib/errors';
import { timeAgo, years } from '@/lib/format';

function AppCard({ a, onDone }: { a: any; onDone: () => void }) {
  const photo = useFileUrl('avatars', a.photo_path);
  async function decide(approve: boolean) {
    if (!approve && !(await confirm('Reject this request?', `${a.first_name} can apply again after 90 days.`, 'Reject', true))) return;
    try { await rpc('admin_decide_application', { p_application_id: a.id, p_approve: approve }); onDone(); } catch (e) { notice(errorMessage(e)); }
  }
  return (
    <Card>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Avatar uri={photo} first={a.first_name} last={a.last_name} size={40} />
        <View style={{ flex: 1 }}>
          <Strong>{`${a.first_name} ${a.last_name}${a.account_kind !== 'real' ? ` (${a.account_kind} account)` : ''}`}</Strong>
          <Body small muted>{`${a.route} route · ${timeAgo(a.created_at)}`}</Body>
        </View>
      </View>
      <Body small>{`${a.institution_name ?? ''} ${years(a.year_from, a.year_to)}${a.university_name ? ` · ${a.university_name}` : ''}`}</Body>
      {a.professor_name ? <Body small muted>{`Professor named: ${a.professor_name}`}</Body> : null}
      <Body small muted>{`Sent to ${a.recipients} members${a.vouches.length ? ` · ${a.vouches.filter((v: any) => v.decision === 'vouch').length} accepted, ${a.vouches.filter((v: any) => v.decision === 'decline').length} declined` : ''}`}</Body>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button kind="smallFilled" label="Approve" onPress={() => decide(true)} style={{ flex: 1, alignSelf: 'auto' }} />
        <Button kind="small" label="Reject" onPress={() => decide(false)} style={{ flex: 1, alignSelf: 'auto' }} />
      </View>
    </Card>
  );
}

export default function Applications() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'applications'], queryFn: () => rpc<any[]>('admin_applications', { p_status: 'pending' }) });
  return (
    <Screen>
      <Header back="Back to admin" eyebrow="Approval queue" title="Applications" />
      <Eyebrow>{`${q.data?.length ?? 0} pending`}</Eyebrow>
      {(q.data ?? []).length === 0 ? <Empty>No pending applications.</Empty> : null}
      {(q.data ?? []).map((a) => <AppCard key={a.id} a={a} onDone={() => qc.invalidateQueries({ queryKey: ['admin'] })} />)}
    </Screen>
  );
}
