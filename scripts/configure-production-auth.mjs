import {readFile} from 'node:fs/promises';

const origin='https://darbar-crew-event-ledger.focusedgrant256.chatgpt.site';
const project='xcqlmqhlbwwouzesbini';
const required=['SUPABASE_ACCESS_TOKEN','DARBAR_GOOGLE_CLIENT_ID','DARBAR_GOOGLE_CLIENT_SECRET',
  'DARBAR_SMTP_FROM','DARBAR_SMTP_HOST','DARBAR_SMTP_PORT','DARBAR_SMTP_USER','DARBAR_SMTP_PASSWORD'];
const missing=required.filter(key=>!process.env[key]?.trim());
if(missing.length) {
  process.stderr.write('Missing private environment settings: '+missing.join(', ')+'\n');
  process.exit(2);
}
const env=process.env;
const googleId=env.DARBAR_GOOGLE_CLIENT_ID.trim();
const port=Number(env.DARBAR_SMTP_PORT);
if(!/^[\w-]+\.apps\.googleusercontent\.com$/.test(googleId)||!Number.isInteger(port)||port<1||port>65535
  ||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.DARBAR_SMTP_FROM)) {
  process.stderr.write('Check the Google Web client ID, SMTP port and verified sender address.\n');
  process.exit(2);
}
const endpoint=`https://api.supabase.com/v1/projects/${project}/config/auth`;
const headers={Authorization:`Bearer ${env.SUPABASE_ACCESS_TOKEN}`,'Content-Type':'application/json'};
async function request(method,body){
  const response=await fetch(endpoint,{method,headers,body:body&&JSON.stringify(body),signal:AbortSignal.timeout(20000)});
  if(!response.ok) throw Error(`Supabase Auth configuration ${method} returned HTTP ${response.status}.`);
  return response.status===204?null:response.json();
}
const template=name=>readFile(new URL(`../supabase/templates/${name}.html`,import.meta.url),'utf8');
try{
  const current=await request('GET');
  const redirects=new Set(String(current.uri_allow_list??'').split(',').map(item=>item.trim()).filter(Boolean));
  for(const path of ['/?auth=callback','/?auth=recovery']) redirects.add(origin+path);
  await request('PATCH',{
    site_url:origin, uri_allow_list:[...redirects].join(','),
    disable_signup:false, external_email_enabled:true, mailer_autoconfirm:false,
    external_phone_enabled:false,mfa_phone_enroll_enabled:false,mfa_phone_verify_enabled:false,
    external_google_enabled:true,external_google_client_id:googleId,external_google_secret:env.DARBAR_GOOGLE_CLIENT_SECRET,
    smtp_admin_email:env.DARBAR_SMTP_FROM,smtp_host:env.DARBAR_SMTP_HOST,smtp_port:String(port),
    smtp_user:env.DARBAR_SMTP_USER,smtp_pass:env.DARBAR_SMTP_PASSWORD,smtp_sender_name:'DARBAR',
    rate_limit_email_sent:30,
    mailer_subjects_confirmation:'Verify your DARBAR email',
    mailer_templates_confirmation_content:await template('confirmation'),
    mailer_subjects_recovery:'Reset your DARBAR password',
    mailer_templates_recovery_content:await template('recovery'),
  });
  const applied=await request('GET');
  if(applied.site_url!==origin||applied.external_google_enabled!==true||applied.external_phone_enabled!==false
    ||!applied.smtp_host||![...redirects].every(entry=>String(applied.uri_allow_list).split(',').includes(entry))){
    throw Error('Auth settings did not verify after the update.');
  }
  process.stdout.write('Verified production Site URL, redirect allowlist, Google, email confirmations, and SMTP configuration. Test real Google and email delivery next.\n');
}catch(error){
  process.stderr.write((error instanceof Error?error.message:'Auth configuration failed.')+'\n');
  process.exitCode=1;
}
