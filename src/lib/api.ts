// Every read the app makes, as cached queries. Rows come back already filtered by the server's rules.
import { useCallback } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { rpc, supabase } from './supabase';

export type FeedPost = {
  id: string; author_id: string; author_first_name: string; author_last_name: string; author_photo_path: string | null;
  media_type: 'photo' | 'video'; media_path: string; thumb_path: string | null; caption: string | null;
  place_id: string | null; place_name: string | null; audience: 'all' | 'friends'; created_at: string;
  like_count: number; comment_count: number; liked_by_me: boolean;
};
export type Comment = { id: string; author_id: string; first_name: string; last_name: string; photo_path: string | null; body: string; created_at: string };
export type MidnightPost = { id: string; author_id: string; first_name: string; last_name: string; photo_path: string | null;
  media_type: 'photo' | 'video'; media_path: string; thumb_path: string | null; caption: string | null; created_at: string; expires_at: string;
  place_name: string | null };
export type Person = { id: string; first_name: string; last_name: string; photo_path: string | null; level?: number; friend_status?: string };
export type Place = { id: string; name: string; kind: 'venue' | 'restaurant'; city_id: number; address: string | null; lat: number; lng: number;
  points_value: number; radius_m: number | null; active: boolean };
export type Notification = { id: number; type: string; actor_id: string | null; entity_id: string | null; payload: Record<string, any>;
  created_at: string; read_at: string | null };

export const keys = {
  feed: (author?: string) => ['feed', author ?? 'all'] as const,
};

export function useFeed(author?: string) {
  return useInfiniteQuery({
    queryKey: keys.feed(author),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => rpc<FeedPost[]>('feed', { p_before: pageParam, p_limit: 20, p_author: author ?? null }),
    getNextPageParam: (last) => (last.length === 20 ? last[last.length - 1].created_at : undefined),
  });
}

// Set "liked by me" on a post in every cached post list (feed and profiles), moving its like count to match.
export function setLikedInCache(qc: QueryClient, postId: string, liked: boolean) {
  qc.setQueriesData<InfiniteData<FeedPost[]>>({ queryKey: ['feed'] }, (data) => data && {
    ...data,
    pages: data.pages.map((page) => page.map((p) => (p.id === postId && p.liked_by_me !== liked
      ? { ...p, liked_by_me: liked, like_count: Math.max(0, p.like_count + (liked ? 1 : -1)) }
      : p))),
  });
}

export function useComments(postId: string, enabled: boolean) {
  return useQuery({ queryKey: ['comments', postId], enabled, queryFn: () => rpc<Comment[]>('post_comments', { p_post_id: postId }) });
}

export function useMidnight() {
  return useQuery({ queryKey: ['midnight'], queryFn: () => rpc<MidnightPost[]>('midnight_feed'), refetchInterval: 60_000 });
}

export function useProfile(id: string) {
  return useQuery({
    queryKey: ['profile', id],
    queryFn: async () => {
      const [{ data: p }, { data: aff }, { data: loc }, summary] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', id).maybeSingle(),
        supabase.from('affiliations').select('year_from, year_to, institution:institutions(name, type)').eq('user_id', id),
        supabase.from('member_locations').select('city:cities(name)').eq('user_id', id).maybeSingle(),
        rpc<any[]>('profile_summary', { p_user_id: id }),
      ]);
      return { profile: p, affiliations: (aff ?? []) as any[], city: (loc as any)?.city?.name as string | undefined, summary: summary?.[0] };
    },
  });
}

