// Server error codes in plain English.
const messages: Record<string, string> = {
  not_signed_in: 'Please sign in again.',
  not_active: 'Your membership is not active.',
  not_allowed: 'That is not allowed.',
  not_found: 'This is no longer available.',
  under_min_age: 'Niché is for people aged 16 and over.',
  dob_invalid: 'Please enter a valid date of birth.',
  name_invalid: 'Please enter your first and last name.',
  years_required: 'Please enter the years you attended.',
  years_invalid: 'Please check the years you attended.',
  institution_invalid: 'Please choose from the list.',
  institution_required: 'Please choose your school or university.',
  professor_required: 'Please name one professor.',
  route_invalid: 'Please choose school or university.',
  already_member: 'You are already a member. Sign in instead.',
  application_pending: 'Your request is already pending.',
  reapply_later: 'You can apply again 90 days after your last request.',
  no_pending_application: 'You have no pending request.',
  no_keys_left: 'You have no Keys left.',
  key_invalid: 'This Key is not valid. It may have been used or expired.',
  too_many_attempts: 'Too many tries. Please wait an hour.',
  text_not_allowed: 'Please rephrase. Some words are not allowed.',
  media_invalid: 'The upload did not finish. Please try again.',
  place_invalid: 'This place is not available.',
  comment_invalid: 'Comments must be between 1 and 1,000 characters.',
  photo_invalid: 'The photo did not upload. Please try again.',
  city_invalid: 'Please choose a city from the list.',
  too_far: 'You need to be at the place to check in.',
  location_inaccurate: 'Your location is not precise enough. Step outside or wait a moment and try again.',
  location_untrusted: 'Your location could not be verified.',
  location_invalid: 'Your location is not available.',
  already_checked_in_today: 'You have already checked in here today.',
  founder_only: 'Only the founder can do this.',
  wish_not_allowed: 'Voting opens when you reach Insider.',
  cannot_block_founder: 'The founder cannot be blocked. You can report instead.',
  wish_closed: 'This week\'s vote has closed. Results are in.',
  wish_invalid: 'Choose item 1 to 4.',
  theme_invalid: 'That appearance is not available.',
  founder_cannot_delete: 'The founder account cannot be deleted from the app.',
  confirmation_required: 'Type DELETE to confirm.',
  notify_invalid: 'That setting could not be saved.',
};

export function errorMessage(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e ?? '');
  const code = (e as { code?: string })?.code ?? raw;
  if (messages[code]) return messages[code];
  if (/network|fetch/i.test(raw)) return 'No connection. Please try again.';
  return 'Something went wrong. Please try again.';
}
