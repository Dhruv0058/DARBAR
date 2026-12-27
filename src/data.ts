import { createClient } from '@supabase/supabase-js';
import Dexie, { type EntityTable } from 'dexie';
import {z} from 'zod/mini';
import {getConnection} from './connection';

const connection=getConnection();
export const url = connection?.url;
export const key = connection?.key;
export const client = url && key ? createClient(url, key) : null;
export const tables = ['work_bases','event_dates','workers','worker_assignments','payments','payment_allocations','misc_items','profiles','bills','client_payments'] as const;
export type Table = typeof tables[number];
type Fields = Record<string, string | number | boolean | null | object>;
export type Row = Fields & { id: string; version?: number };
export type Data = Record<Table, Row[]>;
type Operation = { id: string; owner: string; time: number; table: Table; row: Row; fields: Fields; error?: string };
const db = new Dexie('darbar-v2:'+ (url??'unconfigured')) as Dexie & {
  snapshots: EntityTable<{ owner: string; data: Data; checkedAt: number }, 'owner'>;
  queue: EntityTable<Operation,'id'>;
};
db.version(1).stores({ snapshots:'owner', queue:'id, owner, time' });

export const today = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export const money = (paise: number) => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2}).format(paise/100);
const amountSchema=z.string().check(z.trim(),z.regex(/^\d{1,8}(\.\d{1,2})?$/));
export const paise = (value: string) => {
  const parsed=amountSchema.safeParse(value);
  if (!parsed.success) throw Error('Enter a valid amount with up to two decimal places.');
  const [rupees, fraction = ''] = parsed.data.split('.');
  const amount = Number(rupees)*100 + Number(fraction.padEnd(2,'0'));
  if (amount > 2147483647) throw Error('Amount is too large.');
  return amount;
};
export const phone = (value: string) => {
  const digits = value.replace(/[\s()+-]/g,'').replace(/^91(?=\d{10}$)/,'');
  if (!/^[6-9]\d{9}$/.test(digits)) throw Error('Enter a valid Indian mobile number.');
  return '+91'+digits;
};
export const str = (r: Row | undefined, k: string) => String(r?.[k] ?? '');
export const num = (r: Row | undefined, k: string) => Number(r?.[k] ?? 0);
export function earned(r: Row) {
  const base = r.attendance === 'Absent' ? 0 : r.attendance === 'Half Day' ? Math.round(num(r,'rate')/2) : num(r,'rate');
  return base + Math.round(num(r,'minutes') * num(r,'overtime_rate') / 60) + num(r,'adjustment');
}
export const sum = (rows: Row[], value: (row: Row)=>number) => rows.reduce((a,r)=>a+value(r),0);
export function lineAmount(row: Row){
  const rate=num(row,'rate');
  const quantity=Math.round(num(row,'quantity')*1000);
  return Number((BigInt(quantity)*BigInt(rate)+500n)/1000n);
}
export function balance(data: Data, id: string) {
  const work = data.worker_assignments.filter(r=>r.worker_id===id && r.approved && !r.removed);
  const payments = data.payments.filter(r=>r.worker_id===id);
  const advances = sum(payments,r=>r.kind==='Kharchi'?num(r,'amount'):r.kind==='Reversal' && payments.find(p=>p.id===r.reverses)?.kind==='Kharchi'?-num(r,'amount'):0);
  const paid = sum(payments,r=>(r.kind==='Reversal'?-1:1)*num(r,'amount'));
  const total = sum(work,earned);
  return {work,payments,advances,paid,total,pending:total-paid};
}
export function eventCost(data: Data, id: string) {
  const work = data.worker_assignments.filter(r=>r.event_date_id===id && !r.removed);
  const items = data.misc_items.filter(r=>r.event_date_id===id && !r.removed);
  const wages = sum(work,earned);
  const misc = sum(items,lineAmount);
  return {work,items,wages,misc,total:wages+misc};
}
async function fetchRows(table: Table) {
  const result: Row[] = [];
  for (let offset=0;;offset+=500) {
    const {data,error} = await client!.from(table).select('*').order('id').range(offset,offset+499);
    if (error) throw error;
    result.push(...data as Row[]);
    if (data.length < 500) return result;
  }
}
export async function records(owner: string) {
  try {
    if (!navigator.onLine) throw Error('Offline');
    const data = Object.fromEntries(await Promise.all(tables.map(async table=>[table,await fetchRows(table)]))) as Data;
    await db.snapshots.put({owner,data,checkedAt:Date.now()});
    return data;
  } catch(error) {
    const cached = await db.snapshots.get(owner);
    if (!navigator.onLine && cached && Date.now()-cached.checkedAt<8*60*60*1000) return cached.data;
    throw error;
  }
}
export const queued = (owner: string) => db.queue.where('owner').equals(owner).sortBy('time');
export async function clearDevice(owner: string) {
  await db.snapshots.delete(owner);
}
export async function enqueue(owner: string, table: Table, fields: Fields, previous?: Row, id?: string) {
  const row = previous ?? {id:id ?? crypto.randomUUID()};
  const operation: Operation = {id:crypto.randomUUID(),owner,time:Date.now(),table,row,fields};
  await db.queue.add(operation);
  return operation;
}
export async function discard(id: string) { await db.queue.delete(id); }
export function overlay(data: Data, operations: Operation[]): Data {
  return operations.reduce((next,op)=>{
    const rows = next[op.table].filter(r=>r.id!==op.row.id);
    return {...next,[op.table]:[...rows,{...op.row,...op.fields}]};
  }, data);
}
const syncing = new Map<string,Promise<void>>();
export function sync(owner: string) {
  const active = syncing.get(owner);
  if (active) return active;
  const promise = flush(owner).finally(()=>syncing.delete(owner));
  syncing.set(owner,promise);
  return promise;
}
async function flush(owner: string) {
  if (!navigator.onLine) return;
  const {data: session} = await client!.auth.getSession();
  if (session.session?.user.id !== owner) throw Error('Sign in again to sync changes.');
  const {data: assurance} = await client!.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance?.currentLevel !== 'aal2') throw Error('Verify your phone to sync changes.');
  for (const op of await queued(owner)) {
    if (op.error) continue;
    const { error } = await client!.rpc('apply_change',{
      operation:op.id,target:op.table,row_id:op.row.id,expected:op.row.version ?? null,fields:op.fields
    });
    if (!error) { await discard(op.id); continue; }
    if (!error.code || ['57014','42501','PGRST301','PGRST303'].includes(error.code)) throw Error('Sync interrupted. Try again.');
    await db.queue.update(op.id,{error:error.message});
  }
}
export async function upload(owner: string, file: File) {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type)) throw Error('Choose a JPEG, PNG or WebP image.');
  const {default: compress} = await import('browser-image-compression');
  const image = await compress(file,{maxSizeMB:0.55,maxWidthOrHeight:640,fileType:'image/jpeg'});
  const path = owner+'/'+crypto.randomUUID()+'.jpg';
  const {error} = await client!.storage.from('darbar-images').upload(path,image,{contentType:'image/jpeg'});
  if (error) throw error;
  return path;
}
