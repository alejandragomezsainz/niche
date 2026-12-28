// A server-side connection for scripts. Uses the secret (service) key, so these scripts run only
// on your computer or in GitHub Actions, never in the app.
//
//   Local:      add --local and the values are read from `npx supabase status`.
//   Production: set SUPABASE_URL and SUPABASE_SECRET_KEY in the environment (GitHub secrets).
import { execSync } from 'node:child_process';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}
export function flag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}
export function need(name: string, value: string | undefined): string {
  if (!value) {
    console.error(`Missing --${name}`);
    process.exit(1);
  }
  return value;
}

export function connection(): { url: string; key: string; publishable: string; local: boolean } {
  if (flag('local')) {
    const env = JSON.parse(execSync('npx supabase status --output-format json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })).env;
    return { url: env.API_URL, key: env.SERVICE_ROLE_KEY, publishable: env.PUBLISHABLE_KEY, local: true };
  }
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  const publishable = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
  if (!url || !key) {
    console.error('Set SUPABASE_URL and SUPABASE_SECRET_KEY, or add --local to use your local copy.');
    process.exit(1);
  }
  return { url, key, publishable, local: /127\.0\.0\.1|localhost/.test(url) };
}

export function admin(): SupabaseClient {
  const { url, key } = connection();
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Signs in as a script-made account (which has a password) to act through the normal API. */
export async function signedIn(email: string, password: string): Promise<SupabaseClient> {
  const { url, publishable, key } = connection();
  const c = createClient(url, publishable || key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`Could not sign in as ${email}: ${error.message}`);
  return c;
}

export async function findUserByEmail(a: SupabaseClient, email: string) {
  for (let page = 1; page < 100; page++) {
    const { data, error } = await a.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const u = data.users.find((x) => x.email?.toLowerCase() === email.toLowerCase());
    if (u) return u;
    if (data.users.length < 1000) return null;
  }
  return null;
}

export async function ok<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>, what: string): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
}
