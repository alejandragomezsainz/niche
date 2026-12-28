// Files really leave Storage (rule 4, account deletion), and the access rules hold over the real API.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runJanitor } from '../../supabase/functions/_shared/janitor';
import { deleteAccount } from '../../supabase/functions/_shared/account';
import { adminClient, befriend, jpeg, member, removeUser, sql } from './local';

type M = Awaited<ReturnType<typeof member>>;
let alice: M, bob: M, carol: M, pat: M;

beforeAll(async () => {
  [alice, bob, carol, pat] = await Promise.all([member('Alice'), member('Bob'), member('Carol'), member('Pat', { active: false })]);
  await befriend(alice.id, bob.id);
});

afterAll(async () => {
  for (const m of [alice, bob, carol, pat]) if (m) await removeUser(m.id);
});

async function exists(bucket: string, path: string) {
  const [folder, name] = path.split('/');
  const { data } = await adminClient().storage.from(bucket).list(folder, { search: name });
  return (data ?? []).some((f) => f.name === name);
}

describe('uploads', () => {
  it('a member can upload only into their own folder', async () => {
    const own = await alice.client.storage.from('posts').upload(`${alice.id}/own.jpg`, jpeg(), { contentType: 'image/jpeg' });
    expect(own.error).toBeNull();
    const other = await alice.client.storage.from('posts').upload(`${bob.id}/sneaky.jpg`, jpeg(), { contentType: 'image/jpeg' });
    expect(other.error).not.toBeNull();
  });

  it('a pending applicant can upload a profile photo but not post', async () => {
    const avatar = await pat.client.storage.from('avatars').upload(`${pat.id}/me.jpg`, jpeg(), { contentType: 'image/jpeg' });
    expect(avatar.error).toBeNull();
    const post = await pat.client.storage.from('posts').upload(`${pat.id}/p.jpg`, jpeg(), { contentType: 'image/jpeg' });
    expect(post.error).not.toBeNull();
  });

  it('only allowed file types are accepted', async () => {
    const res = await alice.client.storage
      .from('posts')
      .upload(`${alice.id}/x.html`, new Blob(['<script>'], { type: 'text/html' }), { contentType: 'text/html' });
    expect(res.error).not.toBeNull();
  });
});

describe('rule 4: After Midnight files are deleted from Storage at expiry', () => {
  const path = () => `${alice.id}/night.jpg`;
  const thumb = () => `${alice.id}/night-thumb.jpg`;
  let postId: string;

  it('Alice posts After Midnight; her friend can open it, a stranger cannot', async () => {
    expect((await alice.client.storage.from('midnight').upload(path(), jpeg(), { contentType: 'image/jpeg' })).error).toBeNull();
    expect((await alice.client.storage.from('midnight').upload(thumb(), jpeg(), { contentType: 'image/jpeg' })).error).toBeNull();
    const { data, error } = await alice.client.rpc('create_midnight_post', {
      p_media_type: 'photo', p_media_path: path(), p_thumb_path: thumb(), p_caption: null,
    });
    expect(error).toBeNull();
    postId = data;
    expect((await bob.client.storage.from('midnight').download(path())).error).toBeNull();
    expect((await carol.client.storage.from('midnight').download(path())).error).not.toBeNull();
    expect((await carol.client.storage.from('midnight').createSignedUrl(path(), 60)).error).not.toBeNull();
  });

  it('after four hours the post is gone and so are both files', async () => {
    await sql(`update public.midnight_posts set created_at = now() - interval '4 hours 1 minute', expires_at = now() - interval '1 minute' where id = $1`, [postId]);
    await sql(`select private.expire_midnight_posts()`);
    expect((await bob.client.storage.from('midnight').download(path())).error).not.toBeNull();
    const result = await runJanitor(adminClient());
    expect(result.errors).toEqual([]);
    expect(result.deleted).toBeGreaterThanOrEqual(2);
    expect(await exists('midnight', path())).toBe(false);
    expect(await exists('midnight', thumb())).toBe(false);
    const rows = await sql(`select count(*)::int as n from storage.objects where bucket_id = 'midnight' and name like $1`, [`${alice.id}/%`]);
    expect(rows[0].n).toBe(0);
  });
});

describe('account deletion', () => {
  it('needs the typed confirmation', async () => {
    const outcome = await deleteAccount(adminClient() as any, carol.id, 'yes');
    expect(outcome).toEqual({ ok: false, status: 400, code: 'confirmation_required' });
  });

  it('never touches the founder account or its files', async () => {
    let founderId: string | undefined = (await sql(`select id from public.profiles where role = 'founder'`))[0]?.id;
    const temporary = !founderId;
    if (temporary) {
      await sql(`update public.profiles set role = 'founder' where id = $1`, [alice.id]);
      founderId = alice.id;
    }
    const path = `${founderId}/keep-${Date.now()}.jpg`;
    try {
      await adminClient().storage.from('avatars').upload(path, jpeg(), { contentType: 'image/jpeg' });
      const outcome = await deleteAccount(adminClient() as any, founderId!, 'DELETE');
      expect(outcome).toEqual({ ok: false, status: 403, code: 'founder_cannot_delete' });
      expect(await exists('avatars', path)).toBe(true);
    } finally {
      await adminClient().storage.from('avatars').remove([path]);
      if (temporary) await sql(`update public.profiles set role = 'member' where id = $1`, [alice.id]);
    }
  });

  it('removes the files, the data and the login', async () => {
    await carol.client.storage.from('avatars').upload(`${carol.id}/face.jpg`, jpeg(), { contentType: 'image/jpeg' });
    await carol.client.storage.from('posts').upload(`${carol.id}/a.jpg`, jpeg(), { contentType: 'image/jpeg' });
    const { error } = await carol.client.rpc('create_post', {
      p_media_type: 'photo', p_media_path: `${carol.id}/a.jpg`, p_thumb_path: null, p_caption: 'Hi', p_place_id: null, p_audience: 'all',
    });
    expect(error).toBeNull();
    const outcome = await deleteAccount(adminClient() as any, carol.id, 'DELETE');
    expect(outcome).toEqual({ ok: true, filesDeleted: 2 });
    expect(await exists('avatars', `${carol.id}/face.jpg`)).toBe(false);
    expect(await exists('posts', `${carol.id}/a.jpg`)).toBe(false);
    expect((await sql(`select count(*)::int as n from public.profiles where id = $1`, [carol.id]))[0].n).toBe(0);
    expect((await sql(`select count(*)::int as n from auth.users where id = $1`, [carol.id]))[0].n).toBe(0);
  });
});
