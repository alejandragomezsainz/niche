import { useState } from 'react';
import { View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Body, Button, Field, Header, Row, Screen, Strong } from '@/components/ui';
import { rpc } from '@/lib/supabase';
import { confirm, notice } from '@/lib/confirm';
import { errorMessage } from '@/lib/errors';
import { levelName } from '@/lib/config';
import { pad4 } from '@/lib/format';

export default function Members() {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const list = useQuery({ queryKey: ['admin', 'members', q], queryFn: () => rpc<any[]>('admin_members', { p_query: q.trim() || null }) });
  async function setStatus(m: any, status: 'active' | 'suspended') {
    if (status === 'suspended' && !(await confirm(`Suspend ${m.first_name}?`, 'They lose access until you reinstate them.', 'Suspend', true))) return;
    try { await rpc('admin_set_member_status', { p_user_id: m.id, p_status: status }); await qc.invalidateQueries({ queryKey: ['admin'] }); }
    catch (e) { notice(errorMessage(e)); }
  }
  return (
    <Screen>
      <Header back="Back to admin" eyebrow="Founder" title="Members" />
      <Field placeholder="Search by name" value={q} onChangeText={setQ} />
      <View>
        {(list.data ?? []).map((m, i, arr) => (
          <Row key={m.id} last={i === arr.length - 1}>
            <View style={{ flex: 1 }}>
              <Strong>{`${m.first_name} ${m.last_name}`}</Strong>
              <Body small muted>{[m.membership_number ? `No. ${pad4(m.membership_number)}` : m.account_kind, levelName(m.level), m.status === 'suspended' ? 'Suspended' : null].filter(Boolean).join(' · ')}</Body>
            </View>
            {m.status === 'active'
              ? <Button kind="small" label="Suspend" onPress={() => setStatus(m, 'suspended')} />
              : <Button kind="smallFilled" label="Reinstate" onPress={() => setStatus(m, 'active')} />}
          </Row>
        ))}
      </View>
    </Screen>
  );
}
