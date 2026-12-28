import { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import type { ApplicationDraft, KeyDraft } from './draft';
import { AppError, rpc } from './supabase';
import { useSession } from './session';

/** Server answers that mean the request already went through (perhaps on an earlier try), so
 *  the profile needs reloading for the app to catch up. */
export const RELOAD_AFTER = ['application_pending', 'already_member', 'key_invalid'];

/** The server's reason for refusing (or the error text), to pass between screens. */
export const errorCode = (e: unknown) => (e as { code?: string })?.code ?? (e instanceof Error ? e.message : '');

export async function submitDraft(d: ApplicationDraft | KeyDraft) {
  if (d.kind === 'apply') {
    return rpc('submit_application', {
      p_first_name: d.first_name, p_last_name: d.last_name, p_date_of_birth: d.date_of_birth, p_route: d.route,
      p_institution_id: d.institution_id, p_year_from: d.year_from, p_year_to: d.year_to,
      p_university_id: d.university_id, p_professor_name: d.professor_name,
      p_named_members: d.named_members.length ? d.named_members : null,
    });
  }
  // A wrong, used or expired Key returns nothing (so the server can count wrong guesses).
  const applicationId = await rpc<string | null>('redeem_key', {
    p_code: d.code, p_first_name: d.first_name, p_last_name: d.last_name, p_date_of_birth: d.date_of_birth,
    p_school_id: d.school_id, p_school_year_from: d.school_year_from, p_school_year_to: d.school_year_to,
    p_university_id: d.university_id, p_university_year_from: d.university_year_from, p_university_year_to: d.university_year_to,
  });
  if (!applicationId) throw new AppError('key_invalid');
  return applicationId;
}

/**
 * Call the returned function once a request is sent or someone has signed in with a profile.
 * Members and approved Key holders move on by themselves (their screens are guarded); applicants
 * go to the pending screen, as they can also open the gate and Key screens from there.
 * It waits for the session to show the new stage, so it never navigates to a screen still closed.
 */
export function useShowPending() {
  const { stage } = useSession();
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    // Goes back to the pending screen if it is underneath, or replaces this one with it.
    if (asked && stage === 'waiting') router.dismissTo('/pending');
  }, [asked, stage]);
  return useCallback(() => setAsked(true), []);
}
