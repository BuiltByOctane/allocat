-- AlloCat Wrapped 2026.
--
-- wrapped_2026_stats(): aggregates the CALLER's 2026 (auth.uid()) into one
--   jsonb. security invoker, so RLS on every source table still applies and
--   the function can never read another user's rows.
-- wrapped_2026: one cached row per user (stats + persona + share token). Read
--   own row only; writes go through the service role in lib/actions/wrapped.ts.
--   The public card route (/api/wrapped/card/[token]) looks rows up by token
--   with the service client.
--
-- Definitions are in docs/superpowers/specs/2026-12-04-allocat-wrapped-design.md.
-- Apply BEFORE deploying the web build that ships /wrapped.

create table if not exists public.wrapped_2026 (
  user_id uuid primary key references auth.users(id) on delete cascade,
  stats jsonb not null,
  persona text not null,
  share_token text not null unique,
  computed_at timestamptz not null default now()
);

alter table public.wrapped_2026 enable row level security;

drop policy if exists wrapped_2026_select_own on public.wrapped_2026;
create policy wrapped_2026_select_own on public.wrapped_2026
  for select to authenticated using (user_id = auth.uid());

create or replace function public.wrapped_2026_stats()
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  y0 date := date '2026-01-01';
  y1 date := date '2027-01-01';
  t0 timestamptz := timestamptz '2026-01-01 00:00:00+00';
  t1 timestamptz := timestamptz '2027-01-01 00:00:00+00';
  v_joined timestamptz;
  v_currency text;
  v_cycles_total int := 0;
  v_cycles_on_plan int := 0;
  v_best_len int := 0;
  v_best_start date;
  v_best_end date;
  v_planned_total numeric := 0;
  v_category_count int := 0;
  v_top jsonb := '[]'::jsonb;
  v_sms int := 0;
  v_spends int := 0;
  v_debt_paid numeric := 0;
  v_debt_base numeric := 0;
  v_goals int := 0;
  v_nw_base numeric;
  v_nw_base_date date;
  v_nw_last numeric;
  v_nw_last_date date;
