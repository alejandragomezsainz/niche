// Niche Wish: set the four items for this week or next. Insiders, Directors and you vote;
// the vote closes on Sunday at the time set in niche.config.ts.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { fonts, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';
import { Body, Button, Card, ErrorText, Eyebrow, Field, Header, Placeholder, Screen, Segmented } from '@/components/ui';
import { useFileUrl } from '@/lib/files';
import { pickMedia, uploadWishPhoto } from '@/lib/media';
import { rpc } from '@/lib/supabase';
import { confirm } from '@/lib/confirm';
import { errorMessage } from '@/lib/errors';
import { useMe } from '@/lib/session';

type Item = { id: string; week_start: string; slot: number; name: string; photo_path: string | null; votes: number };

function monday(offsetWeeks: number) {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + offsetWeeks * 7);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function Slot({ week, slot, item, onSaved }: { week: string; slot: number; item?: Item; onSaved: () => void }) {
  const { c } = useTheme();
  const me = useMe();
  const [name, setName] = useState(item?.name ?? '');
  const [photo, setPhoto] = useState<string | null>(item?.photo_path ?? null);
  const [error, setError] = useState('');
  const uri = useFileUrl('wish', photo);

  async function choose() {
    setError('');
    try {
      const picked = await pickMedia(false);
      if (picked) setPhoto(await uploadWishPhoto(me.id, picked));
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  async function save() {
    setError('');
    try {
      await rpc('admin_upsert_wish_item', { p_week_start: week, p_slot: slot, p_name: name, p_photo_path: photo });
      onSaved();
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  async function remove() {
    if (!item || !(await confirm('Remove this item?', 'Votes for it are removed too.', 'Remove', true))) return;
    await rpc('admin_delete_wish_item', { p_id: item.id });
    setName(''); setPhoto(null);
    onSaved();
  }

  return (
    <Card style={{ flexDirection: 'row', gap: 12 }}>
      <Pressable onPress={choose} accessibilityRole="button" accessibilityLabel="Choose a photo"
        style={{ width: 84, height: 84, borderRadius: radius.tile, overflow: 'hidden' }}>
        {uri ? <Image source={{ uri }} style={{ width: 84, height: 84 }} contentFit="cover" /> : (
          <Placeholder index={slot} style={{ width: 84, height: 84, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 11, color: c.muted }}>Photo</Text>
          </Placeholder>
        )}
      </Pressable>
      <View style={{ flex: 1, gap: 8 }}>
        <Eyebrow>{`Item ${slot}${item ? ` · ${item.votes} ${item.votes === 1 ? 'vote' : 'votes'}` : ''}`}</Eyebrow>
        <Field placeholder="Name" value={name} onChangeText={setName} maxLength={60} />
        <ErrorText>{error}</ErrorText>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button kind="smallFilled" label={item ? 'Save' : 'Add'} onPress={save} disabled={!name.trim()} />
          {item ? <Button kind="small" label="Remove" onPress={remove} /> : null}
        </View>
      </View>
    </Card>
  );
}

export default function AdminWish() {
  const qc = useQueryClient();
  const [offset, setOffset] = useState<'0' | '1'>('0');
  const week = monday(Number(offset));
  const q = useQuery({ queryKey: ['admin', 'wish', week], queryFn: () => rpc<Item[]>('admin_wish_items', { p_week_start: week }) });
  const refresh = () => Promise.all([q.refetch(), qc.invalidateQueries({ queryKey: ['wish'] })]);
  return (
    <Screen>
      <Header back="Back to admin" eyebrow="Feed" title="Niche" italic="Wish" />
      <Segmented value={offset} onChange={setOffset} options={[{ value: '0', label: 'This week' }, { value: '1', label: 'Next week' }]} />
      <Body small muted>{`Week starting ${week}. Members see next week's items only once that week begins. Vote counts are real members only.`}</Body>
      {q.isPending ? null : [1, 2, 3, 4].map((n) => (
        <Slot key={`${week}-${n}-${q.dataUpdatedAt}`} week={week} slot={n} item={(q.data ?? []).find((i) => i.slot === n)} onSaved={refresh} />
      ))}
    </Screen>
  );
}
