// Screen 11 — new post: Feed (all members or friends only, optional place) or After Midnight.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { fonts, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { BackLink, Body, Button, ErrorText, Eyebrow, Field, Screen, Segmented, Title } from '@/components/ui';
import { Picker } from '@/components/Picker';
import { pickMedia, prepareAndUpload, type Picked } from '@/lib/media';
import { useMe } from '@/lib/session';
import { useMyCity, usePlacesInCity } from '@/lib/api';
import { rpc } from '@/lib/supabase';
import { errorMessage } from '@/lib/errors';
import { cfg } from '@/lib/config';

export default function NewPost() {
  const { c } = useTheme();
  const me = useMe();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ to?: string }>();
  const [media, setMedia] = useState<Picked | null>(null);
  const [caption, setCaption] = useState('');
  const [target, setTarget] = useState<'feed' | 'midnight'>(params.to === 'midnight' ? 'midnight' : 'feed');
  const [audience, setAudience] = useState<'all' | 'friends'>('all');
  const [place, setPlace] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const city = useMyCity();
  const places = usePlacesInCity(city.data?.id);

  async function choose() {
    setError('');
    try {
      const m = await pickMedia(true);
      if (m) setMedia(m);
    } catch (e) {
      setError(e instanceof Error ? e.message : errorMessage(e));
    }
  }

  async function post() {
    if (!media) return setError('Choose a photo or video first.');
    setError('');
    try {
      setStatus(media.type === 'video' ? 'Preparing video…' : 'Preparing photo…');
      const up = await prepareAndUpload(target === 'feed' ? 'posts' : 'midnight', me.id, media);
      setStatus('Posting…');
      if (target === 'feed') {
        await rpc('create_post', { p_media_type: up.media_type, p_media_path: up.media_path, p_thumb_path: up.thumb_path,
          p_caption: caption || null, p_place_id: place, p_audience: audience });
        // The profile's post count comes from the profile query, not the feed.
        await Promise.all([qc.invalidateQueries({ queryKey: ['feed'] }), qc.invalidateQueries({ queryKey: ['profile'] })]);
      } else {
        await rpc('create_midnight_post', { p_media_type: up.media_type, p_media_path: up.media_path, p_thumb_path: up.thumb_path,
          p_caption: caption || null, p_short_test_lifetime: me.account_kind === 'test', p_place_id: place });
        await qc.invalidateQueries({ queryKey: ['midnight'] });
      }
      router.back();
    } catch (e) {
      setError(e instanceof Error && !('code' in e) ? e.message : errorMessage(e));
    } finally {
      setStatus('');
    }
  }

  return (
    <Screen footer={<Button label={status || 'Post'} onPress={post} disabled={!media} busy={!!status} />}>
      <View style={{ marginTop: 8, gap: 4 }}>
        <BackLink label="Cancel" />
        <Title>New post</Title>
      </View>
      <Pressable onPress={choose} accessibilityRole="button" accessibilityLabel="Choose a photo or video"
        style={{ height: 180, borderRadius: radius.card, backgroundColor: c.well, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {media ? (
          <Image source={{ uri: media.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
        ) : (
          <View style={{ borderRadius: radius.pill, borderWidth: 1, borderColor: c.line2, backgroundColor: c.panel, paddingVertical: 8, paddingHorizontal: 16 }}>
            <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color: c.text }}>Choose a photo or video</Text>
          </View>
        )}
      </Pressable>
      {media?.type === 'video' ? <Body small muted>{`Videos up to ${cfg.VIDEO_MAX_SECONDS} seconds. They are made smaller before upload.`}</Body> : null}
      <Field label="Caption" placeholder="Say something" value={caption} onChangeText={setCaption} multiline maxLength={target === 'feed' ? 2200 : 300} />
      <Eyebrow>Post to</Eyebrow>
      <Segmented value={target} onChange={setTarget} options={[{ value: 'feed', label: 'Feed' }, { value: 'midnight', label: 'After Midnight' }]} />
      <Body small muted>
        {target === 'feed' ? 'Stays on your profile until you delete it.' : 'Friends only. Deleted from the server four hours after posting.'}
      </Body>
      {target === 'feed' ? (
        <>
          <Eyebrow>Who can see it</Eyebrow>
          <Segmented value={audience} onChange={setAudience} options={[{ value: 'all', label: 'All members' }, { value: 'friends', label: 'Friends only' }]} />
        </>
      ) : null}
      <Picker label="Tag a place · optional" placeholder="No place" allowNone noneLabel="No place" value={place} onChange={setPlace}
        options={(places.data ?? []).map((p) => ({ value: p.id, label: p.name }))} />
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
