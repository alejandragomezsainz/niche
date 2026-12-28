-- Niché V1 — who may touch what. Applied last; later migrations must grant explicitly.
--
-- * anon (not signed in): reads the school/university and city lists, and public config.
-- * authenticated: READS tables (row level security decides which rows) and calls the
--   listed functions. It cannot insert, update or delete any table directly.
-- * service_role: the server's own jobs.

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges in schema private revoke execute on functions from public;

grant select on public.institutions, public.cities to anon, authenticated;

grant select on
  public.profiles, public.profile_private, public.member_locations, public.affiliations,
  public.friendships, public.blocks, public.notifications, public.invite_keys,
  public.vouches, public.reports, public.places,
  public.posts, public.post_likes, public.comments, public.midnight_posts,
  public.check_ins, public.points_ledger, public.weekly_plans, public.plan_responses,
  public.destinations, public.destination_going, public.wish_items, public.wish_votes
to authenticated;
-- application_recipients: no direct access at all (vouch cards come from list_vouch_requests).
-- An applicant reads their own application, but never who vouched for or accepted them (decided_by).
grant select (id, user_id, route, institution_id, year_from, year_to, university_id, professor_name,
              status, key_id, decided_at, decision_source, created_at)
  on public.applications to authenticated;

grant execute on function public.get_public_config() to anon, authenticated;

grant execute on function
  public.register_push_token(text, text),
  public.unregister_push_token(text),
  public.mark_notifications_read(),
  public.update_device_info(text),
  public.submit_application(text, text, date, public.application_route, integer, integer, integer, integer, text, text[]),
  public.ask_member_directly(text),
  public.withdraw_application(),
  public.list_vouch_requests(),
  public.respond_to_application(uuid, public.vouch_decision),
  public.my_keys_remaining(),
  public.create_key(),
  public.cancel_key(uuid),
  public.redeem_key(text, text, text, date, integer, integer, integer, integer, integer, integer),
  public.update_profile(text, text, text, text, text, text, text, boolean),
  public.set_city(integer),
  public.update_settings(text, public.location_sharing, jsonb, boolean, text),
  public.profile_summary(uuid),
  public.search_members(text),
  public.send_friend_request(uuid),
  public.respond_friend_request(uuid, boolean),
  public.remove_friend(uuid),
  public.list_friends(),
  public.list_friend_requests(),
  public.block_member(uuid),
  public.unblock_member(uuid),
  public.list_blocked(),
  public.create_post(public.media_type, text, text, text, uuid, public.post_audience),
  public.delete_post(uuid),
  public.toggle_like(uuid),
  public.add_comment(uuid, text),
  public.delete_comment(uuid),
  public.feed(timestamptz, integer, uuid),
  public.post_comments(uuid),
  public.create_midnight_post(public.media_type, text, text, text, boolean, uuid),
  public.delete_midnight_post(uuid),
  public.midnight_feed(),
  public.report_screenshot(uuid[]),
  public.report_content(public.report_target, uuid, text, text),
  public.check_in(uuid, double precision, double precision, double precision, boolean),
  public.my_progress(),
  public.friend_cities(),
  public.most_visited(),
  public.place_detail(uuid),
  public.current_plan(),
  public.respond_plan(uuid, boolean, boolean),
  public.destinations_ranked(),
  public.set_going(uuid, boolean),
  public.admin_applications(public.application_status),
  public.admin_decide_application(uuid, boolean),
  public.admin_reports(public.report_status),
  public.admin_resolve_report(uuid, text, text),
  public.admin_set_member_status(uuid, public.member_status),
  public.admin_members(text),
  public.admin_upsert_place(uuid, text, integer, public.place_kind, double precision, double precision, text, integer, integer, boolean, boolean),
  public.admin_publish_plan(integer, date, uuid, uuid, text, text, text, timestamptz, text, text),
  public.admin_upsert_destination(uuid, text, text, text, boolean),
  public.admin_check_ins(uuid),
  public.admin_reverse_check_in(uuid),
  public.admin_send_test_push(),
  public.wish_current(),
  public.wish_vote(uuid),
  public.admin_wish_items(date),
  public.admin_upsert_wish_item(date, integer, text, text),
  public.admin_delete_wish_item(uuid)
to authenticated;

grant execute on function
  public.bootstrap_founder(uuid, text, text, date),
  public.service_claim_storage_deletions(integer),
  public.service_complete_storage_deletions(bigint[], text),
  public.service_delete_account_data(uuid),
  public.service_create_sample_member(uuid, public.account_kind, text, text, date, integer, integer, integer, integer, integer),
  public.service_set_secret(text, text)
to service_role;

-- Private functions: members may run only the helpers that row level security policies and
-- SECURITY INVOKER functions call. Everything else (Vault secrets, activation, jobs) stays server-only.
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function
  private.account_kind(uuid),
  private.can_see_applicant_photo(uuid, text),
  private.can_see_friends_content(uuid, uuid),
  private.can_see_location(uuid, uuid),
  private.can_see_user(uuid, uuid),
  private.cfg_int(text),
  private.founder_can_review(text, text),
  private.is_active(uuid),
  private.is_founder(uuid),
  private.local_week_start(text),
  private.notify_screenshot(uuid, uuid),
  private.wish_week(timestamptz)
to authenticated;
grant execute on all functions in schema private to service_role;
