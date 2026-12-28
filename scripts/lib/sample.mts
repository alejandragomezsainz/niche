// Builds test or review accounts with sample content, through the same API the app uses.
// Names end in "Sample" or "Test" so they can never be mistaken for real members, and these
// accounts live in their own cohort: real members never see them.
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { findUserByEmail, ok, signedIn } from './admin.mts';

export type Kind = 'test' | 'review';
export type Sample = { id: string; c: SupabaseClient; first: string };

const MEDIA = new URL('../sample-media/', import.meta.url);
export const picture = (name: string) => readFileSync(new URL(`${name}.jpg`, MEDIA));

/** The n-th school or university in the official list (sample accounts need one). */
export async function institution(a: SupabaseClient, type: 'school' | 'university', n = 0) {
  const rows = (await ok(a.from('institutions').select('id, name').eq('type', type).order('id'), 'Institutions')) as { id: number; name: string }[];
  return rows[n % rows.length].id;
}
export async function cityId(a: SupabaseClient, name: string) {
  const row = await ok(a.from('cities').select('id').eq('name', name).eq('is_preset', true).single(), `City ${name}`);
  return (row as { id: number }).id;
}

export async function makeMember(a: SupabaseClient, o: {
  kind: Kind; email: string; password: string; first: string; last: string; dob: string;
  school: number; years: [number, number]; university?: number; city: string; photo?: string;
}): Promise<Sample> {
  let user = await findUserByEmail(a, o.email);
  if (!user) user = (await ok(a.auth.admin.createUser({ email: o.email, password: o.password, email_confirm: true }), `Create ${o.email}`)).user;
  else await ok(a.auth.admin.updateUserById(user.id, { password: o.password }), `Update ${o.email}`);
  const id = user!.id;
  await ok(a.rpc('service_create_sample_member', {
    p_user_id: id, p_kind: o.kind, p_first_name: o.first, p_last_name: o.last, p_date_of_birth: o.dob,
    p_school_id: o.school, p_year_from: o.years[0], p_year_to: o.years[1],
    p_university_id: o.university ?? null, p_city_id: await cityId(a, o.city),
  }), `Profile for ${o.first}`);
  const c = await signedIn(o.email, o.password);
  if (o.photo) {
    const path = `${id}/${randomUUID()}.jpg`;
    await ok(c.storage.from('avatars').upload(path, picture(o.photo), { contentType: 'image/jpeg' }), 'Avatar');
    await ok(c.rpc('update_profile', { p_photo_path: path }), 'Set avatar');
  }
  await ok(c.rpc('update_settings', { p_location_sharing: 'friends', p_setup_completed: true }), 'Settings');
  return { id, c, first: o.first };
}

export async function befriend(x: Sample, y: Sample) {
  const r = await ok(x.c.rpc('send_friend_request', { p_user_id: y.id }), 'Friend request');
  if (r !== 'friends') await ok(y.c.rpc('respond_friend_request', { p_user_id: x.id, p_accept: true }), 'Accept friend');
}

export async function post(s: Sample, photo: string, caption: string, audience: 'all' | 'friends' = 'all', placeId: string | null = null) {
  const path = `${s.id}/${randomUUID()}.jpg`;
  await ok(s.c.storage.from('posts').upload(path, picture(photo), { contentType: 'image/jpeg' }), 'Upload');
  return ok(s.c.rpc('create_post', { p_media_type: 'photo', p_media_path: path, p_thumb_path: null, p_caption: caption, p_place_id: placeId, p_audience: audience }), 'Post') as Promise<string>;
}

export async function midnight(s: Sample, photo: string, caption: string, placeId: string | null = null) {
  const path = `${s.id}/${randomUUID()}.jpg`;
  await ok(s.c.storage.from('midnight').upload(path, picture(photo), { contentType: 'image/jpeg' }), 'Upload');
  return ok(s.c.rpc('create_midnight_post', { p_media_type: 'photo', p_media_path: path, p_thumb_path: null, p_caption: caption, p_place_id: placeId }), 'Midnight post');
}

/** Deletes every account of this kind (files, data and login), so a script can start clean. */
export async function removeAll(a: SupabaseClient, kind: Kind, deleteAccount: (a: SupabaseClient, id: string) => Promise<unknown>) {
  const rows = (await ok(a.from('profiles').select('id').eq('account_kind', kind), 'List accounts')) as { id: string }[];
  for (const r of rows) await deleteAccount(a, r.id);
  return rows.length;
}