export function useFriends() {
  return useQuery({ queryKey: ['friends'], queryFn: () => rpc<Person[]>('list_friends') });
}
export function useFriendRequests() {
  return useQuery({ queryKey: ['friend-requests'], queryFn: () => rpc<Person[]>('list_friend_requests') });
}
export function useVouchRequests() {
  return useQuery({ queryKey: ['vouch-requests'], queryFn: () => rpc<any[]>('list_vouch_requests') });
}
export function useNotifications() {
  return useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const { data, error } = await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      return data as Notification[];
    },
    refetchInterval: 60_000,
  });
}
export function useProgress() {
  return useQuery({ queryKey: ['progress'], queryFn: async () => (await rpc<any[]>('my_progress'))[0] ?? null });
}
export function useFriendCities() {
  return useQuery({ queryKey: ['friend-cities'], queryFn: () => rpc<any[]>('friend_cities') });
}
export function useMostVisited() {
  return useQuery({ queryKey: ['most-visited'], queryFn: () => rpc<any[]>('most_visited') });
}
export function usePlacesInCity(cityId: number | undefined, kind?: 'restaurant' | 'venue') {
  return useQuery({
    queryKey: ['places', cityId, kind ?? 'all'],
    enabled: !!cityId,
    queryFn: async () => {
      let q = supabase.from('places').select('*').eq('city_id', cityId!).eq('active', true).order('points_value', { ascending: false });
      if (kind) q = q.eq('kind', kind);
      const { data, error } = await q;
      if (error) throw error;
      return data as Place[];
    },
  });
}
export function useMyCity() {
  return useQuery({
    queryKey: ['my-city'],
    queryFn: async () => {
      const { data } = await supabase.from('member_locations').select('city_id, city:cities(id, name, country, tz, lat, lng)')
        .eq('user_id', (await supabase.auth.getUser()).data.user?.id ?? '').maybeSingle();
      return (data as any)?.city as { id: number; name: string; country: string; tz: string; lat: number; lng: number } | undefined;
    },
  });
}
export function usePlace(id: string) {
  return useQuery({ queryKey: ['place', id], queryFn: async () => (await rpc<any[]>('place_detail', { p_place_id: id }))[0] ?? null });
}
export function useCurrentPlan() {
  return useQuery({ queryKey: ['plan'], queryFn: async () => (await rpc<any[]>('current_plan'))[0] ?? null });
}
export function useDestinations() {
  return useQuery({ queryKey: ['destinations'], queryFn: () => rpc<any[]>('destinations_ranked') });
}

// Everything that depends on who your friends are. Call after any friendship change.
const SOCIAL_KEYS = ['feed', 'friends', 'friend-requests', 'profile', 'midnight', 'friend-cities', 'most-visited',
  'plan', 'destinations', 'search', 'place'];
export function useRefreshSocial() {
  const qc = useQueryClient();
  return useCallback(() => Promise.all(SOCIAL_KEYS.map((k) => qc.invalidateQueries({ queryKey: [k] }))), [qc]);
}

// Social links a member saved in Settings, as web addresses. Empty ones are left out. An address is used only
// when it points at the platform itself; anything else is read as a handle (with or without @).
type Socials = { instagram?: string | null; x_handle?: string | null; tiktok?: string | null; linkedin?: string | null };
const PLATFORMS = [
  { key: 'instagram', label: 'Instagram', domains: ['instagram.com'], url: (h: string) => `https://www.instagram.com/${h}` },
  { key: 'x_handle', label: 'X', domains: ['x.com', 'twitter.com'], url: (h: string) => `https://x.com/${h}` },
  { key: 'tiktok', label: 'TikTok', domains: ['tiktok.com'], url: (h: string) => `https://www.tiktok.com/@${h}` },
  { key: 'linkedin', label: 'LinkedIn', domains: ['linkedin.com'], url: (h: string) => `https://www.linkedin.com/in/${h}` },
] as const;
export type SocialLink = { key: string; label: string; url: string };
export function socialLinks(p: Socials | null | undefined): SocialLink[] {
  if (!p) return [];
  const out: SocialLink[] = [];
  for (const pl of PLATFORMS) {
    const raw = (p[pl.key] ?? '').trim();
    if (!raw) continue;
    let url: string | null = null;
    const addr = /^(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(\/[^\s?#]*)?/i.exec(raw);
    const host = addr?.[1].toLowerCase() ?? '';
    if (addr && pl.domains.some((d) => host === d || host.endsWith(`.${d}`))) {
      const path = (addr[2] ?? '').replace(/\/+$/, '');
      if (path) url = `https://${host}${path}`;
    } else if (!/^https?:\/\//i.test(raw)) {
      const handle = raw.replace(/^@+/, '').replace(/\/+$/, '');
      if (handle && !/[\s/]/.test(handle)) url = pl.url(encodeURIComponent(handle));
    }
    if (url) out.push({ key: pl.key, label: pl.label, url });
  }
  return out;
}

// Niche Wish
export type WishItem = { id: string; slot: number; name: string; photo_path: string | null; voted: boolean; pct: number | null };
export type Wish = { week_start: string; week_number: number; closes_at: string; is_open: boolean; can_vote: boolean;
  results_visible: boolean; items: WishItem[] };
export function useWish() {
  return useQuery({ queryKey: ['wish'], queryFn: async () => ((await rpc<Wish[]>('wish_current'))[0] ?? null) as Wish | null });
}
