alter table public.profiles alter column username drop default;
alter table public.profiles alter column username drop not null;
update public.profiles set username=null where username='SonuSharma';
create unique index profiles_username_unique on public.profiles(lower(username)) where username is not null;
alter table public.profiles add constraint profiles_username_format
 check(username is null or username ~ '^[A-Za-z][A-Za-z0-9_]{2,29}$');

create function public.darbar_health() returns integer language sql stable
 set search_path='' as $$select 2$$;
grant execute on function public.darbar_health() to anon,authenticated;

create function public.resolve_darbar_username(handle text) returns uuid
 language sql security invoker stable set search_path='' as $$
 select user_id from public.profiles where lower(username)=lower(handle) limit 1
$$;
revoke all on function public.resolve_darbar_username(text) from public,anon,authenticated;
grant select on public.profiles to service_role;
grant execute on function public.resolve_darbar_username(text) to service_role;

-- Keep all relationships intact until the Auth user is deleted successfully.
alter table public.payment_allocations drop constraint payment_allocations_user_id_fkey,
 add foreign key(user_id) references auth.users on delete cascade;
alter table public.payments drop constraint payments_user_id_fkey,
 add foreign key(user_id) references auth.users on delete cascade;
alter table public.worker_assignments drop constraint worker_assignments_user_id_fkey,
 add foreign key(user_id) references auth.users on delete cascade;
alter table public.misc_items drop constraint misc_items_user_id_fkey,
 add foreign key(user_id) references auth.users on delete cascade;
alter table public.bills drop constraint bills_user_id_fkey,
 add foreign key(user_id) references auth.users on delete cascade;
alter table public.shared_records drop constraint shared_records_user_id_fkey,
 add foreign key(user_id) references auth.users on delete cascade;
alter table public.client_payments drop constraint client_payments_user_id_fkey,
 add foreign key(user_id) references auth.users on delete cascade;
alter table public.event_dates drop constraint event_dates_user_id_fkey,
 add foreign key(user_id) references auth.users on delete cascade;
alter table public.work_bases drop constraint work_bases_user_id_fkey,
 add foreign key(user_id) references auth.users on delete cascade;
alter table public.workers drop constraint workers_user_id_fkey,
 add foreign key(user_id) references auth.users on delete cascade;
alter table public.audit_logs drop constraint audit_logs_user_id_fkey,
 add foreign key(user_id) references auth.users on delete cascade;
alter table public.sync_operations drop constraint sync_operations_user_id_fkey,
 add foreign key(user_id) references auth.users on delete cascade;
alter table public.profiles drop constraint profiles_user_id_fkey,
 add foreign key(user_id) references auth.users on delete cascade;
