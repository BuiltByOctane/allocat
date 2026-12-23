-- Admin user detail no longer returns a user's personal recent activity.
-- The page stopped showing it; this stops the data leaving the database.
-- Same definition as 20260908000000_admin_portal.sql minus 'recent_activity'.
-- Safe to deploy before or after the web build (the page ignores the field).

create or replace function public.admin_user_detail(p_user uuid)
returns jsonb
language sql
security definer
stable
set search_path = public
as $$
  select jsonb_build_object(
    'profile', (select to_jsonb(p) from profiles p where p.id = p_user),
    'counts', jsonb_build_object(
      'budgets',          (select count(*) from budgets where user_id = p_user),
      'budget_items',     (select count(*) from budget_items where user_id = p_user),
      'assets',           (select count(*) from assets where user_id = p_user),
      'debts',            (select count(*) from debts where user_id = p_user),
      'sms_transactions', (select count(*) from sms_transactions where user_id = p_user),
      'merchant_rules',   (select count(*) from merchant_rules where user_id = p_user),
      'activity_logs',    (select count(*) from activity_logs where user_id = p_user),
      'push_subs',        (select count(*) from push_subscriptions where user_id = p_user)
    ),
    'ai_usage_7d', coalesce((
      select jsonb_agg(jsonb_build_object('day', u.day, 'count', u.count) order by u.day)
      from ai_usage u
      where u.user_id = p_user and u.day >= (now() at time zone 'utc')::date - 6
    ), '[]'::jsonb),
    'supporter', (select to_jsonb(s) from supporters s where s.user_id = p_user),
    'feedback', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'kind', f.kind, 'message', f.message,
        'app_version', f.app_version, 'platform', f.platform,
        'created_at', f.created_at, 'resolved_at', f.resolved_at
      ) order by f.created_at desc)
      from feedback f where f.user_id = p_user
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.admin_user_detail(uuid) from public, anon, authenticated;
