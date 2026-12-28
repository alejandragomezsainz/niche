// Reports: review within 24 hours (Apple guideline 1.2). Remove the content, suspend the member, or dismiss.
import { View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Body, Button, Card, Empty, Eyebrow, Header, Screen, Strong } from '@/components/ui';
import { Media } from '@/components/Media';
import { radius } from '@/theme/tokens';
import { rpc } from '@/lib/supabase';
import { confirm, notice } from '@/lib/confirm';
import { errorMessage } from '@/lib/errors';
import { timeAgo } from '@/lib/format';

export default function Reports() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'reports'], queryFn: () => rpc<any[]>('admin_reports', { p_status: 'open' }) });
  async function resolve(r: any, action: 'dismiss' | 'remove' | 'suspend') {
    if (action === 'suspend' && !(await confirm(`Suspend ${r.target_user_name}?`, 'They will lose access to everything until you reinstate them.', 'Suspend', true))) return;
    try { await rpc('admin_resolve_report', { p_report_id: r.id, p_action: action }); await qc.invalidateQueries({ queryKey: ['admin'] }); }
    catch (e) { notice(errorMessage(e)); }
  }
  // One card per reported item.
  const seen = new Set<string>();
  const items = (q.data ?? []).filter((r) => (seen.has(r.target_id) ? false : (seen.add(r.target_id), true)));
  return (
    <Screen>
      <Header back="Back to admin" eyebrow="Moderation" title="Reports" />
      {items.length === 0 ? <Empty>No open reports.</Empty> : null}
      {items.map((r) => (
        <Card key={r.id}>
          <Eyebrow>{`${r.target_type.replace('_', ' ')} · ${r.report_count} ${r.report_count === 1 ? 'report' : 'reports'} · ${timeAgo(r.created_at)}`}</Eyebrow>
          <Strong>{`About ${r.target_user_name ?? 'a former member'}: ${r.reason}`}</Strong>
          {r.details ? <Body small muted>{`"${r.details}" (from ${r.reporter_name})`}</Body> : <Body small muted>{`From ${r.reporter_name}`}</Body>}
          {r.preview?.media_path ? (
            <Media bucket={r.target_type === 'midnight_post' ? 'midnight' : 'posts'} type={r.preview.media_type} path={r.preview.media_path}
              thumb={r.preview.thumb_path} style={{ width: '100%', aspectRatio: 1, borderRadius: radius.tile, overflow: 'hidden' }} />
          ) : null}
          {r.preview?.caption || r.preview?.body ? <Body>{r.preview.caption ?? r.preview.body}</Body> : null}
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {r.target_type !== 'member' ? <Button kind="smallFilled" label="Remove content" onPress={() => resolve(r, 'remove')} /> : null}
            <Button kind="small" label="Suspend member" onPress={() => resolve(r, 'suspend')} />
            <Button kind="small" label="Dismiss" onPress={() => resolve(r, 'dismiss')} />
          </View>
        </Card>
      ))}
    </Screen>
  );
}
