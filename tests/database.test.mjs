import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';

test('Owner isolation, approved wages, payment retry, bill snapshot and revocable sharing',async()=>{
  const db=new PGlite();
  try{
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create schema storage;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql as
        'select nullif(current_setting(''request.uid'',true),'''')::uuid';
      create function auth.jwt() returns jsonb language sql as
        'select jsonb_build_object(''aal'',current_setting(''request.aal'',true))';
      grant usage on schema auth to anon,authenticated;
      create table storage.buckets(id text,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
      create table storage.objects(bucket_id text,name text);
      alter table storage.objects enable row level security;
      create function storage.foldername(text) returns text[] language sql as 'select string_to_array($1,''/'')';
    `);
    const directory=new URL('../supabase/migrations/',import.meta.url);
    for(const file of (await readdir(directory)).sort()) await db.exec(await readFile(new URL(file,directory),'utf8'));
    const owner=randomUUID(), other=randomUUID(), palace=randomUUID(),event=randomUUID(),worker=randomUUID(),assignment=randomUUID(),payment=randomUUID(),bill=randomUUID();
    await db.query('insert into auth.users values($1),($2)',[owner,other]);
    await db.exec('set role authenticated');
    const identity=async(id,aal)=>db.query("select set_config('request.uid',$1,false),set_config('request.aal',$2,false)",[id,aal]);
    const first=async(sql,args=[])=>(await db.query(sql,args)).rows[0];
    const change=async(table,id,fields,version=null,op=id)=>(await first('select public.apply_change($1,$2,$3,$4,$5) result',[op,table,id,version,JSON.stringify(fields)])).result;
    await identity(owner,'aal1');
    await assert.rejects(change('work_bases',palace,{name:'Fixture'}),/Verification required/);
    await identity(owner,'aal2');
    await change('profiles',owner,{name:'Owner fixture',business:'Fixture Catering',username:'fixture_owner'});
    await change('work_bases',palace,{name:'Fixture'});
    await change('event_dates',event,{work_base_id:palace,name:'Fixture event',event_date:'2026-12-27',status:'Fixed'});
    await change('workers',worker,{name:'Fixture helper',normalized_phone:'+919000000001',rate:100000,overtime_rate:10000});
    const assigned=await change('worker_assignments',assignment,{event_date_id:event,worker_id:worker,attendance:'Half Day',minutes:120});
    assert.equal(assigned.earned,70000);
    await change('workers',worker,{rate:200000},1,randomUUID());
    await change('event_dates',event,{status:'Completed'},1,randomUUID());
    assert.equal(Number((await first('select earned from public.worker_assignments where id=$1 and approved',[assignment])).earned),70000);
    const fields={worker_id:worker,event_date_id:event,amount:20000,kind:'Kharchi',method:'Cash',payment_date:'2026-12-27'};
    await change('payments',payment,fields);
    await change('payments',payment,fields);
    assert.equal(Number((await first('select sum(amount) total from public.payments')).total),20000);
    const regular=randomUUID();
    await change('payments',regular,{...fields,event_date_id:null,amount:40000,kind:'Payment'});
    assert.equal(Number((await first('select sum(amount) total from public.payment_allocations where event_date_id=$1',[event])).total),60000);
    await change('payments',randomUUID(),{...fields,kind:'Reversal',reverses:regular,notes:'Fixture reversal'});
    assert.equal(Number((await first('select sum(amount) total from public.payment_allocations where event_date_id=$1',[event])).total),20000);
    await assert.rejects(db.query('delete from public.payments where id=$1',[payment]),/permission denied/);
    const saved=(await first("select public.create_bill($1,$2,'Temporary Bill','') result",[event,bill])).result;
    assert.equal(saved.snapshot.wages,70000);
    const cost=await change('misc_items',randomUUID(),{event_date_id:event,name:'Fuel',quantity:1.005,rate:100});
    assert.equal(cost.amount,101);
    assert.equal((await first('select snapshot from public.bills where id=$1',[bill])).snapshot.misc,0);
    const {result:{token}}=await first('select public.share_record($1,7,null,null) result',[worker]);
    await identity(other,'aal2');
    await assert.rejects(change('profiles',other,{username:'FIXTURE_OWNER'}),/profiles_username_unique/);
    assert.equal((await db.query('select * from public.workers')).rows.length,0);
    await assert.rejects(change('payments',randomUUID(),fields),/foreign key/);
    await db.exec('reset role; set role anon');
    assert.equal((await first('select public.read_share($1) result',[token])).result.balance,50000);
    await assert.rejects(db.query('select * from public.workers'),/permission denied/);
    await db.exec('reset role; set role authenticated');
    await identity(owner,'aal2');
    await db.query('select public.revoke_shares($1)',[worker]);
    assert.equal((await first('select public.read_share($1) result',[token])).result,null);
    await db.exec('reset role');
    await db.query('delete from auth.users where id=$1',[owner]);
    assert.equal(Number((await first('select count(*) total from public.payments')).total),0);
    assert.equal(Number((await first('select count(*) total from auth.users where id=$1',[other])).total),1);
  }finally{await db.close();}
});
