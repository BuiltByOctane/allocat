-- AI Premium: every AI feature is Premium (user decision, 2026-12-21).
-- Premium is granted per account by an admin until billing exists; free
-- accounts get one small try per feature. Spec:
-- docs/superpowers/specs/2026-12-21-ai-premium-and-planner-design.md (Part 1).
--
-- Every table here is written only by the service role (admin actions and the
-- two RPCs below). Users may read their own entitlement and trial rows so the
-- app can show locked cards. The RPCs are security definer with EXECUTE
-- revoked from public/anon/authenticated, the same lockdown as
-- increment_ai_usage. The older `ai_usage (user_id, day, count)` table stays
-- as a plain message counter; the cost log below is separate on purpose.

-- ─────────────────────────────────────────────────────────────────────────────
-- Who is Premium
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.ai_entitlements (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  premium    boolean not null default false,
  source     text not null default 'admin' check (source in ('admin')),
  granted_at timestamptz,
  granted_by text,
  note       text,
  updated_at timestamptz not null default now()
);

alter table public.ai_entitlements enable row level security;

drop policy if exists "ai_entitlements_select_own" on public.ai_entitlements;
create policy "ai_entitlements_select_own" on public.ai_entitlements
  for select using (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- Free tries: chat 5 messages, voice 1 recording, bill 1 document
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.ai_trials (
  user_id       uuid not null references auth.users (id) on delete cascade,
  feature       text not null check (feature in ('chat', 'voice', 'bill')),
  used          int not null default 0,
  ref           text,
  first_used_at timestamptz,
  primary key (user_id, feature)
);

alter table public.ai_trials enable row level security;

drop policy if exists "ai_trials_select_own" on public.ai_trials;
create policy "ai_trials_select_own" on public.ai_trials
  for select using (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- Cost log (admin only): tokens per user, day, feature and model
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.ai_cost_log (
  user_id            uuid not null references auth.users (id) on delete cascade,
  day                date not null,
  feature            text not null,
  model              text not null,
  requests           int not null default 0,
  input_tokens       bigint not null default 0,
  output_tokens      bigint not null default 0,
  cache_read_tokens  bigint not null default 0,
  cache_write_tokens bigint not null default 0,
  audio_seconds      int not null default 0,
  primary key (user_id, day, feature, model)
);

alter table public.ai_cost_log enable row level security;
-- Zero policies: service role only.

create index if not exists ai_cost_log_day_idx on public.ai_cost_log (day desc);

-- ─────────────────────────────────────────────────────────────────────────────
-- take_ai_trial: one atomic decision per call.
--   * the same recording or document (non-null ref) passes without counting
--   * otherwise a use counts while under the limit
-- The final UPDATE ... WHERE used < limit decides, so two racing requests can
-- never both take the last try.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.take_ai_trial(
  p_user uuid,
  p_feature text,
  p_limit int,
  p_ref text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ok boolean;
begin
  insert into public.ai_trials (user_id, feature)
  values (p_user, p_feature)
  on conflict (user_id, feature) do nothing;

  if p_ref is not null and exists (
    select 1 from public.ai_trials
    where user_id = p_user and feature = p_feature and ref = p_ref
  ) then
    return true;
  end if;

  update public.ai_trials
  set used = used + 1,
      ref = p_ref,
      first_used_at = coalesce(first_used_at, now())
  where user_id = p_user and feature = p_feature and used < p_limit
  returning true into v_ok;

  return coalesce(v_ok, false);
end;
$$;

revoke all on function public.take_ai_trial(uuid, text, int, text) from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- record_ai_cost: add one request's usage to today's row.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.record_ai_cost(
  p_user uuid,
  p_feature text,
  p_model text,
  p_input bigint,
  p_output bigint,
  p_cache_read bigint,
  p_cache_write bigint,
  p_audio_seconds int
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.ai_cost_log as l (
    user_id, day, feature, model, requests,
    input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, audio_seconds
  )
  values (
    p_user, (now() at time zone 'utc')::date, p_feature, p_model, 1,
    coalesce(p_input, 0), coalesce(p_output, 0), coalesce(p_cache_read, 0),
    coalesce(p_cache_write, 0), coalesce(p_audio_seconds, 0)
  )
  on conflict (user_id, day, feature, model) do update set
    requests           = l.requests + 1,
    input_tokens       = l.input_tokens + excluded.input_tokens,
    output_tokens      = l.output_tokens + excluded.output_tokens,
    cache_read_tokens  = l.cache_read_tokens + excluded.cache_read_tokens,
    cache_write_tokens = l.cache_write_tokens + excluded.cache_write_tokens,
    audio_seconds      = l.audio_seconds + excluded.audio_seconds;
end;
$$;

revoke all on function public.record_ai_cost(uuid, text, text, bigint, bigint, bigint, bigint, int)
  from public, anon, authenticated;
