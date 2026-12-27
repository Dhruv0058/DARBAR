create function public.duplicate_event(source_id uuid,new_id uuid,new_date date,copy_helpers boolean,copy_items boolean,keep_rates boolean)
returns uuid language plpgsql security invoker set search_path='' as $$
declare e public.event_dates; a record; item record;
begin
 select * into strict e from public.event_dates where id=source_id;
 perform darbar_private.apply_change(new_id,'event_dates',new_id,null,jsonb_build_object(
   'work_base_id',e.work_base_id,'event_date',new_date,'name',e.name,'function_type',e.function_type,
   'period',e.period,'reporting_time',e.reporting_time,'required',e.required,'notes',e.notes,'status','Enquiry'));
 if copy_helpers then
   for a in select wa.*,w.archived from public.worker_assignments wa join public.workers w on w.id=wa.worker_id
     where wa.event_date_id=source_id and not wa.removed and not w.archived
   loop
     if not exists(select 1 from public.worker_assignments where event_date_id=new_id and worker_id=a.worker_id) then
       declare rid uuid := gen_random_uuid(); copied jsonb;
       begin
         copied := darbar_private.apply_change(rid,'worker_assignments',rid,null,jsonb_build_object(
           'event_date_id',new_id,'worker_id',a.worker_id,'attendance',a.attendance,'minutes',a.minutes));
         if keep_rates then
           perform darbar_private.apply_change(gen_random_uuid(),'worker_assignments',rid,(copied->>'version')::integer,
             jsonb_build_object('rate',a.rate,'overtime_rate',a.overtime_rate));
         end if;
       end;
     end if;
   end loop;
 end if;
 if copy_items and not exists(select 1 from public.misc_items where event_date_id=new_id) then
   for item in select * from public.misc_items where event_date_id=source_id and not removed loop
     declare rid uuid := gen_random_uuid();
     begin
       perform darbar_private.apply_change(rid,'misc_items',rid,null,jsonb_build_object(
         'event_date_id',new_id,'name',item.name,'quantity',item.quantity,'unit',item.unit,'rate',item.rate));
     end;
   end loop;
 end if;
 return new_id;
end $$;
revoke all on function public.duplicate_event(uuid,uuid,date,boolean,boolean,boolean) from public;
grant execute on function public.duplicate_event(uuid,uuid,date,boolean,boolean,boolean) to authenticated;

create function public.copy_event_helpers(source_id uuid, destination_id uuid)
returns integer language plpgsql security invoker set search_path='' as $$
declare current_event public.event_dates; previous_event public.event_dates; helper record; rid uuid; copied integer:=0;
begin
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 select * into strict current_event from public.event_dates where id=destination_id;
 select * into strict previous_event from public.event_dates where id=source_id;
 if previous_event.work_base_id<>current_event.work_base_id or source_id=destination_id then
   raise exception 'Choose a previous event at this palace';
 end if;
 for helper in select a.worker_id,a.attendance from public.worker_assignments a join public.workers w on w.id=a.worker_id
   where a.event_date_id=source_id and not a.removed and not w.archived
   and not exists(select 1 from public.worker_assignments other where other.event_date_id=destination_id and other.worker_id=a.worker_id)
 loop
   rid:=gen_random_uuid();
   perform darbar_private.apply_change(rid,'worker_assignments',rid,null,jsonb_build_object(
     'event_date_id',destination_id,'worker_id',helper.worker_id,'attendance',helper.attendance));
   copied:=copied+1;
 end loop;
 return copied;
end $$;
revoke all on function public.copy_event_helpers(uuid,uuid) from public;
grant execute on function public.copy_event_helpers(uuid,uuid) to authenticated;

create function public.create_bill(event_id uuid,bill_id uuid,bill_kind text,notes text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare snapshot jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 select jsonb_build_object('business',coalesce(nullif(p.business,''),'DARBAR'),'phone',p.phone,
    'signature',p.signature,'event',e.name,'venue',b.name,'date',e.event_date,'notes',create_bill.notes,
    'charges',coalesce(w.charges,'[]'::jsonb),'wages',coalesce(w.total,0),
    'items',coalesce(m.items,'[]'::jsonb),'misc',coalesce(m.total,0))
 into strict snapshot
 from public.event_dates e join public.work_bases b on b.id=e.work_base_id
 left join public.profiles p on p.user_id=e.user_id
 left join lateral (
   select jsonb_agg(jsonb_build_object('label',attendance,'count',count,'base',base,'overtime',overtime,'adjustments',adjustments)) charges,
     sum(total) total
   from (
     select attendance,count(*) count,sum(case attendance when 'Full Day' then rate when 'Half Day' then (rate::bigint+1)/2 else 0 end) base,
       sum((minutes::bigint*overtime_rate+30)/60) overtime,sum(adjustment) adjustments,sum(earned) total
     from public.worker_assignments where event_date_id=e.id and not removed group by attendance
   ) grouped
 ) w on true
 left join lateral (
   select jsonb_agg(jsonb_build_object('name',name,'quantity',quantity,'unit',unit,'rate',rate,'amount',amount) order by id) items,
     sum(amount) total from public.misc_items where event_date_id=e.id and not removed
 ) m on true
 where e.id=event_id;
 return darbar_private.apply_change(bill_id,'bills',bill_id,null,
   jsonb_build_object('event_date_id',event_id,'kind',bill_kind,'snapshot',snapshot));
end $$;
revoke all on function public.create_bill(uuid,uuid,text,text) from public;
grant execute on function public.create_bill(uuid,uuid,text,text) to authenticated;
