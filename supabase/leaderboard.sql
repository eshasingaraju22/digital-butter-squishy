-- Run once in the project's SQL Editor. Only the four RPCs are public;
-- browser clients cannot read tokens or access the underlying table.
begin;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.butter_scores (
  token_hash text primary key,
  nickname text,
  score integer not null default 0 check (score between 0 and 100000000),
  active boolean not null default true,
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (nickname is null or nickname ~ '^[A-Za-z0-9][A-Za-z0-9 _.-]{1,19}$')
);
alter table public.butter_scores enable row level security;
revoke all on public.butter_scores from public, anon, authenticated;
create unique index if not exists butter_nickname_unique
  on public.butter_scores (lower(nickname)) where active;
create index if not exists butter_ranking
  on public.butter_scores (score desc, joined_at, token_hash) where active;

create or replace function public.butter_board(p_token text default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  with ranked as (
    select nickname, score,
      row_number() over (order by score desc, joined_at, token_hash) as rank,
      coalesce(token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex'), false) as is_you
    from public.butter_scores where active
  )
  select jsonb_build_object(
    'entries', coalesce((select jsonb_agg(to_jsonb(r) order by rank)
      from (select * from ranked order by rank limit 20) r), '[]'::jsonb),
    'player', (select to_jsonb(r) from ranked r where is_you)
  );
$$;

create or replace function public.butter_join(p_token text, p_nickname text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare h text;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid player token' using errcode = '22023';
  end if;
  p_nickname := btrim(p_nickname);
  if p_nickname is null or p_nickname !~ '^[A-Za-z0-9][A-Za-z0-9 _.-]{1,19}$' then
    raise exception 'Choose a nickname with 2–20 letters, numbers, spaces, dots, dashes or underscores.' using errcode = '22023';
  end if;
  h := encode(extensions.digest(p_token, 'sha256'), 'hex');
  insert into public.butter_scores as s (token_hash, nickname)
    values (h, p_nickname)
    on conflict (token_hash) do update set
      nickname = excluded.nickname, active = true,
      score = case when s.active then s.score else 0 end,
      joined_at = case when s.active then s.joined_at else now() end,
      updated_at = case when s.active then s.updated_at else now() end;
  return public.butter_board(p_token);
end;
$$;

create or replace function public.butter_sync(p_token text, p_score integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare h text; player public.butter_scores; allowance integer;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{64}$' or p_score is null or p_score < 0 or p_score > 100000000 then
    raise exception 'Invalid score' using errcode = '22023';
  end if;
  h := encode(extensions.digest(p_token, 'sha256'), 'hex');
  select * into player from public.butter_scores where token_hash = h and active for update;
  if not found then raise exception 'Join the leaderboard first' using errcode = 'P0002'; end if;
  -- A generous human speed limit; client-side toys cannot be cheat-proof.
  allowance := least(100000000, floor(extract(epoch from (clock_timestamp() - player.updated_at)) * 12) + 12)::integer;
  if p_score > player.score + allowance then
    raise exception 'Score arrived too quickly. Try again in a moment.' using errcode = '22023';
  end if;
  if p_score > player.score then
    update public.butter_scores set score = p_score, updated_at = clock_timestamp() where token_hash = h;
  end if;
  return public.butter_board(p_token);
end;
$$;

create or replace function public.butter_leave(p_token text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  -- Remove public data immediately. Keep only the hash so retries are harmless.
  update public.butter_scores set active = false, nickname = null, score = 0, updated_at = now()
    where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  return true;
end;
$$;

revoke all on function public.butter_board(text) from public;
revoke all on function public.butter_join(text, text) from public;
revoke all on function public.butter_sync(text, integer) from public;
revoke all on function public.butter_leave(text) from public;
grant execute on function public.butter_board(text) to anon, authenticated;
grant execute on function public.butter_join(text, text) to anon, authenticated;
grant execute on function public.butter_sync(text, integer) to anon, authenticated;
grant execute on function public.butter_leave(text) to anon, authenticated;
commit;
