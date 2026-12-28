// The founder's minimal admin view (section 8, item 8).
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Body, Button, Card, Header, Row, Screen, Title } from '@/components/ui';
import { rpc } from '@/lib/supabase';
import { notice } from '@/lib/confirm';
import { errorMessage } from '@/lib/errors';

function Tile({ n, label }: { n: number | undefined; label: string }) {
  return (
    <Card style={{ flex: 1, gap: 2 }}>
      <Title size={28}>{n ?? '–'}</Title>
      <Body small muted>{label}</Body>
    </Card>
  );
}

export default function AdminHome() {
  const apps = useQuery({ queryKey: ['admin', 'applications'], queryFn: () => rpc<any[]>('admin_applications', { p_status: 'pending' }) });
  const reports = useQuery({ queryKey: ['admin', 'reports'], queryFn: () => rpc<any[]>('admin_reports', { p_status: 'open' }) });
  const members = useQuery({ queryKey: ['admin', 'members', ''], queryFn: () => rpc<any[]>('admin_members', { p_query: null }) });
  const links: [string, string][] = [
    ['Applications', '/admin/applications'], ['Reports', '/admin/reports'], ['Niche Wish', '/admin/wish'], ['Places', '/admin/places'],
    ['Weekly plans', '/admin/plans'], ['Destinations', '/admin/destinations'], ['Members', '/admin/members'], ['Check-ins', '/admin/checkins'],
  ];
  return (
    <Screen>
      <Header back="Back to profile" eyebrow="Founder" title="Admin" />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {((n) => <Tile n={n} label={n === 1 ? 'member' : 'members'} />)(members.data?.filter((m) => m.status === 'active' && m.account_kind === 'real').length)}
        <Tile n={apps.data?.length} label="awaiting approval" />
        {((n) => <Tile n={n} label={n === 1 ? 'open report' : 'open reports'} />)(reports.data?.length)}
      </View>
      <View>
        {links.map(([label, href], i) => (
          <Row key={href} last={i === links.length - 1} onPress={() => router.push(href as any)}>
            <Body style={{ flex: 1 }}>{label}</Body><Body muted>Open</Body>
          </Row>
        ))}
      </View>
      <Button kind="outline" label="Send me a test notification" onPress={async () => {
        try { await rpc('admin_send_test_push'); notice('Sent', 'It should arrive within a minute.'); } catch (e) { notice(errorMessage(e)); }
      }} />
    </Screen>
  );
}
