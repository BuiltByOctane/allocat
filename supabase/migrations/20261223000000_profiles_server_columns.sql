-- Server-owned profile columns.
--
-- `profiles_update_own` / `profiles_insert_self` let a user write any column of
-- their own row through PostgREST. `founding_member_since`, `is_supporter` and
-- `supporter_since` are written only by the server (service role) or by
-- migrations, and founder status gates the discounted Premium offers, so a
-- client must never set them. This trigger keeps them as they were (or at
-- their defaults on insert) whenever the writer is a client role. Writes from
-- the service role, `postgres` and security-definer functions pass through.
--
-- Column-agnostic on purpose: `is_supporter` / `supporter_since` were added
-- outside these migrations, so the trigger only touches columns that exist.

create or replace function public.profiles_keep_server_columns()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  cols constant text[] := array['founding_member_since', 'is_supporter', 'supporter_since'];
  new_j jsonb;
  old_j jsonb;
  keep jsonb := '{}'::jsonb;
  c text;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  new_j := to_jsonb(new);
  old_j := case when tg_op = 'UPDATE' then to_jsonb(old) else null end;

  foreach c in array cols loop
    if new_j ? c then
      if tg_op = 'UPDATE' then
        keep := keep || jsonb_build_object(c, old_j -> c);
      elsif c = 'is_supporter' then
        keep := keep || jsonb_build_object(c, false);
      else
        keep := keep || jsonb_build_object(c, null);
      end if;
    end if;
  end loop;

  return jsonb_populate_record(new, keep);
end;
$$;

revoke all on function public.profiles_keep_server_columns() from public, anon, authenticated;

drop trigger if exists profiles_keep_server_columns on public.profiles;
create trigger profiles_keep_server_columns
  before insert or update on public.profiles
  for each row execute function public.profiles_keep_server_columns();
