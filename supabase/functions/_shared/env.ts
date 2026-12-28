// Keys the platform gives every Edge Function (new and legacy names).
declare const Deno: { env: { get(name: string): string | undefined } };

function firstKey(json: string | undefined): string | undefined {
  if (!json) return undefined;
  try {
    const parsed = JSON.parse(json);
    return typeof parsed === 'object' ? (Object.values(parsed)[0] as string | undefined) : undefined;
  } catch {
    return undefined;
  }
}

export const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
export const SERVICE_KEY =
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? firstKey(Deno.env.get('SUPABASE_SECRET_KEYS')) ?? Deno.env.get('SUPABASE_SECRET_KEY')!;
export const PUBLIC_KEY =
  Deno.env.get('SUPABASE_ANON_KEY') ?? firstKey(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')) ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY')!;
export const CRON_SECRET = Deno.env.get('CRON_SECRET');
