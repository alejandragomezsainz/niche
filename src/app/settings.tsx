// Screen 8 — settings, plus what the stores require: blocked list, log out, delete account.
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { router } from 'expo-router';
import { Body, Button, ErrorText, Eyebrow, Field, Header, Row, Screen, Segmented, SwitchRow } from '@/components/ui';
import { Picker } from '@/components/Picker';
import { useTheme } from '@/theme/ThemeProvider';
import { defaultVoteColour, voteColours } from '@/theme/tokens';
import { canVoteWish } from '@/lib/levels';
import { useMe, useSession } from '@/lib/session';
import { useCitySearch } from '@/lib/reference';
import { useMyCity } from '@/lib/api';
import { rpc } from '@/lib/supabase';
import { errorMessage } from '@/lib/errors';
import { cfg } from '@/lib/config';
import { useQueryClient } from '@tanstack/react-query';

const SWITCHES: { key: string; label: string }[] = [
  { key: 'weekly_plan', label: 'Thursday plan for your city' },
  { key: 'midnight_reminder', label: 'After Midnight reminder, nightly' },
  { key: 'friend_requests', label: 'Friend requests' },
  { key: 'vouch_requests', label: 'Requests to confirm new members' },
  { key: 'likes', label: 'Likes' },
  { key: 'comments', label: 'Comments' },
  { key: 'points', label: 'Points and levels' },
  { key: 'screenshots', label: 'Screenshots of your After Midnight posts' },
];

export default function Settings() {
  const me = useMe();
  const { refresh, signOut } = useSession();
  const { name, setName, voteChoice, setVoteChoice } = useTheme();
  const qc = useQueryClient();
  const city = useMyCity();
  const search = useCitySearch();
  const [links, setLinks] = useState({ instagram: me.instagram ?? '', x: me.x_handle ?? '', tiktok: me.tiktok ?? '', linkedin: me.linkedin ?? '' });
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const notify = me.private?.notify ?? {};

  async function save(args: Record<string, unknown>) {
    setError('');
    try {
      await rpc('update_settings', args);
      await refresh();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function saveLinks() {
    setError('');
    setSaved(false);
    try {
      await rpc('update_profile', { p_instagram: links.instagram, p_x_handle: links.x, p_tiktok: links.tiktok, p_linkedin: links.linkedin });
      await refresh();
      setSaved(true);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <Screen>
      <Header back="Back to profile" title="Settings" />
      <Eyebrow>Appearance</Eyebrow>
      <Segmented value={me.private?.theme ?? 'navy'} onChange={(v) => { setName(v); save({ p_theme: v }); }}
        options={[{ value: 'navy', label: 'Navy' }, { value: 'cream', label: 'Cream' }]} />
      {canVoteWish(me) ? (
        <>
          <Eyebrow muted>Vote colour</Eyebrow>
          <Segmented value={voteChoice ?? defaultVoteColour(name)} onChange={(v) => { setVoteChoice(v); save({ p_vote_colour: v }); }}
            options={[{ value: 'pink', label: 'Pink' }, { value: 'burgundy', label: 'Burgundy' }]} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['pink', 'burgundy'] as const).map((k) => (
              <View key={k} style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: voteColours[k].bg }} />
            ))}
          </View>
        </>
      ) : null}

      <Eyebrow>Your city</Eyebrow>
      <Picker placeholder={city.data?.name ?? 'Choose your city'} value={city.data?.id ?? null} onSearch={search.setQuery}
        options={search.results.map((c) => ({ value: c.id, label: c.name, sub: [c.province, c.country].filter(Boolean).join(', ') }))}
        onChange={async (v) => { if (v) { await rpc('set_city', { p_city_id: v }).catch((e) => setError(errorMessage(e))); await qc.invalidateQueries(); } }} />

      <Eyebrow>Location sharing</Eyebrow>
      <Segmented value={me.private?.location_sharing ?? 'off'} onChange={(v) => save({ p_location_sharing: v })}
        options={[{ value: 'off', label: 'Off' }, { value: 'friends', label: 'Friends only' }]} />
      <Body small muted>Friends only: accepted friends see your city (never your exact position) and your check-ins.</Body>

      <Eyebrow>Linked accounts · all optional</Eyebrow>
      <Body small muted>{`Shown on your profile. ${cfg.APP_NAME} never posts to them or reads from them.`}</Body>
      <Field placeholder="Instagram handle" value={links.instagram} onChangeText={(t) => setLinks({ ...links, instagram: t })} autoCapitalize="none" />
      <Field placeholder="X handle" value={links.x} onChangeText={(t) => setLinks({ ...links, x: t })} autoCapitalize="none" />
      <Field placeholder="TikTok handle" value={links.tiktok} onChangeText={(t) => setLinks({ ...links, tiktok: t })} autoCapitalize="none" />
      <Field placeholder="LinkedIn profile" value={links.linkedin} onChangeText={(t) => setLinks({ ...links, linkedin: t })} autoCapitalize="none" />
      <Button kind="small" label={saved ? 'Saved' : 'Save links'} onPress={saveLinks} />

      <Eyebrow>Notifications</Eyebrow>
      {SWITCHES.map((s) => (
        <SwitchRow key={s.key} label={s.label} value={notify[s.key] !== false} onChange={(v) => save({ p_notify: { [s.key]: v } })} />
      ))}
      <ErrorText>{error}</ErrorText>

      <Eyebrow>Account</Eyebrow>
      <View>
        <Row onPress={() => router.push('/blocked')}><Body style={{ flex: 1 }}>Blocked members</Body><Body muted>Open</Body></Row>
        <Row onPress={() => Linking.openURL(cfg.PRIVACY_URL)}><Body style={{ flex: 1 }}>Privacy policy</Body><Body muted>Open</Body></Row>
        <Row onPress={() => Linking.openURL(cfg.TERMS_URL)}><Body style={{ flex: 1 }}>Terms</Body><Body muted>Open</Body></Row>
        <Row last onPress={() => Linking.openURL(`mailto:${cfg.SUPPORT_EMAIL}`)}><Body style={{ flex: 1 }}>Contact</Body><Body muted>{cfg.SUPPORT_EMAIL}</Body></Row>
      </View>
      <Button kind="outline" label="Log out" onPress={signOut} />
      <Button kind="link" label="Delete account" onPress={() => router.push('/delete-account')} />
    </Screen>
  );
}
