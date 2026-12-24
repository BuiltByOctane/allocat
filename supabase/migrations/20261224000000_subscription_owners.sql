-- One Google Play subscription belongs to one AlloCat account.
-- Adapty shares a purchase with every login used with the same Google account,
-- so without this a second AlloCat account on the buyer's phone became Premium
-- too, with its own credits. The first account a subscription is read for (the
-- buyer) owns it; deleting that account frees it.
-- Deploy BEFORE the web build: purchases are not saved while it is missing.

create table if not exists public.subscription_owners (
  -- The store's original transaction id: the same for every renewal.
  transaction_id text primary key,
  user_id        uuid not null references auth.users (id) on delete cascade,
  claimed_at     timestamptz not null default now()
);
-- No policies: service role only.
alter table public.subscription_owners enable row level security;
create index if not exists subscription_owners_user_idx on public.subscription_owners (user_id);

-- Claims the subscription for p_user unless another account has it.
-- True when p_user owns it.
create or replace function public.claim_subscription(p_tx text, p_user uuid)
returns boolean
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.subscription_owners (transaction_id, user_id) values (p_tx, p_user)
  on conflict (transaction_id) do nothing;
  return exists (
    select 1 from public.subscription_owners where transaction_id = p_tx and user_id = p_user
  );
end;
$$;

revoke all on function public.claim_subscription(text, uuid) from public, anon, authenticated;
grant execute on function public.claim_subscription(text, uuid) to service_role;
