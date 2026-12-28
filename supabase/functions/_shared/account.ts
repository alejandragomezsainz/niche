// Deleting an account (App Store guideline 5.1.1(v)): files first, then data, then the login.
import { type AdminClient, listAllFiles, runJanitor } from './janitor.ts';

export const BUCKETS = ['avatars', 'posts', 'midnight', 'wish'] as const;
export const CONFIRM_WORD = 'DELETE';

export interface AuthAdmin extends AdminClient {
  auth: { admin: { deleteUser(id: string): PromiseLike<{ error: { message: string } | null }> } };
  from(table: 'profiles'): {
    select(columns: 'role'): {
      eq(column: 'id', value: string): { maybeSingle(): PromiseLike<{ data: { role: string } | null; error: { message: string } | null }> };
    };
  };
}

export type DeleteOutcome =
  | { ok: true; filesDeleted: number }
  | { ok: false; status: number; code: string };

export async function deleteAccount(admin: AuthAdmin, userId: string, confirm: unknown): Promise<DeleteOutcome> {
  if (confirm !== CONFIRM_WORD) return { ok: false, status: 400, code: 'confirmation_required' };

  // The founder account is never deleted from the app; check before touching any file.
  const { data: profile, error: profileError } = await admin.from('profiles').select('role').eq('id', userId).maybeSingle();
  if (profileError) return { ok: false, status: 500, code: 'data_failed' };
  if (profile?.role === 'founder') return { ok: false, status: 403, code: 'founder_cannot_delete' };

  // 1. Files in every bucket, straight away.
  let filesDeleted = 0;
  for (const bucket of BUCKETS) {
    const files = await listAllFiles(admin, bucket, userId);
    for (let i = 0; i < files.length; i += 100) {
      const chunk = files.slice(i, i + 100);
      const { error } = await admin.storage.from(bucket).remove(chunk);
      if (error) return { ok: false, status: 500, code: 'storage_failed' };
      filesDeleted += chunk.length;
    }
  }

  // 2. Every row (the database also queues any file it still knows about, as a safety net).
  const { error: dataError } = await admin.rpc('service_delete_account_data', { p_user_id: userId });
  if (dataError) {
    if (dataError.message.includes('founder_cannot_delete')) return { ok: false, status: 403, code: 'founder_cannot_delete' };
    return { ok: false, status: 500, code: 'data_failed' };
  }

  // 3. The login itself.
  const { error: authError } = await admin.auth.admin.deleteUser(userId);
  if (authError && !/not.?found/i.test(authError.message)) return { ok: false, status: 500, code: 'auth_failed' };

  await runJanitor(admin, { rounds: 2 });
  return { ok: true, filesDeleted };
}
