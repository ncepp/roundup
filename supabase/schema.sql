-- ROUNDUP: comptes cloud, amis et statistiques synchronisees
-- Supabase > SQL Editor > New query > coller ce fichier > Run.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  display_name text not null default 'Sportif',
  share_stats boolean not null default true,
  points integer not null default 0,
  created_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,20}$')
);

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  constraint friendships_not_self check (requester_id <> addressee_id)
);

create unique index if not exists friendships_unique_pair
on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));


-- Relations coach-eleve : le coach envoie une demande et l'eleve doit accepter.
create table if not exists public.coach_links (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.profiles(id) on delete cascade,
  athlete_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  constraint coach_links_not_self check (coach_id <> athlete_id),
  unique (coach_id, athlete_id)
);

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  local_id text not null,
  sport text not null default 'Autre',
  session_type text not null default 'Entrainement',
  session_date date not null default current_date,
  duration integer not null default 0 check (duration >= 0),
  intensity integer not null default 0 check (intensity between 0 and 10),
  notes text not null default '',
  created_at timestamptz not null default now(),
  unique(user_id, local_id)
);

alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.sessions enable row level security;

alter table public.coach_links enable row level security;

-- Droits explicites pour l'API Data : les politiques RLS filtrent ensuite les lignes.
revoke all on public.profiles, public.friendships, public.sessions, public.coach_links from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, share_stats) on public.profiles to authenticated;
grant select, insert, delete on public.friendships to authenticated;
grant update (status) on public.friendships to authenticated;
grant select, insert, update, delete on public.sessions to authenticated;
grant select, insert, delete on public.coach_links to authenticated;
grant update (status) on public.coach_links to authenticated;

drop policy if exists "Participants read coach links" on public.coach_links;
create policy "Participants read coach links"
on public.coach_links for select to authenticated
using (coach_id = (select auth.uid()) or athlete_id = (select auth.uid()));

drop policy if exists "Coaches send own pending requests" on public.coach_links;
create policy "Coaches send own pending requests"
on public.coach_links for insert to authenticated
with check (coach_id = (select auth.uid()) and status = 'pending' and coach_id <> athlete_id);

revoke update on public.coach_links from authenticated;
grant update (status) on public.coach_links to authenticated;

drop policy if exists "Athletes answer coach requests" on public.coach_links;
create policy "Athletes answer coach requests"
on public.coach_links for update to authenticated
using (athlete_id = (select auth.uid()) and status = 'pending')
with check (athlete_id = (select auth.uid()) and status in ('accepted','declined'));

drop policy if exists "Participants delete coach links" on public.coach_links;
create policy "Participants delete coach links"
on public.coach_links for delete to authenticated
using (coach_id = (select auth.uid()) or athlete_id = (select auth.uid()));

create index if not exists coach_links_athlete_status_idx on public.coach_links (athlete_id, status);
create index if not exists coach_links_coach_status_idx on public.coach_links (coach_id, status);

-- Un eleve accepte autorise son coach a consulter ses seances.
drop policy if exists "Read own and shared friends sessions" on public.sessions;
drop policy if exists "Read own, shared friends and coach sessions" on public.sessions;
create policy "Read own, shared friends and coach sessions"
on public.sessions for select to authenticated
using (
  user_id = (select auth.uid())
  or (
    exists (select 1 from public.profiles p where p.id = sessions.user_id and p.share_stats = true)
    and exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and ((f.requester_id = (select auth.uid()) and f.addressee_id = sessions.user_id)
          or (f.addressee_id = (select auth.uid()) and f.requester_id = sessions.user_id))
    )
  )
  or exists (
    select 1 from public.coach_links c
    where c.status = 'accepted' and c.coach_id = (select auth.uid())
      and c.athlete_id = sessions.user_id
  )
);



-- Les profils ne contiennent que des informations publiques (aucun e-mail ni mot de passe).
drop policy if exists "Signed-in users can find profiles" on public.profiles;
create policy "Signed-in users can find profiles"
on public.profiles for select to authenticated using (true);

drop policy if exists "Users update safe profile fields" on public.profiles;
create policy "Users update safe profile fields"
on public.profiles for update to authenticated
using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Interdire la modification du pseudo et des points depuis le navigateur.
revoke update on public.profiles from authenticated;
grant update (display_name, share_stats) on public.profiles to authenticated;

drop policy if exists "Participants read friendship rows" on public.friendships;
create policy "Participants read friendship rows"
on public.friendships for select to authenticated
using (requester_id = (select auth.uid()) or addressee_id = (select auth.uid()));

drop policy if exists "Users send own pending requests" on public.friendships;
create policy "Users send own pending requests"
on public.friendships for insert to authenticated
with check (requester_id = (select auth.uid()) and status = 'pending' and requester_id <> addressee_id);

-- Seul le statut peut être modifié lors de l'acceptation/refus d'une demande.
revoke update on public.friendships from authenticated;
grant update (status) on public.friendships to authenticated;

