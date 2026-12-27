import {createClient} from 'npm:@supabase/supabase-js@2.98.0';

Deno.serve(async req=>{
  const origin=Deno.env.get('DARBAR_APP_ORIGIN')??'https://darbar-crew-event-ledger.focusedgrant256.chatgpt.site';
  const headers={'Access-Control-Allow-Origin':origin??'null','Access-Control-Allow-Headers':'authorization,apikey,x-client-info,content-type','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store','Content-Type':'application/json','Vary':'Origin'};
  const json=(body:object,status:number)=>new Response(JSON.stringify(body),{headers,status});
  const reject=()=>json({error:'Invalid sign-in details'},401);
  if(!origin||req.headers.get('origin')!==origin) return json({error:'Unavailable'},403);
  if(req.method==='OPTIONS') return new Response(null,{headers,status:204});
  if(req.method!=='POST') return json({error:'Unavailable'},405);
  try{
    const {username,password}=await req.json();
    if(typeof username!=='string'||!/^[a-z][a-z0-9_]{2,29}$/i.test(username)||typeof password!=='string'||password.length<1||password.length>128) return reject();
    const url=Deno.env.get('SUPABASE_URL')!;
    const auth=createClient(url,Deno.env.get('SUPABASE_ANON_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
    const admin=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:id,error}=await admin.rpc('resolve_darbar_username',{handle:username});
    if(error) return json({error:'Sign-in unavailable'},503);
    const user=id?(await admin.auth.admin.getUserById(id)).data.user:null;
    const login=user?.email?{email:user.email,password}:user?.phone?{phone:user.phone,password}:{email:'unregistered@darbar.invalid',password};
    const {data,error:signInError}=await auth.auth.signInWithPassword(login);
    if(signInError?.status===429) return json({error:'Try again later'},429);
    if(!user||!data.session||signInError||data.user?.id!==id) return reject();
    return json({access_token:data.session.access_token,refresh_token:data.session.refresh_token},200);
  }catch{return json({error:'Sign-in unavailable'},503);}
});
