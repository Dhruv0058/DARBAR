-- Keep every existing owner ID, record, workspace and Auth identity intact.
create function darbar_private.has_verified_email()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    where u.id = (select auth.uid())
      and u.email_confirmed_at is not null
      and nullif(btrim(u.email), '') is not null
  )
$$;
revoke all on function darbar_private.has_verified_email() from public;
grant execute on function darbar_private.has_verified_email() to authenticated;

do $$
declare
  tbl text;
  fn regprocedure;
  definition text;
  legacy text := 'auth.jwt()->>''aal'' is distinct from ''aal2''';
begin
  foreach tbl in array array['work_bases','event_dates','workers','worker_assignments',
    'payments','payment_allocations','misc_items','profiles','bills','client_payments']
  loop
    execute format('alter policy owner_read on public.%I to authenticated using
      (user_id = (select auth.uid()) and (select darbar_private.has_verified_email()))',tbl);
  end loop;

  foreach fn in array array[
    'darbar_private.apply_change(uuid,text,uuid,integer,jsonb)'::regprocedure,
    'darbar_private.share_record(uuid,integer,date,date)'::regprocedure,
    'darbar_private.revoke_shares(uuid)'::regprocedure
  ]
  loop
    definition := pg_get_functiondef(fn);
    if strpos(definition,legacy)=0 then
      raise exception 'Unexpected authorization guard in %',fn;
    end if;
    execute replace(definition,legacy,'not darbar_private.has_verified_email()');
  end loop;
end $$;

alter policy private_images on storage.objects to authenticated
 using (bucket_id='darbar-images' and (storage.foldername(name))[1]=(select auth.uid())::text
   and (select darbar_private.has_verified_email()))
 with check (bucket_id='darbar-images' and (storage.foldername(name))[1]=(select auth.uid())::text
   and (select darbar_private.has_verified_email()));

create function darbar_private.complete_profile(full_name text,business_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  saved public.profiles%rowtype;
begin
  if not darbar_private.has_verified_email() then
    raise exception 'Verification required' using errcode='42501';
  end if;
  if full_name is null or business_name is null
    or char_length(btrim(full_name)) not between 1 and 160
    or char_length(btrim(business_name)) not between 1 and 160 then
    raise exception 'Enter a full name and business name (up to 160 characters)' using errcode='22023';
  end if;
  insert into public.profiles(id,user_id,name,business) values(owner_id,owner_id,btrim(full_name),btrim(business_name))
  on conflict (user_id) do update
    set name = coalesce(nullif(btrim(profiles.name),''),excluded.name),
        business = coalesce(nullif(btrim(profiles.business),''),excluded.business),
        version = profiles.version + 1
    where nullif(btrim(profiles.name),'') is null or nullif(btrim(profiles.business),'') is null;
  select * into saved from public.profiles where user_id=owner_id;
  return to_jsonb(saved);
end $$;
revoke all on function darbar_private.complete_profile(text,text) from public;
grant execute on function darbar_private.complete_profile(text,text) to authenticated;

create function public.complete_profile(full_name text,business_name text)
returns jsonb language sql security invoker set search_path = '' as $$
  select darbar_private.complete_profile(full_name,business_name)
$$;
revoke all on function public.complete_profile(text,text) from public;
grant execute on function public.complete_profile(text,text) to authenticated;

create or replace function public.darbar_health() returns integer language sql stable
 set search_path='' as $$select 3$$;