drop policy if exists "Recipient can answer request" on public.friendships;
create policy "Recipient can answer request"
on public.friendships for update to authenticated
using (addressee_id = (select auth.uid()) and status = 'pending')
with check (addressee_id = (select auth.uid()) and status in ('accepted','declined'));

drop policy if exists "Participants delete friendship" on public.friendships;
create policy "Participants delete friendship"
on public.friendships for delete to authenticated
using (requester_id = (select auth.uid()) or addressee_id = (select auth.uid()));


drop policy if exists "Insert own sessions" on public.sessions;
create policy "Insert own sessions" on public.sessions for insert to authenticated
with check (user_id = (select auth.uid()));

drop policy if exists "Update own sessions" on public.sessions;
create policy "Update own sessions" on public.sessions for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "Delete own sessions" on public.sessions;
create policy "Delete own sessions" on public.sessions for delete to authenticated
using (user_id = (select auth.uid()));

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.handle_new_roundup_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $function$
declare
  chosen_username text;
  chosen_name text;
begin
  chosen_username := lower(coalesce(new.raw_user_meta_data ->> 'username', ''));
  chosen_name := coalesce(new.raw_user_meta_data ->> 'display_name', 'Sportif');
  if chosen_username !~ '^[a-z0-9_]{3,20}$' then
    chosen_username := 'sportif_' || substr(replace(new.id::text, '-', ''), 1, 10);
  end if;
  insert into public.profiles (id, username, display_name)
  values (new.id, chosen_username, chosen_name)
  on conflict (id) do nothing;
  return new;
end;
$function$;
revoke all on function private.handle_new_roundup_user() from public, anon, authenticated;

drop trigger if exists on_roundup_user_created on auth.users;
create trigger on_roundup_user_created after insert on auth.users
for each row execute procedure private.handle_new_roundup_user();

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='sessions') then
    alter publication supabase_realtime add table public.sessions;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='friendships') then
    alter publication supabase_realtime add table public.friendships;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='profiles') then
    alter publication supabase_realtime add table public.profiles;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='coach_links') then
    alter publication supabase_realtime add table public.coach_links;
  end if;
end $$;

-- ROUNDUP CLUB : fil d'activite, likes et commentaires.
create table if not exists public.activity_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid not null unique references public.sessions(id) on delete cascade,
  caption text not null default '',
  created_at timestamptz not null default now(),
  constraint activity_posts_caption_length check (char_length(caption) <= 280)
);
create table if not exists public.activity_likes (
  post_id uuid not null references public.activity_posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create table if not exists public.activity_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.activity_posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 280),
  created_at timestamptz not null default now()
);
alter table public.activity_posts enable row level security;
alter table public.activity_likes enable row level security;
alter table public.activity_comments enable row level security;
revoke all on public.activity_posts, public.activity_likes, public.activity_comments from anon, authenticated;
grant select, insert, delete on public.activity_posts to authenticated;
grant select, insert, delete on public.activity_likes to authenticated;
grant select, insert, delete on public.activity_comments to authenticated;
create index if not exists activity_posts_created_idx on public.activity_posts (created_at desc);
create index if not exists activity_posts_user_idx on public.activity_posts (user_id, created_at desc);
create index if not exists activity_likes_post_idx on public.activity_likes (post_id);
create index if not exists activity_comments_post_idx on public.activity_comments (post_id, created_at);

drop policy if exists "Visible activity posts" on public.activity_posts;
create policy "Visible activity posts" on public.activity_posts for select to authenticated
using (
  user_id = (select auth.uid())
  or (
    exists (select 1 from public.profiles p where p.id = activity_posts.user_id and p.share_stats = true)
    and exists (
      select 1 from public.friendships f where f.status = 'accepted'
      and ((f.requester_id = (select auth.uid()) and f.addressee_id = activity_posts.user_id)
        or (f.addressee_id = (select auth.uid()) and f.requester_id = activity_posts.user_id))
    )
  )
  or exists (
    select 1 from public.coach_links c where c.status = 'accepted'
    and c.coach_id = (select auth.uid()) and c.athlete_id = activity_posts.user_id
  )
);
drop policy if exists "Users publish own session activity" on public.activity_posts;
create policy "Users publish own session activity" on public.activity_posts for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.sessions s where s.id = session_id and s.user_id = (select auth.uid()))
);
drop policy if exists "Users delete own activity posts" on public.activity_posts;
create policy "Users delete own activity posts" on public.activity_posts for delete to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "Read likes on visible posts" on public.activity_likes;
create policy "Read likes on visible posts" on public.activity_likes for select to authenticated
using (exists (select 1 from public.activity_posts p where p.id = post_id));
drop policy if exists "Like visible posts as self" on public.activity_likes;
create policy "Like visible posts as self" on public.activity_likes for insert to authenticated
with check (user_id = (select auth.uid()) and exists (select 1 from public.activity_posts p where p.id = post_id));
drop policy if exists "Remove own likes" on public.activity_likes;
create policy "Remove own likes" on public.activity_likes for delete to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "Read comments on visible posts" on public.activity_comments;
create policy "Read comments on visible posts" on public.activity_comments for select to authenticated
using (exists (select 1 from public.activity_posts p where p.id = post_id));
drop policy if exists "Comment on visible posts as self" on public.activity_comments;
create policy "Comment on visible posts as self" on public.activity_comments for insert to authenticated
with check (user_id = (select auth.uid()) and exists (select 1 from public.activity_posts p where p.id = post_id));
drop policy if exists "Delete own comments" on public.activity_comments;
create policy "Delete own comments" on public.activity_comments for delete to authenticated
using (user_id = (select auth.uid()));

