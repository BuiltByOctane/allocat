-- Budget cycle: "last day of the month" as a start day.
--
-- profiles.budget_start_day now accepts 31 besides 1..28. 31 means the cycle
-- starts on the last day of each month (Jan 31, Feb 28/29, Apr 30, …): the
-- day is clamped to the month's length. 29 and 30 stay invalid. Days 1..28
-- compute exactly as before.
--
-- Mirrors lib/budget/period.ts (LAST_DAY, startDayIn, computeRange).
-- Deploy before the web build that offers "Last day".

alter table public.profiles drop constraint if exists profiles_budget_start_day_range;
alter table public.profiles
  add constraint profiles_budget_start_day_range
    check (budget_start_day is null or budget_start_day between 1 and 28 or budget_start_day = 31);

-- ─── period range ────────────────────────────────────────────────────────────
-- The cycle labelled (month, year) starts on day least(p_day, days in that
-- month) and ends the day before the next month's (clamped) start day.
create or replace function public.budget_period_range(p_month int, p_year int, p_day int)
returns table(start_date date, end_date date)
language sql
immutable
set search_path = public
as $$
  with m as (
    select make_date(p_year, p_month, 1) as first_this,
           (make_date(p_year, p_month, 1) + interval '1 month')::date as first_next
  )
  select
    (m.first_this + (least(p_day, extract(day from (m.first_next - 1))::int) - 1))::date as start_date,
    (m.first_next
      + (least(p_day, extract(day from ((m.first_next + interval '1 month')::date - 1))::int) - 1)
      - 1)::date as end_date
  from m;
$$;

-- ─── start-day switch ────────────────────────────────────────────────────────
-- Same as 20261028000000_budget_cycle_start_day.sql, accepting 31.
create or replace function public.apply_budget_cycle_switch(p_plan jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := (select auth.uid());
  v_day int;
  v_current jsonb;
  v_cur_id uuid;
  v_cur_end date;
  v_old_end date;
  v_cur_first boolean := false;
  r record;
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  -- One switch (and its trigger checks) per user at a time.
  perform pg_advisory_xact_lock(hashtext(uid::text));

  v_day := (p_plan ->> 'startDay')::int;
  if v_day is null or v_day < 1 or (v_day > 28 and v_day <> 31) then
    raise exception 'invalid startDay' using errcode = '22023';
  end if;

  v_current := p_plan -> 'current';
  if v_current is not null and jsonb_typeof(v_current) = 'null' then
    v_current := null;
  end if;

  -- 1. profile — always written, even for a plan with no current budget, no
  --    deletes and no re-dates: that is a first-time choice being saved
  --    (a null start day becoming e.g. 1).
  update public.profiles
  set budget_start_day = v_day
  where id = uid;
  if not found then
    raise exception 'profile_not_found';
  end if;

  -- 2. deletes
  delete from public.budgets
  where user_id = uid
    and id in (
      select (e #>> '{}')::uuid
      from jsonb_array_elements(
        case when jsonb_typeof(p_plan -> 'deleteBudgetIds') = 'array'
             then p_plan -> 'deleteBudgetIds' else '[]'::jsonb end
      ) e
    );

  -- 3a. current budget first when its range shrinks
  if v_current is not null and nullif(v_current ->> 'budgetId', '') is not null then
    v_cur_id  := (v_current ->> 'budgetId')::uuid;
    v_cur_end := (v_current ->> 'end')::date;

    select b.period_end into v_old_end
    from public.budgets b
    where b.id = v_cur_id and b.user_id = uid;

    if v_old_end is not null and v_cur_end < v_old_end then
      v_cur_first := true;
      update public.budgets
      set period_end = v_cur_end
      where id = v_cur_id and user_id = uid;
    end if;
  end if;

  -- 3b. re-dates
  for r in
    select x.id, x.new_start, x.new_end
    from (
      select (e ->> 'budgetId')::uuid as id,
             (e ->> 'start')::date    as new_start,
             (e ->> 'end')::date      as new_end
      from jsonb_array_elements(
        case when jsonb_typeof(p_plan -> 'redate') = 'array'
             then p_plan -> 'redate' else '[]'::jsonb end
      ) e
    ) x
    join public.budgets b on b.id = x.id and b.user_id = uid
    order by
      (x.new_start < b.period_start) desc,                                 -- earlier-movers first
      case when x.new_start < b.period_start then x.new_start end asc,     -- nearest first
      case when x.new_start >= b.period_start then x.new_start end desc    -- furthest first
  loop
    update public.budgets
    set period_start = r.new_start,
        period_end   = r.new_end
    where id = r.id and user_id = uid;
  end loop;

  -- 4. current budget
  if v_current is not null then
    if nullif(v_current ->> 'budgetId', '') is not null then
      if not v_cur_first then
        update public.budgets
        set period_end = (v_current ->> 'end')::date
        where id = (v_current ->> 'budgetId')::uuid and user_id = uid;
      end if;
    else
      insert into public.budgets (user_id, month, year, total_budget, period_start, period_end)
      values (
        uid,
        (v_current ->> 'month')::int,
        (v_current ->> 'year')::int,
        0,
        (v_current ->> 'start')::date,
        (v_current ->> 'end')::date
      );
    end if;
  end if;
end;
$$;

revoke all on function public.apply_budget_cycle_switch(jsonb) from public, anon;
grant execute on function public.apply_budget_cycle_switch(jsonb) to authenticated;

-- ─── Verification (run manually) ─────────────────────────────────────────────
--   select * from public.budget_period_range(1, 2027, 31);  -- 2027-01-31 / 2027-02-27
--   select * from public.budget_period_range(2, 2027, 31);  -- 2027-02-28 / 2027-03-30
--   select * from public.budget_period_range(2, 2028, 31);  -- 2028-02-29 / 2028-03-30
--   select * from public.budget_period_range(12, 2026, 31); -- 2026-12-31 / 2027-01-30
--   select * from public.budget_period_range(10, 2026, 15); -- 2026-10-15 / 2026-11-14 (unchanged)
