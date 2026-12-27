create table public.work_bases (
 id uuid primary key, user_id uuid not null references auth.users, version integer not null default 1,
 name text not null check (length(btrim(name)) between 1 and 160), location text not null default '',
 contact text not null default '', phone text not null default '', notes text not null default '',
 image text, archived boolean not null default false, unique(user_id,id)
);
create table public.event_dates (
 id uuid primary key, user_id uuid not null references auth.users, version integer not null default 1,
 work_base_id uuid not null, event_date date not null, name text not null check (length(btrim(name)) between 1 and 160),
 function_type text not null default '', period text not null default 'Evening' check (period in ('Morning','Evening','Full Day')),
 reporting_time time, required integer not null default 0 check (required between 0 and 10000),
 status text not null default 'Enquiry' check (status in ('Enquiry','Fixed','In Progress','Completed','Cancelled')),
 client text not null default '', phone text not null default '', notes text not null default '',
 agreed integer check (agreed >= 0), unique(user_id,id),
 unique(user_id,work_base_id,event_date,name,period),
 foreign key(user_id,work_base_id) references public.work_bases(user_id,id)
);
create table public.workers (
 id uuid primary key, user_id uuid not null references auth.users, version integer not null default 1,
 helper_number bigint generated always as identity, created_at timestamptz not null default now(),
 name text not null check (length(btrim(name)) between 1 and 160),
 normalized_phone text not null check (normalized_phone ~ '^\+91[6-9][0-9]{9}$'),
 whatsapp text check (whatsapp ~ '^\+91[6-9][0-9]{9}$'),
 rate integer not null check (rate > 0), overtime_rate integer not null default 0 check (overtime_rate >= 0),
 category text not null default '', address text not null default '', notes text not null default '',
 image text, archived boolean not null default false, unique(user_id,id), unique(user_id,normalized_phone)
);
create table public.worker_assignments (
 id uuid primary key, user_id uuid not null references auth.users, version integer not null default 1,
 event_date_id uuid not null, worker_id uuid not null,
 rate integer not null check (rate > 0), overtime_rate integer not null check(overtime_rate >= 0),
 minutes integer not null default 0 check(minutes between 0 and 1440),
 attendance text not null default 'Full Day' check(attendance in ('Full Day','Half Day','Absent')),
 approved boolean not null default false, removed boolean not null default false,
 adjustment integer not null default 0, reason text not null default '',
 earned bigint generated always as (
   (case attendance when 'Full Day' then rate when 'Half Day' then (rate::bigint+1)/2 else 0 end)
   + (minutes::bigint*overtime_rate+30)/60 + adjustment
 ) stored,
 check (earned >= 0 and (adjustment = 0 or length(btrim(reason)) > 0)),
 unique(event_date_id,worker_id), unique(user_id,event_date_id,worker_id),
 foreign key(user_id,event_date_id) references public.event_dates(user_id,id),
 foreign key(user_id,worker_id) references public.workers(user_id,id)
);
create table public.payments (
 id uuid primary key, user_id uuid not null references auth.users, worker_id uuid not null,
 event_date_id uuid, amount integer not null check(amount > 0), kind text not null check(kind in ('Payment','Kharchi','Reversal')),
 method text not null check(method in ('Cash','UPI','Bank')), payment_date date not null,
 reference text not null default '', notes text not null default '', created_at timestamptz not null default now(),
 reverses uuid unique, unique(user_id,id,worker_id),
 check ((kind = 'Reversal') = (reverses is not null)),
 foreign key(user_id,worker_id) references public.workers(user_id,id),
 foreign key(user_id,event_date_id,worker_id) references public.worker_assignments(user_id,event_date_id,worker_id),
 foreign key(user_id,reverses,worker_id) references public.payments(user_id,id,worker_id)
);
create table public.misc_items (
 id uuid primary key, user_id uuid not null references auth.users, version integer not null default 1,
 event_date_id uuid not null, name text not null check(length(btrim(name)) between 1 and 400),
 quantity numeric(10,3) not null check(quantity>0), unit text not null default '',
 rate integer not null check(rate>=0), amount bigint generated always as (round(quantity*rate)::bigint) stored,
 removed boolean not null default false,
 foreign key(user_id,event_date_id) references public.event_dates(user_id,id)
);
create table public.payment_allocations (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users,
 payment_id uuid not null, event_date_id uuid not null, worker_id uuid not null,
 amount integer not null check(amount<>0), unique(payment_id,event_date_id),
 foreign key(user_id,payment_id,worker_id) references public.payments(user_id,id,worker_id),
 foreign key(user_id,event_date_id,worker_id) references public.worker_assignments(user_id,event_date_id,worker_id)
);
create table public.profiles (
 id uuid primary key, user_id uuid not null unique references auth.users, version integer not null default 1,
 name text not null default '', username text not null default 'SonuSharma',
 business text not null default '', phone text not null default '', address text not null default '',
 image text, logo text, signature text not null default '', rate integer not null default 0 check(rate>=0),
 overtime_rate integer not null default 0 check(overtime_rate>=0), theme text not null default 'system'
 check(theme in ('light','dark','system')), check(id=user_id)
);
create table public.bills (
 id uuid primary key, user_id uuid not null references auth.users, event_date_id uuid not null,
 number bigint generated always as identity, created_at timestamptz not null default now(),
 kind text not null check(kind in ('Temporary Bill','Estimate','Expense Statement')),
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object'),
 foreign key(user_id,event_date_id) references public.event_dates(user_id,id)
);
create table public.client_payments (
 id uuid primary key, user_id uuid not null references auth.users, event_date_id uuid not null,
 amount integer not null check(amount>0), payment_date date not null, notes text not null default '',
 foreign key(user_id,event_date_id) references public.event_dates(user_id,id)
);
create table public.sync_operations (
 id uuid primary key, user_id uuid not null references auth.users, created_at timestamptz not null default now(),
 result jsonb
);
create table public.audit_logs (
 id bigint generated always as identity primary key, user_id uuid not null references auth.users,
 table_name text not null, row_id uuid not null, previous jsonb, updated jsonb,
 created_at timestamptz not null default now()
);
create index on public.work_bases(user_id);
create index on public.event_dates(work_base_id,event_date);
create index on public.event_dates(user_id,event_date);
create index on public.worker_assignments(worker_id);
create index on public.payments(worker_id);
create index on public.payments(user_id,payment_date);
create index on public.payment_allocations(user_id,event_date_id,worker_id);
create index on public.misc_items(event_date_id);
create index on public.bills(user_id,created_at);
create index on public.client_payments(event_date_id);
create index on public.sync_operations(user_id);
create index on public.audit_logs(user_id,row_id);

