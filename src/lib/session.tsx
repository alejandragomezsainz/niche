// Who is signed in, and where they are in joining: the app's screens follow from this.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from './supabase';
import { unregisterPush } from './push';

export type Me = {
  id: string; first_name: string; last_name: string; photo_path: string | null; level: number; role: 'member' | 'director' | 'founder';
  status: 'pending' | 'active' | 'suspended' | 'rejected'; account_kind: 'real' | 'test' | 'review';
  membership_number: number | null; is_founding_member: boolean; joined_at: string | null; status_changed_at: string;
  instagram: string | null; x_handle: string | null; tiktok: string | null; linkedin: string | null;
  private: {
    date_of_birth: string | null; points: number; theme: 'cream' | 'navy'; vote_colour: 'pink' | 'burgundy' | null; location_sharing: 'off' | 'friends';
    tz: string | null; notify: Record<string, boolean>; setup_completed: boolean;
  } | null;
};

export type Stage = 'loading' | 'signed_out' | 'no_profile' | 'waiting' | 'setup' | 'active';

type Ctx = {
  session: Session | null; me: Me | null; stage: Stage;
  /** The profile could not be loaded (no connection): the app shows "Try again" instead of the gate. */
  offline: boolean;
  /** Reloads the signed-in person's profile (and their application) and returns it. Never throws. */
  refresh: () => Promise<Me | null>;
  signOut: () => Promise<void>;
};
const SessionContext = createContext<Ctx>({ session: null, me: null, stage: 'loading', offline: false, refresh: async () => null, signOut: async () => {} });

async function loadMe(uid: string): Promise<Me | null> {
  const { data, error } = await supabase.from('profiles').select('*, private:profile_private(*)').eq('id', uid).maybeSingle();
  if (error) throw error;
  return (data as unknown as Me) ?? null;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const qc = useQueryClient();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const uid = session?.user.id;
  const meQuery = useQuery({ queryKey: ['me', uid], queryFn: () => loadMe(uid!), enabled: !!uid });
  const me = meQuery.data ?? null;

  const computed: Stage = !ready ? 'loading'
    : !session ? 'signed_out'
    : meQuery.isPending ? 'loading'
    : meQuery.isError && meQuery.data === undefined ? 'loading'
    : !me ? 'no_profile'
    : me.status !== 'active' ? 'waiting'
    : !me.private?.setup_completed ? 'setup'
    : 'active';

  // Only the very first load shows the splash screen. When someone signs in, the profile loads
  // behind the screen they are on, so the navigator (and that screen) stays put meanwhile.
  const [settled, setSettled] = useState<Stage>('loading');
  if (computed !== 'loading' && computed !== settled) setSettled(computed);
  const stage: Stage = computed === 'loading' ? settled : computed;

  const refresh = useCallback(async (): Promise<Me | null> => {
    let id: string | undefined;
    try {
      // Read the session now rather than from the last render: right after the email code is
      // entered, the screen that asks for a refresh may still hold the signed-out state.
      const { data } = await supabase.auth.getSession();
      const current = data.session;
      setSession((prev) => (prev?.access_token === current?.access_token ? prev : current));
      id = current?.user.id;
      if (!id) return null;
      const uidNow = id;
      // A load started before the request was sent could still answer "no profile": drop it.
      await qc.cancelQueries({ queryKey: ['me', uidNow] });
      const fresh = await qc.fetchQuery({ queryKey: ['me', uidNow], queryFn: () => loadMe(uidNow), staleTime: 0 });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['me'], predicate: (q) => q.queryKey[1] !== uidNow }),
        qc.invalidateQueries({ queryKey: ['my-application'] }),
      ]);
      return fresh;
    } catch {
      return id ? qc.getQueryData<Me | null>(['me', id]) ?? null : null;
    }
  }, [qc]);

  const signOut = useCallback(async () => {
    await unregisterPush().catch(() => {});
    await supabase.auth.signOut();
    qc.clear();
  }, [qc]);

  const offline = !!session && meQuery.isError && meQuery.data === undefined;
  const value = useMemo<Ctx>(() => ({ session, me, stage, offline, refresh, signOut }), [session, me, stage, offline, refresh, signOut]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export const useSession = () => useContext(SessionContext);

export function useMe(): Me {
  const { me } = useSession();
  if (!me) throw new Error('useMe used outside an active session');
  return me;
}
