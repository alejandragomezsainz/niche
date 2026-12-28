// Publish a city's weekly plan. It is pushed on Thursday at 09:00 in that city (or at once if later).
import { useState } from 'react';
import { View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Body, Button, Card, ErrorText, Eyebrow, Field, Header, Row, Screen } from '@/components/ui';
import { Picker } from '@/components/Picker';
import { useCitySearch } from '@/lib/reference';
import { rpc, supabase } from '@/lib/supabase';
import { errorMessage } from '@/lib/errors';
import { notice } from '@/lib/confirm';

function monday(offsetWeeks: number) {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + offsetWeeks * 7);
  return d.toISOString().slice(0, 10);
}

export default function Plans() {
  const qc = useQueryClient();
  const search = useCitySearch();
  const [city, setCity] = useState<{ id: number; name: string } | null>(null);
  const [week, setWeek] = useState(0);
  const [restaurant, setRestaurant] = useState<string | null>(null);
  const [club, setClub] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [dinnerTime, setDinnerTime] = useState('21:30');
  const [clubTime, setClubTime] = useState('');
  const [error, setError] = useState('');
  const places = useQuery({
    queryKey: ['admin', 'places', city?.id],
    enabled: !!city,
    queryFn: async () => (await supabase.from('places').select('id, name, kind').eq('city_id', city!.id).eq('active', true).order('name')).data ?? [],
  });
  const plans = useQuery({
    queryKey: ['admin', 'plans'],
    queryFn: async () => (await supabase.from('weekly_plans').select('id, week_start, published_at, push_sent_at, city:cities(name), restaurant:places!weekly_plans_restaurant_place_id_fkey(name), club:places!weekly_plans_club_place_id_fkey(name)')
      .order('week_start', { ascending: false }).limit(30)).data ?? [],
  });

  async function publish() {
    setError('');
    if (!city || !restaurant || !club) return setError('Choose a city, a restaurant and a club.');
    try {
      await rpc('admin_publish_plan', { p_city_id: city.id, p_week_start: monday(week), p_restaurant_place_id: restaurant, p_club_place_id: club,
        p_note: note || null, p_dinner_time: dinnerTime.trim() || null, p_club_time: clubTime.trim() || null });
      await qc.invalidateQueries({ queryKey: ['admin', 'plans'] });
      notice('Published', `Members in ${city.name} get it on Thursday at 09:00 their time, or straight away if that has passed.`);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const options = (places.data ?? []) as any[];
  return (
    <Screen>
      <Header back="Back to admin" eyebrow="The Weekend" title="Weekly plans" />
      <Card>
        <Picker label="City" placeholder={city?.name ?? 'Choose a city'} value={city?.id ?? null} onSearch={search.setQuery}
          options={search.results.map((c) => ({ value: c.id, label: c.name, sub: c.country }))}
          onChange={(v, o) => { setCity(v ? { id: v, name: o!.label } : null); setRestaurant(null); setClub(null); }} />
        <Eyebrow>Week starting</Eyebrow>
        <Row><Body style={{ flex: 1 }}>{monday(week)}</Body>
          <Button kind="small" label="This week" onPress={() => setWeek(0)} /><Button kind="small" label="Next week" onPress={() => setWeek(1)} /></Row>
        <Picker label="Dinner (restaurant)" placeholder="Choose" value={restaurant} onChange={setRestaurant}
          options={options.filter((p) => p.kind === 'restaurant').map((p) => ({ value: p.id, label: p.name }))} />
        <Picker label="Club" placeholder="Choose" value={club} onChange={setClub} options={options.map((p) => ({ value: p.id, label: p.name }))} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Field label="Dinner time" placeholder="21:30" value={dinnerTime} onChangeText={setDinnerTime} maxLength={5} /></View>
          <View style={{ flex: 1 }}><Field label="Club time" placeholder="Optional" value={clubTime} onChangeText={setClubTime} maxLength={5} /></View>
        </View>
        <Field placeholder="Short note (optional)" value={note} onChangeText={setNote} maxLength={200} />
        <ErrorText>{error}</ErrorText>
        <Button label="Publish plan" onPress={publish} />
        {city && options.length === 0 ? <Body small muted>Add places in this city first.</Body> : null}
      </Card>
      {(plans.data ?? []).map((p: any) => (
        <Row key={p.id}>
          <Body style={{ flex: 1 }}>{`${p.city?.name} · ${p.week_start}`}</Body>
          <Body small muted>{p.push_sent_at ? 'Sent' : 'Scheduled'}</Body>
        </Row>
      ))}
    </Screen>
  );
}
