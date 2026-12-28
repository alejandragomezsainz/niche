// The Weekend (design update, section 4): this week's pick for your city in big lettering, two
// cards to say you're in, then The Season · The Guest List · The Table.
import { useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { fonts, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { AppHeader, Body, Card, Empty, Eyebrow, PillRow, Row, Screen, Strong, Title } from '@/components/ui';
import { useCurrentPlan, useDestinations, useMyCity } from '@/lib/api';
import { cfg } from '@/lib/config';
import { rpc } from '@/lib/supabase';
import { notice } from '@/lib/confirm';
import { errorMessage } from '@/lib/errors';

function InPill({ on, onPress, label }: { on: boolean; onPress: () => void; label: string }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={label}
      style={{ borderRadius: radius.pill, paddingHorizontal: 18, paddingVertical: 8, borderWidth: 1,
        borderColor: on ? c.fill : c.line2, backgroundColor: on ? c.fill : 'transparent' }}>
      <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color: on ? c.onfill : c.text }}>{on ? "I'm in" : 'Join'}</Text>
    </Pressable>
  );
}

function PlanCard({ when, place, count, on, onToggle, onOpen }: {
  when: string; place: string; count: number; on: boolean; onToggle: () => void; onOpen: () => void;
}) {
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Pressable onPress={onOpen} style={{ flex: 1, gap: 3 }} accessibilityRole="link">
        <Eyebrow>{when}</Eyebrow>
        <Title size={22}>{place}</Title>
        <Body small muted>{count === 1 ? '1 friend is in' : `${count} friends are in`}</Body>
      </Pressable>
      <InPill on={on} onPress={onToggle} label={`${on ? 'Leave' : 'Join'} ${place}`} />
    </Card>
  );
}

export default function Weekend() {
  const { c } = useTheme();
  const qc = useQueryClient();
  const plan = useCurrentPlan();
  const destinations = useDestinations();
  const city = useMyCity();
  const [section, setSection] = useState<'season' | 'guests' | 'table'>('season');
  const p = plan.data;

  async function respond(dinner: boolean, club: boolean) {
    try {
      await rpc('respond_plan', { p_plan_id: p.plan.id, p_dinner: dinner, p_club: club });
      await qc.invalidateQueries({ queryKey: ['plan'] });
    } catch (e) {
      notice(errorMessage(e));
    }
  }
  async function going(id: string, on: boolean) {
    try {
      await rpc('set_going', { p_destination_id: id, p_going: on });
      await qc.invalidateQueries({ queryKey: ['destinations'] });
    } catch (e) {
      notice(errorMessage(e));
    }
  }

  const mine = p?.my_response ?? { dinner: false, club: false };
  const friendsIn: any[] = p?.friends ?? [];
  const sent = p?.plan.push_sent_at
    ? `Sent ${new Date(p.plan.push_sent_at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false })}`
    : `Thursday ${cfg.THURSDAY_PLAN_LOCAL_TIME.replace(/^0/, '')}`;

  return (
    <Screen refreshControl={<RefreshControl refreshing={plan.isRefetching} tintColor={c.muted}
      onRefresh={() => { void Promise.all([plan.refetch(), destinations.refetch()]); }} />}>
      <AppHeader title="The" italic="Weekend" />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Eyebrow>{`Thursday pick · ${p?.plan.city_name ?? city.data?.name ?? 'Your city'}`}</Eyebrow>
        {p ? <Eyebrow muted>{sent}</Eyebrow> : null}
      </View>

      {p ? (
        <>
          <View style={{ height: 118, marginTop: 4 }} accessible accessibilityLabel={`${p.plan.dinner_label} dinner`}>
            <Text style={{ fontFamily: fonts.displayLight, fontSize: 78, lineHeight: 88, color: c.text }}>{p.plan.dinner_label}</Text>
            <Text style={{ position: 'absolute', left: 150, top: 58, fontFamily: fonts.displayItalic, fontSize: 50, lineHeight: 58, color: c.accent }}>dinner</Text>
          </View>
          <PlanCard when={[p.plan.dinner_label, p.plan.dinner_time].filter(Boolean).join(' ')} place={p.restaurant?.name}
            count={friendsIn.filter((f) => f.dinner).length} on={!!mine.dinner}
            onToggle={() => respond(!mine.dinner, !!mine.club)} onOpen={() => router.push(`/place/${p.restaurant?.id}`)} />
          <PlanCard when={['Club', p.plan.club_label, p.plan.club_time].filter(Boolean).join(' · ')} place={p.club?.name}
            count={friendsIn.filter((f) => f.club).length} on={!!mine.club}
            onToggle={() => respond(!!mine.dinner, !mine.club)} onOpen={() => router.push(`/place/${p.club?.id}`)} />
          {p.plan.note ? <Body small muted>{p.plan.note}</Body> : null}
        </>
      ) : (
        <Card>
          <Body muted>{`This week's pick arrives on Thursday at ${cfg.THURSDAY_PLAN_LOCAL_TIME.replace(/^0/, '')}. You'll get a notification.`}</Body>
        </Card>
      )}

      <PillRow value={section} onChange={setSection}
        options={[{ value: 'season', label: 'The Season' }, { value: 'guests', label: 'The Guest List' }, { value: 'table', label: 'The Table' }]} />

      {section === 'season' ? (
        (destinations.data ?? []).length === 0 ? <Empty>No destinations yet.</Empty> : (
          <View>
            {(destinations.data ?? []).map((d, i, arr) => (
              <Row key={d.id} last={i === arr.length - 1}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Title size={20}>{d.name}</Title>
                  <Body small muted>{[d.category ? d.category.charAt(0).toUpperCase() + d.category.slice(1) : null, `${d.going_count} going`, d.friends_going.length ? d.friends_going.map((f: any) => f.first_name).join(', ') : null].filter(Boolean).join(' · ')}</Body>
                </View>
                <InPill on={d.i_am_going} onPress={() => going(d.id, !d.i_am_going)} label={`${d.i_am_going ? 'Not going to' : 'Going to'} ${d.name}`} />
              </Row>
            ))}
            <Body small muted style={{ marginTop: 8 }}>{"Only your friends see that you're going."}</Body>
          </View>
        )
      ) : section === 'guests' ? (
        friendsIn.length === 0 ? <Empty>No friends are in yet this week.</Empty> : (
          <View>
            {friendsIn.map((f, i) => (
              <Row key={f.id} last={i === friendsIn.length - 1} onPress={() => router.push(`/member/${f.id}`)}>
                <Strong style={{ flex: 1 }}>{`${f.first_name} ${f.last_name}`}</Strong>
                <Body small muted>{[f.dinner && 'Dinner', f.club && 'Club'].filter(Boolean).join(' · ')}</Body>
              </Row>
            ))}
          </View>
        )
      ) : p ? (
        <View>
          <Row onPress={() => router.push(`/place/${p.restaurant?.id}`)}>
            <View style={{ flex: 1 }}><Eyebrow muted>Dinner</Eyebrow><Title size={20}>{p.restaurant?.name}</Title>
              {p.restaurant?.address ? <Body small muted>{p.restaurant.address}</Body> : null}</View>
          </Row>
          <Row last onPress={() => router.push(`/place/${p.club?.id}`)}>
            <View style={{ flex: 1 }}><Eyebrow muted>Club</Eyebrow><Title size={20}>{p.club?.name}</Title>
              {p.club?.address ? <Body small muted>{p.club.address}</Body> : null}</View>
          </Row>
        </View>
      ) : <Empty>The table is set on Thursday.</Empty>}
    </Screen>
  );
}
