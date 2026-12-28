import { useEffect } from 'react';
import { router } from 'expo-router';
import { useSession } from '@/lib/session';

// The guards in _layout decide what is reachable; this just picks the first screen. It moves on as
// soon as it shows, and again whenever the stage changes. (This screen is replaced as soon as it
// moves on, so it is only ever mounted while showing. When an applicant is approved, the pending
// screen closes and this screen comes back without being "focused", so a focus effect would never
// run and leave them on a blank screen.)
export default function Index() {
  const { stage } = useSession();
  const target = stage === 'active' ? '/feed' : stage === 'setup' ? '/setup' : stage === 'waiting' ? '/pending' : '/(auth)';
  useEffect(() => {
    if (stage === 'loading') return;
    // Wait a moment, so the screens the new stage allows exist before moving to one of them.
    const t = setTimeout(() => router.replace(target), 0);
    return () => clearTimeout(t);
  }, [stage, target]);
  return null;
}
