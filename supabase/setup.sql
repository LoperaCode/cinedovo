create table if not exists public.cinedovo_movies (
    id bigint generated always as identity primary key,
    title text not null check (char_length(btrim(title)) between 1 and 120),
    title_key text not null unique,
    created_at timestamptz not null default now()
);

alter table public.cinedovo_movies enable row level security;
revoke all on table public.cinedovo_movies from anon, authenticated;
grant select on table public.cinedovo_movies to service_role;

create table if not exists public.cinedovo_add_attempts (
    ip_hash text primary key,
    window_started_at timestamptz not null default now(),
    attempts integer not null default 1 check (attempts > 0)
);

alter table public.cinedovo_add_attempts enable row level security;
revoke all on table public.cinedovo_add_attempts from anon, authenticated;
grant insert, select, update on table public.cinedovo_add_attempts to service_role;

create or replace function public.cinedovo_add_movie(p_title text)
returns table (id bigint, title text, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
    return query
    insert into public.cinedovo_movies as existing (title, title_key)
    values (btrim(p_title), lower(btrim(p_title)))
    on conflict (title_key) do nothing
    returning existing.id, existing.title, existing.created_at;
end;
$$;

revoke all on function public.cinedovo_add_movie(text) from public, anon, authenticated;
grant execute on function public.cinedovo_add_movie(text) to service_role;

create or replace function public.cinedovo_update_movie(p_id bigint, p_title text)
returns table (id bigint, title text, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
    return query
    update public.cinedovo_movies as existing
    set title = btrim(p_title),
        title_key = lower(btrim(p_title))
    where existing.id = p_id
    returning existing.id, existing.title, existing.created_at;
end;
$$;

revoke all on function public.cinedovo_update_movie(bigint, text) from public, anon, authenticated;
grant execute on function public.cinedovo_update_movie(bigint, text) to service_role;

create table if not exists public.cinedovo_tmdb_matches (
    movie_key text primary key check (char_length(btrim(movie_key)) between 1 and 120),
    tmdb_id bigint not null check (tmdb_id > 0),
    search_query text not null check (char_length(btrim(search_query)) between 1 and 120),
    updated_at timestamptz not null default now()
);

alter table public.cinedovo_tmdb_matches
    add column if not exists search_query text;
update public.cinedovo_tmdb_matches
    set search_query = movie_key
    where search_query is null;
alter table public.cinedovo_tmdb_matches
    alter column search_query set not null;

alter table public.cinedovo_tmdb_matches enable row level security;
revoke all on table public.cinedovo_tmdb_matches from anon, authenticated;
grant select on table public.cinedovo_tmdb_matches to service_role;

create or replace function public.cinedovo_set_tmdb_match(p_movie_key text, p_tmdb_id bigint, p_search_query text)
returns table (movie_key text, tmdb_id bigint, search_query text)
language plpgsql
security definer
set search_path = ''
as $$
begin
    return query
    insert into public.cinedovo_tmdb_matches as existing (movie_key, tmdb_id, search_query)
    values (btrim(p_movie_key), p_tmdb_id, btrim(p_search_query))
    on conflict on constraint cinedovo_tmdb_matches_pkey do update
    set tmdb_id = excluded.tmdb_id,
        search_query = excluded.search_query,
        updated_at = now()
    returning existing.movie_key, existing.tmdb_id, existing.search_query;
end;
$$;

revoke all on function public.cinedovo_set_tmdb_match(text, bigint, text) from public, anon, authenticated;
grant execute on function public.cinedovo_set_tmdb_match(text, bigint, text) to service_role;

create table if not exists public.cinedovo_movie_views (
    movie_key text primary key check (char_length(btrim(movie_key)) between 1 and 120),
    watched boolean not null,
    updated_at timestamptz not null default now()
);

alter table public.cinedovo_movie_views enable row level security;
revoke all on table public.cinedovo_movie_views from anon, authenticated;
grant select on table public.cinedovo_movie_views to service_role;

create or replace function public.cinedovo_set_movie_watched(p_movie_key text, p_watched boolean)
returns table (movie_key text, watched boolean)
language plpgsql
security definer
set search_path = ''
as $$
begin
    return query
    insert into public.cinedovo_movie_views as existing (movie_key, watched)
    values (btrim(p_movie_key), p_watched)
    on conflict on constraint cinedovo_movie_views_pkey do update
    set watched = excluded.watched,
        updated_at = now()
    returning existing.movie_key, existing.watched;
end;
$$;

revoke all on function public.cinedovo_set_movie_watched(text, boolean) from public, anon, authenticated;
grant execute on function public.cinedovo_set_movie_watched(text, boolean) to service_role;

create or replace function public.cinedovo_migrate_movie_views(p_movie_keys text[])
returns table (movie_key text, watched boolean)
language plpgsql
security definer
set search_path = ''
as $$
begin
    return query
    insert into public.cinedovo_movie_views as existing (movie_key, watched)
    select distinct btrim(input.movie_key), true
    from unnest(p_movie_keys) as input(movie_key)
    where char_length(btrim(input.movie_key)) between 1 and 120
    on conflict on constraint cinedovo_movie_views_pkey do nothing
    returning existing.movie_key, existing.watched;
end;
$$;

revoke all on function public.cinedovo_migrate_movie_views(text[]) from public, anon, authenticated;
grant execute on function public.cinedovo_migrate_movie_views(text[]) to service_role;

create table if not exists public.cinedovo_movie_ratings (
    movie_key text not null check (char_length(btrim(movie_key)) between 1 and 120),
    rater text not null check (rater in ('Esther', 'Álex')),
    score numeric(4, 2) not null check (score between 1 and 10),
    updated_at timestamptz not null default now(),
    primary key (movie_key, rater)
);

alter table public.cinedovo_movie_ratings enable row level security;
revoke all on table public.cinedovo_movie_ratings from anon, authenticated;
grant select on table public.cinedovo_movie_ratings to service_role;

alter table public.cinedovo_movie_ratings
    alter column score type numeric(4, 2) using score::numeric(4, 2);

drop function if exists public.cinedovo_set_movie_rating(text, text, integer);
create or replace function public.cinedovo_set_movie_rating(p_movie_key text, p_rater text, p_score numeric)
returns table (movie_key text, rater text, score numeric)
language plpgsql
security definer
set search_path = ''
as $$
begin
    return query
    insert into public.cinedovo_movie_ratings as existing (movie_key, rater, score)
    values (btrim(p_movie_key), p_rater, p_score)
    on conflict on constraint cinedovo_movie_ratings_pkey do update
    set score = excluded.score,
        updated_at = now()
    returning existing.movie_key, existing.rater, existing.score;
end;
$$;

revoke all on function public.cinedovo_set_movie_rating(text, text, numeric) from public, anon, authenticated;
grant execute on function public.cinedovo_set_movie_rating(text, text, numeric) to service_role;

create or replace function public.cinedovo_update_movie(
    p_id bigint,
    p_title text,
    p_old_movie_key text,
    p_new_movie_key text
)
returns table (id bigint, title text, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
    update public.cinedovo_movies as existing
    set title = btrim(p_title),
        title_key = lower(btrim(p_title))
    where existing.id = p_id;
    if not found then
        return;
    end if;

    if p_old_movie_key is not null
        and p_new_movie_key is not null
        and p_old_movie_key <> p_new_movie_key then
        insert into public.cinedovo_movie_views as existing (movie_key, watched)
        select p_new_movie_key, source.watched
        from public.cinedovo_movie_views as source
        where source.movie_key = p_old_movie_key
        on conflict on constraint cinedovo_movie_views_pkey do nothing;
        delete from public.cinedovo_movie_views
        where movie_key = p_old_movie_key;

        insert into public.cinedovo_movie_ratings as existing (movie_key, rater, score)
        select p_new_movie_key, source.rater, source.score
        from public.cinedovo_movie_ratings as source
        where source.movie_key = p_old_movie_key
        on conflict on constraint cinedovo_movie_ratings_pkey do nothing;
        delete from public.cinedovo_movie_ratings
        where movie_key = p_old_movie_key;

        insert into public.cinedovo_tmdb_matches as existing (movie_key, tmdb_id, search_query)
        select p_new_movie_key, source.tmdb_id, source.search_query
        from public.cinedovo_tmdb_matches as source
        where source.movie_key = p_old_movie_key
        on conflict on constraint cinedovo_tmdb_matches_pkey do nothing;
        delete from public.cinedovo_tmdb_matches
        where movie_key = p_old_movie_key;
    end if;

    return query
    select existing.id, existing.title, existing.created_at
    from public.cinedovo_movies as existing
    where existing.id = p_id;
end;
$$;

revoke all on function public.cinedovo_update_movie(bigint, text, text, text) from public, anon, authenticated;
grant execute on function public.cinedovo_update_movie(bigint, text, text, text) to service_role;

create or replace function public.cinedovo_consume_add_attempt(p_ip_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
    current_attempts integer;
begin
    insert into public.cinedovo_add_attempts as existing (ip_hash, window_started_at, attempts)
    values (p_ip_hash, now(), 1)
    on conflict (ip_hash) do update
    set window_started_at = case
            when existing.window_started_at <= now() - interval '15 minutes' then now()
            else existing.window_started_at
        end,
        attempts = case
            when existing.window_started_at <= now() - interval '15 minutes' then 1
            else existing.attempts + 1
        end
    returning attempts into current_attempts;

    return current_attempts <= 5;
end;
$$;

revoke all on function public.cinedovo_consume_add_attempt(text) from public, anon, authenticated;
grant execute on function public.cinedovo_consume_add_attempt(text) to service_role;