do $$
declare t text;
begin
 foreach t in array array['work_bases','event_dates','workers','worker_assignments','payments','payment_allocations','misc_items','profiles','bills','client_payments','sync_operations','audit_logs'] loop
   execute format('alter table public.%I enable row level security',t);
   execute format('revoke all on public.%I from anon, authenticated',t);
   if t not in ('sync_operations','audit_logs') then
     execute format('grant select on public.%I to authenticated',t);
     execute format('create policy owner_read on public.%I for select to authenticated using (user_id=(select auth.uid()) and (select auth.jwt()->>''aal'')=''aal2'')',t);
   end if;
 end loop;
end $$;

create schema if not exists darbar_private;
revoke all on schema darbar_private from public;
grant usage on schema darbar_private to authenticated;

create function darbar_private.apply_change(operation uuid, target text, row_id uuid, expected integer, fields jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 owner_id uuid := auth.uid();
 old_row jsonb;
 new_row jsonb;
 changes jsonb;
 columns text;
 expressions text;
 updates text;
 event_row public.event_dates;
 helper_row public.workers;
 original public.payments;
 remaining integer;
 allocation record;
begin
 if owner_id is null or auth.jwt()->>'aal' is distinct from 'aal2' then
   raise exception 'Verification required' using errcode='42501';
 end if;
 if target not in ('work_bases','event_dates','workers','worker_assignments','payments','misc_items','profiles','bills','client_payments') then
   raise exception 'Invalid record type';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(owner_id::text,0));
 select result into new_row from public.sync_operations where id=operation and user_id=owner_id;
 if found then return new_row; end if;
 execute format('select to_jsonb(t) from public.%I t where id=$1 and user_id=$2',target)
   into old_row using row_id, owner_id;
 if expected is distinct from (old_row->>'version')::integer or
    (old_row is not null and target in ('payments','bills','client_payments')) then
   raise exception 'This record changed. Refresh before trying again.' using errcode='40001';
 end if;
 changes := fields - array['id','user_id','version','created_at','number','helper_number','earned','amount_computed'];
 if target='worker_assignments' then
   select * into strict event_row from public.event_dates
    where user_id=owner_id and id=coalesce(old_row->>'event_date_id',changes->>'event_date_id')::uuid;
   if event_row.status in ('Completed','Cancelled') then raise exception 'Reopen this event first'; end if;
   if old_row is null then
     select * into strict helper_row from public.workers where user_id=owner_id and id=(changes->>'worker_id')::uuid and not archived;
     changes := changes || jsonb_build_object('rate',helper_row.rate,'overtime_rate',helper_row.overtime_rate);
   else
     changes := changes - array['worker_id','event_date_id'];
   end if;
   if coalesce((changes->>'removed')::boolean,false) and
      (coalesce((old_row->>'approved')::boolean,false) or exists(
        select 1 from public.payments where user_id=owner_id and event_date_id=event_row.id
        and worker_id=(old_row->>'worker_id')::uuid)) then raise exception 'This assignment has financial history'; end if;
   if not coalesce((changes->>'removed')::boolean,false)
      and (old_row is null or coalesce((old_row->>'removed')::boolean,false))
      and not coalesce((changes->>'allow_overlap')::boolean,false) and exists(
        select 1 from public.worker_assignments a join public.event_dates e on e.id=a.event_date_id
        where a.user_id=owner_id and not a.removed and e.id<>event_row.id and e.status in ('Fixed','In Progress')
          and e.event_date=event_row.event_date and (e.period=event_row.period or 'Full Day' in (e.period,event_row.period))
          and a.worker_id=coalesce(old_row->>'worker_id',changes->>'worker_id')::uuid
      ) then raise exception 'Helper already assigned to overlapping work'; end if;
   changes := changes - 'allow_overlap';
 elsif target='payments' and changes->>'kind'='Reversal' then
   select * into strict original from public.payments where user_id=owner_id and id=(changes->>'reverses')::uuid and kind<>'Reversal';
   if length(btrim(coalesce(changes->>'notes','')))=0 then raise exception 'Enter a correction reason'; end if;
   changes := changes || jsonb_build_object('amount',original.amount,'worker_id',original.worker_id,
     'event_date_id',original.event_date_id,'method',original.method);
 elsif target='event_dates' and changes->>'status'='Completed' then
   if old_row is null or old_row->>'status'='Cancelled' then raise exception 'Open the event before completing it'; end if;
   update public.worker_assignments set approved=true, version=version+1
     where user_id=owner_id and event_date_id=row_id and not removed and not approved;
 end if;
 select string_agg(quote_ident(a.attname),','), string_agg(format('x.%I',a.attname),','),
   string_agg(format('%1$I=x.%1$I',a.attname),',')
   into columns,expressions,updates
 from pg_catalog.pg_attribute a
 where a.attrelid=to_regclass(format('public.%I',target)) and a.attnum>0 and not a.attisdropped
   and a.attgenerated='' and a.attidentity='' and changes ? a.attname;
 if columns is null then raise exception 'Enter at least one field'; end if;
 if old_row is null then
   execute format('insert into public.%1$I as t (id,user_id,%2$s) select $1,$2,%3$s from jsonb_populate_record(null::public.%1$I,$3) x returning to_jsonb(t)',target,columns,expressions)
     into new_row using row_id,owner_id,changes;
 else
   execute format('update public.%1$I t set %2$s,version=t.version+1 from jsonb_populate_record(null::public.%1$I,$3) x where t.id=$1 and t.user_id=$2 returning to_jsonb(t)',target,updates)
     into new_row using row_id,owner_id,changes;
 end if;
 insert into public.sync_operations(id,user_id,result) values(operation,owner_id,new_row);
 if target='payments' then
   if new_row->>'kind'='Reversal' then
     insert into public.payment_allocations(user_id,payment_id,event_date_id,worker_id,amount)
       select user_id,row_id,event_date_id,worker_id,-amount from public.payment_allocations
       where user_id=owner_id and payment_id=original.id;
   elsif new_row->>'event_date_id' is not null then
     insert into public.payment_allocations(user_id,payment_id,event_date_id,worker_id,amount)
     values(owner_id,row_id,(new_row->>'event_date_id')::uuid,(new_row->>'worker_id')::uuid,(new_row->>'amount')::integer);
   else
     remaining := (new_row->>'amount')::integer;
     for allocation in
       select a.event_date_id,a.worker_id,
         greatest(0,a.earned-coalesce((select sum(p.amount) from public.payment_allocations p
           where p.user_id=owner_id and p.event_date_id=a.event_date_id and p.worker_id=a.worker_id),0)) due
       from public.worker_assignments a join public.event_dates e on e.id=a.event_date_id
       where a.user_id=owner_id and a.worker_id=(new_row->>'worker_id')::uuid and a.approved and not a.removed
       order by e.event_date,a.event_date_id
     loop
       exit when remaining=0;
       if allocation.due>0 then
         insert into public.payment_allocations(user_id,payment_id,event_date_id,worker_id,amount)
         values(owner_id,row_id,allocation.event_date_id,allocation.worker_id,least(remaining,allocation.due)::integer);
         remaining := remaining-least(remaining,allocation.due)::integer;
       end if;
     end loop;
   end if;
 end if;
 if target in ('worker_assignments','event_dates','payments') then
   insert into public.audit_logs(user_id,table_name,row_id,previous,updated)
   values(owner_id,target,row_id,old_row,new_row);
 end if;
 return new_row;
end $$;
revoke all on function darbar_private.apply_change(uuid,text,uuid,integer,jsonb) from public;
grant execute on function darbar_private.apply_change(uuid,text,uuid,integer,jsonb) to authenticated;
create function public.apply_change(operation uuid, target text, row_id uuid, expected integer, fields jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
 select darbar_private.apply_change(operation,target,row_id,expected,fields)
$$;
revoke all on function public.apply_change(uuid,text,uuid,integer,jsonb) from public;
grant execute on function public.apply_change(uuid,text,uuid,integer,jsonb) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('darbar-images','darbar-images',false,2097152,array['image/jpeg','image/png','image/webp']);
create policy private_images on storage.objects for all to authenticated
 using(bucket_id='darbar-images' and (storage.foldername(name))[1]=(select auth.uid())::text and (select auth.jwt()->>'aal')='aal2')
 with check(bucket_id='darbar-images' and (storage.foldername(name))[1]=(select auth.uid())::text and (select auth.jwt()->>'aal')='aal2');
