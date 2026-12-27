create table public.shared_records (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users,
  worker_id uuid not null, token_hash bytea not null unique, expires_at timestamptz not null,
  from_date date, to_date date, revoked_at timestamptz,
  foreign key(user_id,worker_id) references public.workers(user_id,id),
  check (from_date is null or to_date is null or from_date<=to_date)
);
create index on public.shared_records(user_id,worker_id);
alter table public.shared_records enable row level security;
revoke all on public.shared_records from anon,authenticated;

create function darbar_private.share_record(worker uuid,days integer,starts date,ends date)
returns jsonb language plpgsql security definer set search_path='' as $$
declare owner_id uuid:=auth.uid(); token text; share_id uuid;
begin
 if owner_id is null or auth.jwt()->>'aal' is distinct from 'aal2' then raise exception 'Verification required'; end if;
 if days is null or days not between 1 and 30 then raise exception 'Choose an expiry from 1 to 30 days'; end if;
 token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
 insert into public.shared_records(user_id,worker_id,token_hash,expires_at,from_date,to_date)
 values(owner_id,worker,sha256(convert_to(token,'UTF8')),now()+make_interval(days=>days),starts,ends)
 returning id into share_id;
 return jsonb_build_object('token',token,'id',share_id);
end $$;
create function darbar_private.revoke_shares(worker uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or auth.jwt()->>'aal' is distinct from 'aal2' then raise exception 'Verification required'; end if;
 update public.shared_records set revoked_at=now() where user_id=auth.uid() and worker_id=worker and revoked_at is null;
end $$;
create function darbar_private.read_share(token text)
returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('name',w.name,'work',coalesce(work.rows,'[]'::jsonb),'payments',coalesce(pay.rows,'[]'::jsonb),
   'earned',coalesce(work.total,0),'paid',coalesce(pay.total,0),'balance',coalesce(work.total,0)-coalesce(pay.total,0))
 from public.shared_records s join public.workers w on w.id=s.worker_id and w.user_id=s.user_id
 left join lateral (
   select jsonb_agg(jsonb_build_object('date',e.event_date,'palace',b.name,'shift',a.attendance,'minutes',a.minutes,'earned',a.earned) order by e.event_date) rows,
          sum(a.earned) total
   from public.worker_assignments a join public.event_dates e on e.id=a.event_date_id join public.work_bases b on b.id=e.work_base_id
   where a.user_id=s.user_id and a.worker_id=s.worker_id and a.approved and not a.removed
     and (s.from_date is null or e.event_date>=s.from_date) and (s.to_date is null or e.event_date<=s.to_date)
 ) work on true
 left join lateral (
   select jsonb_agg(jsonb_build_object('date',p.payment_date,'kind',p.kind,'amount',p.amount) order by p.payment_date) rows,
          sum(case when p.kind='Reversal' then -p.amount::bigint else p.amount end) total
   from public.payments p where p.user_id=s.user_id and p.worker_id=s.worker_id
     and (s.from_date is null or p.payment_date>=s.from_date) and (s.to_date is null or p.payment_date<=s.to_date)
 ) pay on true
 where length(token)=64 and token ~ '^[0-9a-f]+$' and s.token_hash=sha256(convert_to(token,'UTF8'))
   and s.revoked_at is null and s.expires_at>now()
$$;
revoke all on function darbar_private.share_record(uuid,integer,date,date),darbar_private.revoke_shares(uuid),darbar_private.read_share(text) from public;
grant execute on function darbar_private.share_record(uuid,integer,date,date),darbar_private.revoke_shares(uuid) to authenticated;
grant usage on schema darbar_private to anon;
grant execute on function darbar_private.read_share(text) to anon,authenticated;
create function public.share_record(worker uuid,days integer,starts date,ends date)
returns jsonb language sql security invoker set search_path='' as $$select darbar_private.share_record(worker,days,starts,ends)$$;
create function public.revoke_shares(worker uuid)
returns void language sql security invoker set search_path='' as $$select darbar_private.revoke_shares(worker)$$;
create function public.read_share(token text)
returns jsonb language sql security invoker set search_path='' as $$select darbar_private.read_share(token)$$;
revoke all on function public.share_record(uuid,integer,date,date),public.revoke_shares(uuid),public.read_share(text) from public;
grant execute on function public.share_record(uuid,integer,date,date),public.revoke_shares(uuid) to authenticated;
grant execute on function public.read_share(text) to anon,authenticated;
