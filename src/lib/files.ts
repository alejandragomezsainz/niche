// Files are private; the server hands out short-lived links only to people allowed to see them.
import { useQuery } from '@tanstack/react-query';
import { supabase } from './supabase';

export function useFileUrl(bucket: 'avatars' | 'posts' | 'midnight' | 'wish', path: string | null | undefined) {
  const q = useQuery({
    queryKey: ['file', bucket, path],
    enabled: !!path,
    staleTime: 50 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path!, 60 * 60);
      if (error) return null;
      return data.signedUrl;
    },
  });
  return q.data ?? null;
}
