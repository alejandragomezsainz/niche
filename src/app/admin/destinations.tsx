import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Body, Button, Card, ErrorText, Field, Header, Row, Screen, Segmented } from '@/components/ui';
import { rpc, supabase } from '@/lib/supabase';
import { errorMessage } from '@/lib/errors';

type Cat = 'ski' | 'city' | 'club' | 'beach' | 'culture';

export default function Destinations() {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [country, setCountry] = useState('');
  const [cat, setCat] = useState<Cat>('ski');
  const [error, setError] = useState('');
  const q = useQuery({ queryKey: ['admin', 'destinations'], queryFn: async () => (await supabase.from('destinations').select('*').order('name')).data ?? [] });
  async function add() {
    setError('');
    try {
      await rpc('admin_upsert_destination', { p_id: null, p_name: name, p_category: cat, p_country: country || null });
      setName(''); setCountry('');
      await qc.invalidateQueries();
    } catch (e) { setError(errorMessage(e)); }
  }
  return (
    <Screen>
      <Header back="Back to admin" eyebrow="The Weekend" title="Destinations" />
      <Card>
        <Field placeholder="Destination, e.g. Gstaad" value={name} onChangeText={setName} />
        <Field placeholder="Country (optional)" value={country} onChangeText={setCountry} />
        <Segmented value={cat} onChange={setCat} options={[{ value: 'ski', label: 'Ski' }, { value: 'city', label: 'City' }, { value: 'beach', label: 'Beach' }, { value: 'culture', label: 'Culture' }]} />
        <ErrorText>{error}</ErrorText>
        <Button label="Add destination" onPress={add} disabled={!name.trim()} />
      </Card>
      {(q.data ?? []).map((d: any) => (
        <Row key={d.id}>
          <Body style={{ flex: 1 }}>{`${d.name}${d.country ? `, ${d.country}` : ''}`}</Body>
          <Button kind="small" label={d.active ? 'Hide' : 'Show'} onPress={async () => {
            await rpc('admin_upsert_destination', { p_id: d.id, p_name: d.name, p_category: d.category, p_country: d.country, p_active: !d.active });
            await qc.invalidateQueries();
          }} />
        </Row>
      ))}
    </Screen>
  );
}