begin
  if uid is null then
    return null;
  end if;

  select p.created_at, p.currency into v_joined, v_currency
  from profiles p where p.id = uid;

  -- ── Budget cycles ───────────────────────────────────────────────────────
  -- A cycle counts when it started in 2026, has ended, has a plan, and the
  -- user tracked at least one spend. On plan = spend items (no asset/debt
  -- link) stayed within their planned total.
  with cyc as (
    select b.id, b.period_start,
           sum(bi.planned_amount) filter (where bi.link_type is null) as planned,
           sum(bi.actual_amount)  filter (where bi.link_type is null) as actual,
           coalesce(bool_or(bi.actual_amount > 0) filter (where bi.link_type is null), false) as tracked,
           sum(bi.planned_amount) as planned_all
    from budgets b
    join categories c on c.budget_id = b.id
    join budget_items bi on bi.category_id = c.id
    where b.user_id = uid
      and b.period_start >= y0 and b.period_start < y1
      and b.period_end < current_date
    group by b.id, b.period_start
  ), counted as (
    select period_start,
           coalesce(actual, 0) <= coalesce(planned, 0) as on_plan
    from cyc
    where coalesce(planned_all, 0) > 0 and tracked
  ), runs as (
    -- gaps-and-islands over consecutive on-plan cycles
    select period_start, on_plan,
           row_number() over (order by period_start)
             - row_number() over (partition by on_plan order by period_start) as grp
    from counted
  ), best as (
    select min(period_start) as s, max(period_start) as e, count(*) as n
    from runs where on_plan
    group by grp
    order by count(*) desc, min(period_start) desc
    limit 1
  )
  select (select count(*) from counted),
         (select count(*) from counted where on_plan),
         coalesce((select n from best), 0),
         (select s from best),
         (select e from best)
    into v_cycles_total, v_cycles_on_plan, v_best_len, v_best_start, v_best_end;

  -- ── Plan size + top categories (in-app only; amounts never reach the card)
  with cats as (
    select c.name, sum(bi.planned_amount) as planned
    from budgets b
    join categories c on c.budget_id = b.id
    join budget_items bi on bi.category_id = c.id
    where b.user_id = uid and b.period_start >= y0 and b.period_start < y1
    group by c.name
  )
  select coalesce(sum(planned), 0),
         count(*) filter (where planned > 0),
         coalesce((select jsonb_agg(jsonb_build_object('name', t.name, 'planned', t.planned))
                   from (select name, planned from cats where planned > 0
                         order by planned desc limit 3) t), '[]'::jsonb)
    into v_planned_total, v_category_count, v_top
  from cats;

  -- ── Spends: auto-logged (sms / iPhone Shortcut) and all tracked ─────────
  select count(*) filter (where s.source = 'sms'),
         count(*)
    into v_sms, v_spends
  from sms_transactions s
  where s.user_id = uid
    and coalesce(s.occurred_at, s.created_at) >= t0
    and coalesce(s.occurred_at, s.created_at) < t1
    and s.status not in ('ignored', 'duplicate');

  -- ── Debt cleared in 2026 ────────────────────────────────────────────────
  -- Payments made in the app during 2026, per debt, from both paths:
  --  • budget items linked to the debt (EMIs, SMS auto-allocations). These
  --    call makePayment with suppressLog, so they never appear as
  --    debt_payment_made — the item's actual_amount is the record;
  --  • direct payments on the debt page: debt_payment_made minus
  --    debt_payment_reversed (budget reversals are suppressed too, and already
  --    lower the item's actual_amount).
  -- Owed when tracking started = repayable − (total_paid − paid in 2026),
  -- so anything already paid before AlloCat never counts as 2026 progress.
  -- Malformed legacy log rows are skipped, never cast.
  with logs as (
    select (a.metadata->>'debtId')::uuid as debt_id,
           case when a.action_type = 'debt_payment_reversed' then -1 else 1 end
             * (a.metadata->>'amount')::numeric as amount
    from activity_logs a
    where a.user_id = uid
      and a.action_type in ('debt_payment_made', 'debt_payment_reversed')
      and a.created_at >= t0 and a.created_at < t1
      and coalesce(a.metadata->>'debtId', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and coalesce(a.metadata->>'amount', '') ~ '^-?[0-9]+(\.[0-9]+)?$'
  ), via_budget as (
    select bi.link_id as debt_id, bi.actual_amount as amount
    from budget_items bi
    join categories c on c.id = bi.category_id
    join budgets b on b.id = c.budget_id
    where b.user_id = uid
      and b.period_start >= y0 and b.period_start < y1
      and bi.link_type = 'debt' and bi.link_id is not null
  ), paid as (
    select debt_id, sum(amount) as amount
    from (select * from logs union all select * from via_budget) x
    group by debt_id
  ), per_debt as (
    select greatest(coalesce(p.amount, 0), 0) as paid_2026,
           greatest(coalesce(nullif(d.total_repayable, 0), d.principal)
                    - (d.total_paid - greatest(coalesce(p.amount, 0), 0)), 0) as owed_at_start
    from debts d
    left join paid p on p.debt_id = d.id
    where d.user_id = uid
      and d.type in ('internal', 'external')
      and d.created_at < t1
      and (not d.is_closed or p.amount is not null)
  )
  select coalesce(sum(paid_2026), 0), coalesce(sum(owed_at_start), 0)
    into v_debt_paid, v_debt_base
  from per_debt;

  -- ── Goals reached in 2026 ───────────────────────────────────────────────
  select count(*) into v_goals
  from assets a
  where a.user_id = uid and a.is_goal
    and a.achieved_at >= t0 and a.achieved_at < t1;

  -- ── Net worth: skip the 30-day account-setup ramp after joining ─────────
  select n.net_worth, n.snapshot_date into v_nw_base, v_nw_base_date
  from net_worth_snapshots n
  where n.user_id = uid
    and n.snapshot_date >= greatest(y0, (coalesce(v_joined, t0))::date + 30)
    and n.snapshot_date < y1
  order by n.snapshot_date asc limit 1;

  select n.net_worth, n.snapshot_date into v_nw_last, v_nw_last_date
  from net_worth_snapshots n
  where n.user_id = uid and n.snapshot_date >= y0 and n.snapshot_date < y1
  order by n.snapshot_date desc limit 1;

  return jsonb_build_object(
    'cycles_total', v_cycles_total,
    'cycles_on_plan', v_cycles_on_plan,
    'best_run_start', v_best_start,
    'best_run_end', v_best_end,
    'best_run_len', v_best_len,
    'planned_total', v_planned_total,
    'category_count', v_category_count,
    'top_categories', v_top,
    'sms_logged', v_sms,
    'spends_tracked', v_spends,
    'debt_paid_2026', v_debt_paid,
    'debt_owed_base', v_debt_base,
    'goals_reached', v_goals,
    'nw_base', v_nw_base,
    'nw_last', v_nw_last,
    'nw_span_days', case when v_nw_base_date is not null and v_nw_last_date is not null
                         then v_nw_last_date - v_nw_base_date end,
    'joined_at', v_joined,
    'currency', coalesce(v_currency, 'INR')
  );
end;
$$;

revoke all on function public.wrapped_2026_stats() from public, anon;
grant execute on function public.wrapped_2026_stats() to authenticated;
