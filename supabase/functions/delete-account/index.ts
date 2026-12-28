// Settings → Delete account. The member must be signed in and type DELETE to confirm.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { deleteAccount } from '../_shared/account.ts';
import { PUBLIC_KEY, SERVICE_KEY, SUPABASE_URL } from '../_shared/env.ts';

declare const Deno: { serve(handler: (req: Request) => Response | Promise<Response>): void };

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405, headers: cors });
  const authHeader = req.headers.get('Authorization') ?? '';
  const asUser = createClient(SUPABASE_URL, PUBLIC_KEY, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: userData, error } = await asUser.auth.getUser();
  if (error || !userData?.user) return Response.json({ code: 'not_signed_in' }, { status: 401, headers: cors });

  let body: { confirm?: unknown } = {};
  try {
    body = await req.json();
  } catch {
    // empty body → confirmation missing
  }
  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const outcome = await deleteAccount(admin, userData.user.id, body.confirm);
  if (!outcome.ok) return Response.json({ code: outcome.code }, { status: outcome.status, headers: cors });
  return Response.json({ deleted: true }, { headers: cors });
});