do $feed$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='activity_posts') then
    alter publication supabase_realtime add table public.activity_posts;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='activity_likes') then
    alter publication supabase_realtime add table public.activity_likes;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='activity_comments') then
    alter publication supabase_realtime add table public.activity_comments;
  end if;
end
$feed$;


-- ROUNDUP TRAINING + MESSAGING
-- Migration applied to Supabase: roundup_training_and_messaging
-- Coach-only writes require an accepted coach_links relationship.
create table if not exists public.training_programs (
 id uuid primary key default gen_random_uuid(), coach_id uuid not null references public.profiles(id) on delete cascade,
 athlete_id uuid not null references public.profiles(id) on delete cascade,
 title text not null check(char_length(title) between 2 and 100), description text not null default '',
 starts_on date, ends_on date, status text not null default 'active' check(status in ('draft','active','completed','archived')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), check(coach_id<>athlete_id)
);
create table if not exists public.program_exercises (
 id uuid primary key default gen_random_uuid(), program_id uuid not null references public.training_programs(id) on delete cascade,
 title text not null check(char_length(title) between 2 and 120), instructions text not null default '',
 sport text not null default 'Autre', target_sets integer, target_reps text not null default '',
 target_duration_minutes integer, scheduled_for date, sort_order integer not null default 0, created_at timestamptz not null default now()
);
create table if not exists public.exercise_completions (
 id uuid primary key default gen_random_uuid(), exercise_id uuid not null references public.program_exercises(id) on delete cascade,
 athlete_id uuid not null references public.profiles(id) on delete cascade, completed boolean not null default false,
 athlete_note text not null default '', completed_at timestamptz, updated_at timestamptz not null default now(), unique(exercise_id,athlete_id)
);
create table if not exists public.athlete_goals (
 id uuid primary key default gen_random_uuid(), coach_id uuid not null references public.profiles(id) on delete cascade,
 athlete_id uuid not null references public.profiles(id) on delete cascade, title text not null,
 description text not null default '', metric text not null default 'Séances', target_value numeric not null check(target_value>0),
 unit text not null default '', due_date date, created_at timestamptz not null default now(), check(coach_id<>athlete_id)
);
create table if not exists public.goal_updates (
 id uuid primary key default gen_random_uuid(), goal_id uuid not null references public.athlete_goals(id) on delete cascade,
 athlete_id uuid not null references public.profiles(id) on delete cascade, current_value numeric not null default 0,
 note text not null default '', created_at timestamptz not null default now()
);
create table if not exists public.session_feedback (
 id uuid primary key default gen_random_uuid(), session_id uuid not null references public.sessions(id) on delete cascade,
 coach_id uuid not null references public.profiles(id) on delete cascade, athlete_id uuid not null references public.profiles(id) on delete cascade,
 comment text not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(session_id,coach_id)
);
create table if not exists public.conversations (
 id uuid primary key default gen_random_uuid(), kind text not null default 'group' check(kind in ('direct','group')),
 title text not null default '', created_by uuid not null references public.profiles(id) on delete cascade,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.conversation_members (
 conversation_id uuid not null references public.conversations(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade, role text not null default 'member',
 joined_at timestamptz not null default now(), primary key(conversation_id,user_id)
);
create table if not exists public.messages (
 id uuid primary key default gen_random_uuid(), conversation_id uuid not null references public.conversations(id) on delete cascade,
 sender_id uuid not null references public.profiles(id) on delete cascade, content text not null check(char_length(content) between 1 and 4000),
 created_at timestamptz not null default now(), edited_at timestamptz
);

alter table public.training_programs enable row level security;
alter table public.program_exercises enable row level security;
alter table public.exercise_completions enable row level security;
alter table public.athlete_goals enable row level security;
alter table public.goal_updates enable row level security;
alter table public.session_feedback enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;

grant usage on schema private to authenticated;
grant select,insert,update,delete on public.training_programs,public.program_exercises,public.exercise_completions,
 public.athlete_goals,public.goal_updates,public.session_feedback,public.conversations,public.conversation_members,public.messages to authenticated;

-- The detailed RLS policies are installed in the named Supabase migrations.
-- Conversation membership helper functions run as the database owner but always bind access to auth.uid().
