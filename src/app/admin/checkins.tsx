// Recent check-ins, to spot fraud. Reversing takes the points back (the only way a level can drop).
import { View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Body, Button, Empty, Header, Row, Screen, Strong } from '@/components/ui';
import { rpc } from '@/lib/supabase';
import { confirm, notice } from '@/lib/confirm';
import { errorMessage } from '@/lib/errors';
import { timeAgo } from '@/lib/format';

export default function CheckIns() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'checkins'], queryFn: () => rpc<any[]>('admin_check_ins', { p_user_id: null }) });
  return (
    <Screen>
      <Header back="Back to admin" eyebrow="Points" title="Check-ins" />
      {(q.data ?? []).length === 0 ? <Empty>No check-ins yet.</Empty> : null}
      <View>
        {(q.data ?? []).map((c, i, arr) => (
          <Row key={c.check_in_id} last={i === arr.length - 1}>
            <View style={{ flex: 1 }}>
              <Strong>{c.member_name}</Strong>
              <Body small muted>{`${c.place_name}, ${c.city_name} · ${c.distance_m} m away · ${c.points_awarded} pts · ${timeAgo(c.created_at)}`}</Body>
            </View>
            {c.reversed_at ? <Body small muted>Reversed</Body> : (
              <Button kind="small" label="Reverse" onPress={async () => {
                if (!(await confirm('Reverse this check-in?', 'Its points are taken back and the level recalculated.', 'Reverse', true))) return;
                try { await rpc('admin_reverse_check_in', { p_check_in_id: c.check_in_id }); await qc.invalidateQueries({ queryKey: ['admin', 'checkins'] }); }
                catch (e) { notice(errorMessage(e)); }
              }} />
            )}
          </Row>
        ))}
      </View>
    </Screen>
  );
}
