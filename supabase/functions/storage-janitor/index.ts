// Called every minute by the database (private.kick_storage_janitor) when files are queued.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { runJanitor } from '../_shared/janitor.ts';
import { CRON_SECRET, SERVICE_KEY, SUPABASE_URL } from '../_shared/env.ts';

declare const Deno: { serve(handler: (req: Request) => Response | Promise<Response>): void };

function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  const given = req.headers.get('x-cron-secret') ?? '';
  if (!CRON_SECRET || !sameSecret(given, CRON_SECRET)) return new Response('forbidden', { status: 403 });
  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const result = await runJanitor(admin);
  return Response.json(result, { status: result.errors.length ? 500 : 200 });
});
