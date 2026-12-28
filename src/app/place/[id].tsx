// Screen 17 — a place and its check-in. The server checks you are really there.
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import * as Location from 'expo-location';
import { useQueryClient } from '@tanstack/react-query';
import { Avatar, Body, Button, Card, Empty, ErrorText, Eyebrow, Header, Loading, Row, Screen, Title } from '@/components/ui';
import { usePlace } from '@/lib/api';
import { rpc } from '@/lib/supabase';
import { errorMessage } from '@/lib/errors';
import { notice } from '@/lib/confirm';
import { timeAgo } from '@/lib/format';
import { useFileUrl } from '@/lib/files';

function FriendRow({ f, last }: { f: any; last: boolean }) {
  const uri = useFileUrl('avatars', f.photo_path);
  return (
    <Row last={last}>
      <Avatar uri={uri} first={f.first_name} last={f.last_name} size={30} />
      <Body style={{ flex: 1 }}>{f.first_name}</Body>
      <Body small muted>{f.here_now ? 'Here now' : timeAgo(f.last_at)}</Body>
    </Row>
  );
}

export default function PlacePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const q = usePlace(String(id));
  const [error, setError] = useState('');

  async function checkIn() {
    setError('');
    if (Platform.OS === 'web') return setError('Check-ins work in the iPhone app.');
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return setError('Allow location while using the app to check in. It is only used for this check.');
    try {
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const res = await rpc<any[]>('check_in', {
        p_place_id: id, p_lat: pos.coords.latitude, p_lng: pos.coords.longitude,
        p_accuracy_m: pos.coords.accuracy ?? 9999, p_is_mocked: pos.mocked ?? false,
      });
      const r = res[0];
      await Promise.all(['place', 'progress', 'me', 'most-visited'].map((k) => qc.invalidateQueries({ queryKey: [k] })));
      notice(r.level_up ? 'New level' : 'Checked in', r.level_up
        ? `You earned ${r.points_awarded} points and reached a new level.`
        : `You earned ${r.points_awarded} points.`);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  if (q.isPending) return <Screen><Loading /></Screen>;
  if (!q.data) return <Screen><Header back="Back" title="Not available" /></Screen>;
  const place = q.data.place;
  const friends: any[] = q.data.friends ?? [];

  return (
    <Screen>
      <Header back="Back to map" eyebrow={`${place.city_name} · ${place.kind === 'restaurant' ? 'Restaurant' : 'Venue'}`} title={place.name} />
      {place.address ? <Body muted small>{place.address}</Body> : null}
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Eyebrow>Worth</Eyebrow>
          <Title size={26}>{`${place.points_value} points`}</Title>
        </View>
        <Button label={q.data.checked_in_today ? 'Checked in today' : 'Check in'} onPress={checkIn} disabled={q.data.checked_in_today} />
        <Body small muted>You need to be at the place to check in. One check-in per place per day. Only your friends see it, and only while you share your location.</Body>
        <ErrorText>{error}</ErrorText>
      </Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Eyebrow>Friends here</Eyebrow>
        <Eyebrow>{`${friends.length} this week`}</Eyebrow>
      </View>
      {friends.length === 0 ? <Empty>None of your friends have shared a check-in here this week.</Empty> : (
        <View>{friends.map((f, i) => <FriendRow key={f.id} f={f} last={i === friends.length - 1} />)}</View>
      )}
    </Screen>
  );
}
