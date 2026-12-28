// Deletes the files the database has queued for deletion (expired After Midnight posts,
// deleted posts, deleted accounts). Plain TypeScript so it runs in the Edge Function
// and in the Node tests alike.

// The few client methods we use (works with supabase-js v2 in Deno and Node).
export interface AdminClient {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: any; error: { message: string } | null }>;
  storage: {
    from(bucket: string): {
      remove(paths: string[]): PromiseLike<{ data: any; error: { message: string } | null }>;
      list(prefix: string, options?: Record<string, unknown>): PromiseLike<{ data: any[] | null; error: { message: string } | null }>;
    };
  };
}

export interface JanitorResult {
  deleted: number;
  failed: number;
  errors: string[];
}

export async function runJanitor(admin: AdminClient, opts: { batch?: number; rounds?: number } = {}): Promise<JanitorResult> {
  const batch = opts.batch ?? 100;
  const rounds = opts.rounds ?? 10;
  const result: JanitorResult = { deleted: 0, failed: 0, errors: [] };
  for (let round = 0; round < rounds; round++) {
    const { data: items, error } = await admin.rpc('service_claim_storage_deletions', { p_limit: batch });
    if (error) {
      result.errors.push(`claim: ${error.message}`);
      break;
    }
    if (!items || items.length === 0) break;
    const byBucket = new Map<string, { id: number; path: string }[]>();
    for (const it of items as { id: number; bucket: string; path: string }[]) {
      const list = byBucket.get(it.bucket) ?? [];
      list.push({ id: it.id, path: it.path });
      byBucket.set(it.bucket, list);
    }
    for (const [bucket, list] of byBucket) {
      const ids = list.map((x) => x.id);
      // Removing a file that is already gone is not an error, so this is safe to repeat.
      const { error: removeError } = await admin.storage.from(bucket).remove(list.map((x) => x.path));
      const { error: markError } = await admin.rpc('service_complete_storage_deletions', {
        p_ids: ids,
        p_error: removeError ? removeError.message.slice(0, 500) : null,
      });
      if (removeError || markError) {
        result.failed += ids.length;
        result.errors.push(`${bucket}: ${(removeError ?? markError)!.message}`);
      } else {
        result.deleted += ids.length;
      }
    }
    if (items.length < batch) break;
  }
  return result;
}

// Every file under a member's folder in a bucket (folders are listed recursively).
export async function listAllFiles(admin: AdminClient, bucket: string, prefix: string): Promise<string[]> {
  const out: string[] = [];
  const stack = [prefix];
  while (stack.length) {
    const dir = stack.pop()!;
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await admin.storage.from(bucket).list(dir, { limit: 1000, offset });
      if (error) throw new Error(`list ${bucket}/${dir}: ${error.message}`);
      if (!data || data.length === 0) break;
      for (const entry of data) {
        const full = `${dir}/${entry.name}`;
        // Folders come back without an id.
        if (entry.id == null) stack.push(full);
        else out.push(full);
      }
      if (data.length < 1000) break;
    }
  }
  return out;
}
