// Add and edit places (venues and restaurants) with their points value and position.
import { useState } from 'react';
import { View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Body, Button, Card, ErrorText, Eyebrow, Field, Header, Row, Screen, Segmented, SwitchRow } from '@/components/ui';
import { Picker } from '@/components/Picker';
import { useCitySearch } from '@/lib/reference';
import { rpc, supabase } from '@/lib/supabase';
import { errorMessage } from '@/lib/errors';

type Form = { id: string | null; name: string; city_id: number | null; city_name: string; kind: 'venue' | 'restaurant';
  lat: string; lng: string; address: string; points: string; radius: string; active: boolean; review_only: boolean };
const blank: Form = { id: null, name: '', city_id: null, city_name: '', kind: 'venue', lat: '', lng: '', address: '', points: '', radius: '', active: true, review_only: false };

export default function Places() {
  const qc = useQueryClient();
  const search = useCitySearch();
  const [f, setF] = useState<Form>(blank);
  const [error, setError] = useState('');
  const q = useQuery({
    queryKey: ['admin', 'places'],
    queryFn: async () => (await supabase.from('places').select('*, city:cities(name)').order('name')).data ?? [],
  });

  async function save() {
    setError('');
    const lat = Number(f.lat.replace(',', '.')), lng = Number(f.lng.replace(',', '.'));
    if (!f.name.trim() || !f.city_id || Number.isNaN(lat) || Number.isNaN(lng) || !f.lat || !f.lng) return setError('Name, city, latitude and longitude are needed.');
    try {
      await rpc('admin_upsert_place', {
        p_id: f.id, p_name: f.name, p_city_id: f.city_id, p_kind: f.kind, p_lat: lat, p_lng: lng, p_address: f.address || null,
        p_points_value: f.points ? Number(f.points) : null, p_radius_m: f.radius ? Number(f.radius) : null,
        p_active: f.active, p_review_only: f.review_only,
      });
      setF(blank);
      await qc.invalidateQueries();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <Screen>
      <Header back="Back to admin" eyebrow="Map" title="Places" />
      <Card>
        <Eyebrow>{f.id ? 'Edit place' : 'Add a place'}</Eyebrow>
        <Field placeholder="Name" value={f.name} onChangeText={(t) => setF({ ...f, name: t })} />
        <Picker placeholder={f.city_name || 'City'} value={f.city_id} onSearch={search.setQuery}
          options={search.results.map((c) => ({ value: c.id, label: c.name, sub: c.country }))}
          onChange={(v, o) => setF({ ...f, city_id: v, city_name: o?.label ?? '' })} />
        <Segmented value={f.kind} onChange={(v) => setF({ ...f, kind: v })} options={[{ value: 'venue', label: 'Venue or club' }, { value: 'restaurant', label: 'Restaurant' }]} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Field placeholder="Latitude" value={f.lat} onChangeText={(t) => setF({ ...f, lat: t })} keyboardType="numbers-and-punctuation" /></View>
          <View style={{ flex: 1 }}><Field placeholder="Longitude" value={f.lng} onChangeText={(t) => setF({ ...f, lng: t })} keyboardType="numbers-and-punctuation" /></View>
        </View>
        <Body small muted>Tip: in Apple or Google Maps, press and hold on the entrance to copy its coordinates.</Body>
        <Field placeholder="Address (optional)" value={f.address} onChangeText={(t) => setF({ ...f, address: t })} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Field placeholder="Points (default 10)" value={f.points} onChangeText={(t) => setF({ ...f, points: t })} keyboardType="number-pad" /></View>
          <View style={{ flex: 1 }}><Field placeholder="Radius m (default 150)" value={f.radius} onChangeText={(t) => setF({ ...f, radius: t })} keyboardType="number-pad" /></View>
        </View>
        <SwitchRow label="Active" value={f.active} onChange={(v) => setF({ ...f, active: v })} />
        <SwitchRow label="Apple review only" hint="Visible only to the review account" value={f.review_only} onChange={(v) => setF({ ...f, review_only: v })} />
        <ErrorText>{error}</ErrorText>
        <Button label={f.id ? 'Save place' : 'Add place'} onPress={save} />
        {f.id ? <Button kind="link" label="Cancel editing" onPress={() => setF(blank)} /> : null}
      </Card>
      <View>
        {(q.data ?? []).map((p: any, i: number, arr: any[]) => (
          <Row key={p.id} last={i === arr.length - 1} onPress={() => setF({ id: p.id, name: p.name, city_id: p.city_id, city_name: p.city?.name ?? '',
            kind: p.kind, lat: String(p.lat), lng: String(p.lng), address: p.address ?? '', points: String(p.points_value),
            radius: p.radius_m ? String(p.radius_m) : '', active: p.active, review_only: p.review_only })}>
            <View style={{ flex: 1 }}>
              <Body>{p.name}</Body>
              <Body small muted>{`${p.city?.name} · ${p.kind}${p.active ? '' : ' · inactive'}${p.review_only ? ' · review only' : ''}`}</Body>
            </View>
            <Body small muted>{`${p.points_value} pts`}</Body>
          </Row>
        ))}
      </View>
    </Screen>
  );
}
