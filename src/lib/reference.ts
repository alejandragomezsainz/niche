// Schools, universities and cities (readable before sign-in).
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { supabase } from './supabase';
import { normalize } from '@/components/Picker';

export type Institution = { id: number; name: string; country: string; type: 'school' | 'university' };
export type City = { id: number; name: string; province: string | null; country: string; tz: string; lat: number; lng: number;
  is_preset: boolean; preset_order: number | null };

export function useInstitutions() {
  return useQuery({
    queryKey: ['institutions'],
    staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await supabase.from('institutions').select('id, name, country, type').order('name');
      if (error) throw error;
      return data as Institution[];
    },
  });
}

export function usePresetCities() {
  return useQuery({
    queryKey: ['cities', 'presets'],
    staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await supabase.from('cities').select('*').eq('is_preset', true).order('preset_order');
      if (error) throw error;
      return data as City[];
    },
  });
}

export function useCitySearch() {
  const [q, setQ] = useState('');
  const query = useQuery({
    queryKey: ['cities', 'search', normalize(q)],
    enabled: normalize(q).length >= 2,
    queryFn: async () => {
      const { data, error } = await supabase.from('cities').select('*')
        .ilike('search_name', `%${normalize(q)}%`).order('population', { ascending: false, nullsFirst: false }).limit(40);
      if (error) throw error;
      return data as City[];
    },
  });
  return { setQuery: setQ, results: query.data ?? [] };
}
