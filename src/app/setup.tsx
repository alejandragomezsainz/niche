// Screen 15 — first-time setup after approval ("You're in").
import { useState } from 'react';
import { View } from 'react-native';
import { Avatar, Body, Button, Chip, ErrorText, Eyebrow, Header, Screen, Segmented } from '@/components/ui';
import { Picker } from '@/components/Picker';
import { useCitySearch, usePresetCities } from '@/lib/reference';
import { useSession } from '@/lib/session';
import { pickMedia, uploadAvatar } from '@/lib/media';
import { rpc } from '@/lib/supabase';
import { errorMessage } from '@/lib/errors';
import { registerPush } from '@/lib/push';

export default function Setup() {
  const { me, refresh } = useSession();
  const { data: presets = [] } = usePresetCities();
  const search = useCitySearch();
  const [city, setCity] = useState<number | null>(null);
  const [other, setOther] = useState(false);
  const [otherLabel, setOtherLabel] = useState<string | null>(null);
  const [photo, setPhoto] = useState<{ uri: string; path?: string } | null>(null);
  const [sharing, setSharing] = useState<'off' | 'friends'>('off');
  const [error, setError] = useState('');

  async function addPhoto() {
    setError('');
    try {
      const picked = await pickMedia(false);
      if (!picked || !me) return;
      setPhoto({ uri: picked.uri });
      const path = await uploadAvatar(me.id, picked);
      setPhoto({ uri: picked.uri, path });
    } catch (e) {
      setPhoto(null);
      setError(errorMessage(e));
    }
  }

  async function enter() {
    setError('');
    if (!city) return setError('Please choose your city.');
    try {
      await rpc('set_city', { p_city_id: city });
      if (photo?.path) await rpc('update_profile', { p_photo_path: photo.path });
      await rpc('update_settings', { p_location_sharing: sharing, p_setup_completed: true });
      await registerPush().catch(() => false);
      await refresh();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <Screen footer={<Button label="Enter" onPress={enter} />}>
      <Header eyebrow="Confirmed" title="You're in" />
      <Body muted>Three quick things before you go in. You can change all of them later in Settings.</Body>

      <Eyebrow>Your city</Eyebrow>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {presets.map((p) => (
          <Chip key={p.id} label={p.name} on={city === p.id && !other} onPress={() => { setOther(false); setCity(p.id); }} />
        ))}
        <Chip label={otherLabel ?? 'Other'} on={other} onPress={() => setOther(true)} />
      </View>
      {other ? (
        <Picker placeholder="Search for your city" value={city}
          options={search.results.map((c) => ({ value: c.id, label: c.name, sub: [c.province, c.country].filter(Boolean).join(', ') }))}
          onSearch={search.setQuery}
          onChange={(v, o) => { setCity(v); setOtherLabel(o?.label ?? null); }} />
      ) : null}

      <Eyebrow>Profile photo · optional</Eyebrow>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {photo ? <Avatar uri={photo.uri} size={56} /> : <Avatar first={me?.first_name} last={me?.last_name} size={56} />}
        <Button kind="small" label={photo ? 'Change photo' : 'Add a photo'} onPress={addPhoto} />
      </View>

      <Eyebrow>Location sharing</Eyebrow>
      <Segmented value={sharing} onChange={setSharing} options={[{ value: 'off', label: 'Off' }, { value: 'friends', label: 'Friends only' }]} />
      <Body small muted>
        {sharing === 'off'
          ? 'Nobody sees where you are. You can still check in to places.'
          : 'Your accepted friends see your city (never your exact position) and your check-ins.'}
      </Body>
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
