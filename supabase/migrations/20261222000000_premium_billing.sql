-- AlloCat Premium billing: Google Play subscriptions and credit packs (through
-- Adapty), and the credits every AI action spends.
-- Deploy BEFORE the web build: Premium AI requests call take_ai_credits and
-- are refused while it is missing.
--
-- Written only by the service role. Users may read their own subscription and
-- credit rows. A Premium account is one an admin granted (ai_entitlements) or
-- one with a subscription that has not expired (premium_subscriptions); the
-- two are separate so an expired subscription never removes an admin grant.

create table if not exists public.premium_subscriptions (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  plan        text not null check (plan in ('monthly', 'yearly')),
  store       text not null,
  -- First purchase: credit months are counted from this day.
  started_at  timestamptz not null,
  expires_at  timestamptz not null,
  will_renew  boolean not null default true,
  sandbox     boolean not null default false,
  updated_at  timestamptz not null default now()
);
alter table public.premium_subscriptions enable row level security;
drop policy if exists "premium_subscriptions_select_own" on public.premium_subscriptions;
create policy "premium_subscriptions_select_own" on public.premium_subscriptions
  for select using (auth.uid() = user_id);

create table if not exists public.credit_accounts (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  period_start timestamptz,
  period_used  int not null default 0 check (period_used >= 0),
  day          date,
  day_used     int not null default 0 check (day_used >= 0),
  pack_balance int not null default 0 check (pack_balance >= 0),
  updated_at   timestamptz not null default now()
);
alter table public.credit_accounts enable row level security;
drop policy if exists "credit_accounts_select_own" on public.credit_accounts;
create policy "credit_accounts_select_own" on public.credit_accounts
  for select using (auth.uid() = user_id);

-- One row per purchased pack; the id makes granting it idempotent.
create table if not exists public.credit_packs (
  id                   text primary key,
  user_id              uuid not null references auth.users (id) on delete cascade,
  product_id           text not null,
  credits              int not null check (credits > 0),
  store_transaction_id text,
  sandbox              boolean not null default false,
  purchased_at         timestamptz not null,
  refunded_at          timestamptz
);
alter table public.credit_packs enable row level security;
create index if not exists credit_packs_user_idx on public.credit_packs (user_id);
create index if not exists credit_packs_store_tx_idx on public.credit_packs (store_transaction_id);

-- One row per AI action, so a failed one can be given back exactly once.
create table if not exists public.credit_uses (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  feature      text not null,
  from_monthly int not null,
  from_pack    int not null,
  period_start timestamptz not null,
  day          date not null,
  created_at   timestamptz not null default now(),
  refunded_at  timestamptz
);
alter table public.credit_uses enable row level security;
create index if not exists credit_uses_user_idx on public.credit_uses (user_id, created_at desc);

-- Spends p_cost credits: included ones first (within the month and the day),
-- then pack credits, which have no daily limit. All or nothing. The row lock
-- makes two racing requests take turns.
create or replace function public.take_ai_credits(
  p_user uuid, p_feature text, p_cost int, p_monthly int, p_daily int,
  p_period_start timestamptz, p_day date
)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  a public.credit_accounts;
  v_monthly int;
  v_included int;
  v_id uuid;
begin
  if p_cost <= 0 then raise exception 'cost must be positive'; end if;
  insert into public.credit_accounts (user_id) values (p_user) on conflict (user_id) do nothing;
  select * into a from public.credit_accounts where user_id = p_user for update;

  if a.period_start is distinct from p_period_start then a.period_used := 0; end if;
  if a.day is distinct from p_day then a.day_used := 0; end if;

  v_monthly := greatest(0, p_monthly - a.period_used);
  v_included := least(p_cost, v_monthly, greatest(0, p_daily - a.day_used));
  if p_cost - v_included > a.pack_balance then
    return jsonb_build_object('ok', false, 'reason', case when v_monthly < p_cost then 'monthly' else 'daily' end);
  end if;

  update public.credit_accounts set
    period_start = p_period_start,
    period_used = a.period_used + v_included,
    day = p_day,
    day_used = a.day_used + v_included,
    pack_balance = a.pack_balance - (p_cost - v_included),
    updated_at = now()
  where user_id = p_user;

  insert into public.credit_uses (user_id, feature, from_monthly, from_pack, period_start, day)
  values (p_user, p_feature, v_included, p_cost - v_included, p_period_start, p_day)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

-- Gives one AI action's credits back (it failed). Safe to call twice.
create or replace function public.refund_ai_credits(p_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare u public.credit_uses;
begin
  update public.credit_uses set refunded_at = now()
  where id = p_id and refunded_at is null returning * into u;
  if not found then return; end if;
  update public.credit_accounts set
    period_used = case when period_start = u.period_start then greatest(0, period_used - u.from_monthly) else period_used end,
    day_used = case when day = u.day then greatest(0, day_used - u.from_monthly) else day_used end,
    pack_balance = pack_balance + u.from_pack,
    updated_at = now()
  where user_id = u.user_id;
end;
$$;

-- Adds a purchased pack once, however often the purchase is reported.
create or replace function public.grant_credit_pack(
  p_id text, p_user uuid, p_product text, p_credits int,
  p_store_tx text, p_purchased_at timestamptz, p_sandbox boolean
)
returns boolean
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.credit_packs (id, user_id, product_id, credits, store_transaction_id, purchased_at, sandbox)
  values (p_id, p_user, p_product, p_credits, p_store_tx, p_purchased_at, p_sandbox)
  on conflict (id) do nothing;
  if not found then return false; end if;
  insert into public.credit_accounts (user_id, pack_balance) values (p_user, p_credits)
  on conflict (user_id) do update
    set pack_balance = credit_accounts.pack_balance + excluded.pack_balance, updated_at = now();
  return true;
end;
$$;

-- A refunded pack: takes back what is left of it. Matches either id.
create or replace function public.revoke_credit_pack(p_tx text)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare p public.credit_packs;
begin
  select * into p from public.credit_packs where store_transaction_id = p_tx or id = p_tx limit 1 for update;
  if not found then return false; end if;
  if p.refunded_at is not null then return true; end if;
  update public.credit_packs set refunded_at = now() where id = p.id;
  update public.credit_accounts
    set pack_balance = greatest(0, pack_balance - p.credits), updated_at = now()
  where user_id = p.user_id;
  return true;
end;
$$;

revoke all on function public.take_ai_credits(uuid, text, int, int, int, timestamptz, date) from public, anon, authenticated;
revoke all on function public.refund_ai_credits(uuid) from public, anon, authenticated;
revoke all on function public.grant_credit_pack(text, uuid, text, int, text, timestamptz, boolean) from public, anon, authenticated;
revoke all on function public.revoke_credit_pack(text) from public, anon, authenticated;
grant execute on function public.take_ai_credits(uuid, text, int, int, int, timestamptz, date) to service_role;
grant execute on function public.refund_ai_credits(uuid) to service_role;
grant execute on function public.grant_credit_pack(text, uuid, text, int, text, timestamptz, boolean) to service_role;
grant execute on function public.revoke_credit_pack(text) to service_role;
