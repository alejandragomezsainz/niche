// The Map (design update, section 4): friends' cities (only those who share), then Most visited,
// Lift a fork (restaurants) and In town (friends in your city, newest arrivals first).
import { useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useTheme } from '@/theme/ThemeProvider';
import { AppHeader, Body, Button, Empty, Eyebrow, Figure, PillRow, Row, Screen, Strong, SwitchRow, Title } from '@/components/ui';
import { timeAgo } from '@/lib/format';
import { FriendMap } from '@/components/FriendMap';
import { useFriendCities, useMostVisited, useMyCity, usePlacesInCity } from '@/lib/api';
import { useSession } from '@/lib/session';
import { rpc } from '@/lib/supabase';
import { notice } from '@/lib/confirm';
import { errorMessage } from '@/lib/errors';

function PlaceRow({ name, sub, points, onPress, last }: { name: string; sub: string; points: number; onPress: () => void; last?: boolean }) {
  return (
    <Row onPress={onPress} last={last}>
      <View style={{ flex: 1, gap: 2 }}>
        <Title size={19}>{name}</Title>
        <Body small muted numberOfLines={1}>{sub}</Body>
      </View>
      <Figure size={20}>{`+${points}`}</Figure>
    </Row>
  );
}

export default function MapTab() {
  const { c } = useTheme();
  const { me, refresh } = useSession();
  const qc = useQueryClient();
  const [list, setList] = useState<'visited' | 'fork' | 'town'>('visited');
  const cities = useFriendCities();
  const visited = useMostVisited();
  const myCity = useMyCity();
  const restaurants = usePlacesInCity(myCity.data?.id, 'restaurant');
  const allPlaces = usePlacesInCity(myCity.data?.id);
  const sharing = me?.private?.location_sharing === 'friends';

  async function toggleSharing(on: boolean) {
    try {
      await rpc('update_settings', { p_location_sharing: on ? 'friends' : 'off' });
      await refresh();
    } catch (e) {
      notice(errorMessage(e));
    }
  }

  const pins = (cities.data ?? []).map((x) => ({ city_id: x.city_id, city_name: x.city_name, lat: x.lat, lng: x.lng, count: x.friends.length }));
  const total = pins.reduce((n, p) => n + p.count, 0);
  const inTown: any[] = (cities.data ?? []).find((x) => x.city_id === myCity.data?.id)?.friends ?? [];
  const ranked = visited.data ?? [];
  const cityName = myCity.data?.name;

  return (
    <Screen refreshControl={<RefreshControl refreshing={cities.isRefetching} tintColor={c.muted}
      onRefresh={() => { void qc.invalidateQueries({ queryKey: ['friend-cities'] }); }} />}>
      <AppHeader title="The" italic="Map" />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Eyebrow>Friends only</Eyebrow>
        <Eyebrow muted>{`${total} in ${pins.length} ${pins.length === 1 ? 'city' : 'cities'}`}</Eyebrow>
      </View>
      <FriendMap pins={pins} center={myCity.data ? { lat: myCity.data.lat, lng: myCity.data.lng } : undefined} />
      <SwitchRow label="Share my city with friends" value={sharing} onChange={toggleSharing}
        hint={sharing ? 'Friends see your city and check-ins. Never your exact position.' : 'Hidden. Nobody sees where you are.'} />

      <PillRow value={list} onChange={setList}
        options={[{ value: 'visited', label: 'Most visited' }, { value: 'fork', label: 'Lift a fork' }, { value: 'town', label: 'In town' }]} />

      {list === 'visited' ? (
        <View>
          {ranked.map((p, i) => (
            <PlaceRow key={p.place_id} name={p.name} points={p.points_value} onPress={() => router.push(`/place/${p.place_id}`)}
              sub={[`No. ${i + 1} this week`, p.city_name, p.friend_count ? `${p.friend_count} friends` : null].filter(Boolean).join(' · ')} />
          ))}
          {ranked.length === 0 ? <Eyebrow muted style={{ marginBottom: 4 }}>{cityName ? `Places in ${cityName}` : 'Places'}</Eyebrow> : null}
          {ranked.length === 0 ? (allPlaces.data ?? []).slice().sort((a, b) => b.points_value - a.points_value).map((p, i, arr) => (
            <PlaceRow key={p.id} name={p.name} points={p.points_value} last={i === arr.length - 1} onPress={() => router.push(`/place/${p.id}`)}
              sub={[p.kind === 'restaurant' ? 'Restaurant' : 'Venue', p.address].filter(Boolean).join(' · ')} />
          )) : null}
          {ranked.length === 0 && (allPlaces.data ?? []).length === 0 ? (
            <Empty>{cityName ? `No places in ${cityName} yet.` : 'Choose your city in Settings to see places.'}</Empty>
          ) : null}
        </View>
      ) : list === 'fork' ? (
        <View>
          {(restaurants.data ?? []).map((p, i, arr) => (
            <PlaceRow key={p.id} name={p.name} points={p.points_value} last={i === arr.length - 1} onPress={() => router.push(`/place/${p.id}`)}
              sub={['Restaurant', p.address].filter(Boolean).join(' · ')} />
          ))}
          {(restaurants.data ?? []).length === 0 ? <Empty>{cityName ? `No restaurants in ${cityName} yet.` : 'Choose your city in Settings.'}</Empty> : null}
        </View>
      ) : (
        <View>
          {inTown.map((f, i) => (
            <Row key={f.id} last={i === inTown.length - 1} onPress={() => router.push(`/member/${f.id}`)}>
              <Strong style={{ flex: 1 }}>{`${f.first_name} ${f.last_name}`}</Strong>
              <Body small muted>{f.since ? `In ${cityName} since ${timeAgo(f.since).toLowerCase()}` : cityName}</Body>
            </Row>
          ))}
          {inTown.length === 0 ? <Empty>{cityName ? `No friends sharing are in ${cityName} right now.` : 'Choose your city in Settings.'}</Empty> : null}
        </View>
      )}
      <Button kind="link" label="Travel plans" onPress={() => router.push('/weekend')} />
    </Screen>
  );
}
