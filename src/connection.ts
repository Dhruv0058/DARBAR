export type Connection={url:string;key:string};
const storageKey='darbar.project.v1';
export function parseConnection(url:string,key:string):Connection {
  const parsed=new URL(url.trim());
  if(parsed.protocol!=='https:'||!/^([a-z0-9-]+)\.supabase\.co$/.test(parsed.hostname)||parsed.port||parsed.username||parsed.password||parsed.pathname!=='/'||parsed.search||parsed.hash) throw Error('Use the HTTPS project URL from your Supabase dashboard.');
  key=key.trim();
  let legacyAnon=false;
  try {legacyAnon=JSON.parse(atob((key.split('.')[1]??'').replace(/-/g,'+').replace(/_/g,'/'))).role==='anon';}catch { /* Publishable keys are not JWTs. */ }
  if(!/^sb_publishable_[\w-]+$/.test(key)&&!legacyAnon) throw Error('Enter a publishable key or a legacy anon key.');
  return {url:parsed.origin,key};
}
export function getConnection():Connection|null {
  try{
    const url=import.meta.env.VITE_SUPABASE_URL,key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    if(url&&key) return parseConnection(url,key);
    const saved=localStorage.getItem(storageKey);
    if(saved){const config=JSON.parse(saved);return parseConnection(config.url,config.key);}
  }catch { /* An invalid saved configuration is ignored. */ }
  return hostedProject;
}
export async function checkConnection(config:Connection){
  const response=await fetch(config.url+'/auth/v1/settings',{headers:{apikey:config.key},cache:'no-store',signal:AbortSignal.timeout(12000)});
  if(!response.ok) throw Error('Supabase rejected the project URL or publishable key.');
  const health=await fetch(config.url+'/rest/v1/rpc/darbar_health',{method:'POST',headers:{apikey:config.key,'Content-Type':'application/json'},body:'{}',cache:'no-store',signal:AbortSignal.timeout(12000)});
  return {installed:health.ok,settings:await response.json()};
}
export function saveConnection(config:Connection){localStorage.setItem(storageKey,JSON.stringify(config));}
import {hostedProject} from './site-project';

