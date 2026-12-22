-- Fireside update 6: SECURITY HARDENING (penetration-test fixes). Run after updates 1-5. Safe to re-run.

-- CRITICAL 1: anyone could call push_notification() and forge notifications as any user.
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and (p.proname in ('push_notification','sync_notifications','post_analytics','my_analytics') or p.proname like 'community\_%') loop
    if f.proname = 'push_notification' then execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    elsif f.proname not in ('community_is_member','community_is_mod','community_can_view') then
      execute format('revoke execute on function %s from public, anon', f.sig);
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

-- CRITICAL 2: communities_v was writable, letting anyone rewrite or delete communities.
-- NOTE FOR LATER: Supabase grants ALL on new objects to anon. Revoke writes on every new view.
do $$ declare v record; t record; begin
  for v in select viewname from pg_views where schemaname = 'public' loop
    execute format('revoke insert, update, delete, truncate on public.%I from public, anon, authenticated', v.viewname); end loop;
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('revoke truncate, references, trigger on public.%I from public, anon, authenticated', t.tablename); end loop;
end $$;

-- Pending and banned members are only visible to themselves and moderators
drop policy if exists members_select on public.community_members;
create policy members_select on public.community_members for select using (
  user_id = auth.uid() or public.community_is_mod(community_id) or (status = 'active' and public.community_can_view(community_id)));

-- Can't quote a post you can't see
drop policy if exists posts_quote_visible on public.posts;
create policy posts_quote_visible on public.posts as restrictive for insert with check (quote_of is null or public.post_visible(quote_of));

-- Users can't give themselves staff / verified (security-definer functions still can)
create or replace function public.profiles_guard() returns trigger language plpgsql as $$
declare k text;
begin
  if current_user in ('anon','authenticated') then
    foreach k in array array['staff','verified','email_verified','is_admin','role'] loop
      if (tg_op = 'UPDATE' and (to_jsonb(new)->k) is distinct from (to_jsonb(old)->k))
         or (tg_op = 'INSERT' and (to_jsonb(new)->>k) in ('true','admin','staff')) then
        raise exception 'You cannot change %.', k; end if;
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before insert or update on public.profiles for each row execute function public.profiles_guard();

-- Authors can't clear a moderation mark
create or replace function public.posts_moderation_guard() returns trigger language plpgsql as $$
begin
  if current_user in ('anon','authenticated') and (to_jsonb(new)->'moderated_at') is distinct from (to_jsonb(old)->'moderated_at')
     and not public.is_staff() then raise exception 'Only staff can change moderation.'; end if;
  return new;
end $$;
drop trigger if exists posts_moderation_guard on public.posts;
create trigger posts_moderation_guard before update on public.posts for each row execute function public.posts_moderation_guard();

-- Flood limits (tune the numbers here)
create or replace function public.rate_limit() returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  execute format('select count(*) from public.%I where user_id = $1 and created_at > now() - interval ''1 minute''', tg_table_name) into n using new.user_id;
  if n >= tg_argv[0]::int then raise exception 'You are doing that too fast. Wait a minute.'; end if;
  if tg_table_name = 'posts' and char_length(to_jsonb(new)->>'body') > 5000 then raise exception 'That post is too long.'; end if;
  new.created_at := now();   -- clients can't backdate to dodge the limit
  return new;
end $$;
do $$ declare r record; begin
  for r in select * from (values ('posts', 12), ('post_reactions', 60), ('reposts', 30)) v(tbl, lim) loop
    if exists (select 1 from information_schema.columns where table_schema='public' and table_name=r.tbl and column_name='created_at') then
      execute format('drop trigger if exists rate_limit on public.%I', r.tbl);
      execute format('create trigger rate_limit before insert on public.%I for each row execute function public.rate_limit(%s)', r.tbl, r.lim);
    end if;
  end loop;
end $$;

-- AUDIT (result grid): review every row. These come from setup SQL this update can't see.
select 'table WITHOUT row level security' as finding, c.relname::text as object
from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
union all
select 'security definer function callable while signed out', p.oid::regprocedure::text
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosecdef and p.prorettype <> 'trigger'::regtype and has_function_privilege('anon', p.oid, 'execute');
