import { useQuery, useQueryClient } from '@tanstack/react-query';
import { View } from 'react-native';
import { Body, Button, Empty, Header, Row, Screen } from '@/components/ui';
import { rpc } from '@/lib/supabase';

export default function Blocked() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['blocked'], queryFn: () => rpc<{ id: string; first_name: string; last_name: string }[]>('list_blocked') });
  return (
    <Screen>
      <Header back="Back to settings" title="Blocked members" />
      <Body muted small>Blocked members cannot see you anywhere, and you cannot see them. They are not told.</Body>
      {(q.data ?? []).length === 0 ? <Empty>You have not blocked anyone.</Empty> : (
        <View>
          {(q.data ?? []).map((p, i, arr) => (
            <Row key={p.id} last={i === arr.length - 1}>
              <Body style={{ flex: 1 }}>{`${p.first_name} ${p.last_name}`}</Body>
              <Button kind="small" label="Unblock" onPress={async () => {
                await rpc('unblock_member', { p_user_id: p.id });
                await qc.invalidateQueries();
              }} />
            </Row>
          ))}
        </View>
      )}
    </Screen>
  );
}
