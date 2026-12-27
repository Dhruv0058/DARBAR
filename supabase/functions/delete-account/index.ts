import {createClient} from 'npm:@supabase/supabase-js@2.98.0';

Deno.serve(async req=>{
  const origin=Deno.env.get('DARBAR_APP_ORIGIN')??'https://darbar-crew-event-ledger.focusedgrant256.chatgpt.site';
  const headers={'Access-Control-Allow-Origin':origin??'null','Access-Control-Allow-Headers':'authorization,apikey,x-client-info,content-type','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store','Content-Type':'application/json','Vary':'Origin'};
  const json=(body:object,status:number)=>new Response(JSON.stringify(body),{headers,status});
  if(!origin||req.headers.get('origin')!==origin) return json({error:'Unavailable'},403);
  if(req.method==='OPTIONS') return new Response(null,{headers,status:204});
  if(req.method!=='POST') return json({error:'Unavailable'},405);
  try{
    const token=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
    if(!token) return json({error:'Sign in required'},401);
    const {password,confirmation}=await req.json();
    if(confirmation!=='DELETE') return json({error:'Confirmation required'},400);
    const url=Deno.env.get('SUPABASE_URL')!;
    const auth=createClient(url,Deno.env.get('SUPABASE_ANON_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:{user},error}=await auth.auth.getUser(token);
    if(error||!user?.email||!user.email_confirmed_at) return json({error:'Verified email sign-in required'},403);
    const hasPassword=user.identities?.some(i=>i.provider==='email')??user.app_metadata?.provider==='email';
    if(hasPassword){
      if(typeof password!=='string'||password.length<1||password.length>128) return json({error:'Password required'},400);
      const proof=await auth.auth.signInWithPassword({email:user.email,password});
      if(proof.error||proof.data.user?.id!==user.id) return json({error:'Could not verify password'},403);
    }
    const admin=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
    const bucket=admin.storage.from('darbar-images');
    for(;;){
      const {data:files,error:listError}=await bucket.list(user.id,{limit:100});
      if(listError) throw listError;
      if(!files.length) break;
      const {error:removeError}=await bucket.remove(files.map(file=>user.id+'/'+file.name));
      if(removeError) throw removeError;
    }
    const deleted=await admin.auth.admin.deleteUser(user.id);
    if(deleted.error) throw deleted.error;
    return json({deleted:true},200);
  }catch{return json({error:'Could not finish deleting the account'},503);}
});
