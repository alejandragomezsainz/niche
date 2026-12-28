// Connects the integration tests to the local Supabase stack (npx supabase start).
import { execSync } from 'node:child_process';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import pg from 'pg';

type Env = { API_URL: string; DB_URL: string; ANON_KEY: string; SERVICE_ROLE_KEY: string };
let cached: Env | undefined;

export function localEnv(): Env {
  if (cached) return cached;
  const out = execSync('npx supabase status --output-format json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  cached = JSON.parse(out).env as Env;
  return cached;
}

export function adminClient(): SupabaseClient {
  const env = localEnv();
  return createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function sql<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  const client = new pg.Client({ connectionString: localEnv().DB_URL });
  await client.connect();
  try {
    return (await client.query(text, params)).rows as T[];
  } finally {
    await client.end();
  }
}

const PASSWORD = 'local-test-password-123';

// A member with a login, signed in, active (unless told otherwise).
export async function member(first: string, opts: { active?: boolean } = {}) {
  const admin = adminClient();
  const email = `${first.toLowerCase()}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (error) throw error;
  const id = data.user!.id;
  await sql(
    `insert into public.profiles (id, first_name, last_name, status) values ($1, $2, 'Integration', 'pending');
     `.trim(),
    [id, first],
  );
  await sql(`insert into public.profile_private (user_id, date_of_birth) values ($1, '1995-01-01')`, [id]);
  if (opts.active !== false) await sql(`select private.activate_member($1)`, [id]);
  const env = localEnv();
  const client = createClient(env.API_URL, env.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: signInError } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (signInError) throw signInError;
  return { id, email, client };
}

export async function befriend(a: string, b: string) {
  await sql(
    `insert into public.friendships (user_a, user_b, status, requested_by, accepted_at)
     values (least($1::uuid, $2::uuid), greatest($1::uuid, $2::uuid), 'accepted', $1, now())`,
    [a, b],
  );
}

export async function removeUser(id: string) {
  await sql(`delete from public.profiles where id = $1`, [id]);
  await adminClient().auth.admin.deleteUser(id).catch(() => {});
}

export const jpeg = () =>
  new Blob([Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9])], { type: 'image/jpeg' });
