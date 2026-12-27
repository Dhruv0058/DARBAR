import {useEffect,useRef,useState} from 'react';
import type {Session} from '@supabase/supabase-js';
import {AuthFrame} from './auth';
import {client} from './data';

export function readAuthCallback(){
  const query=new URLSearchParams(location.search);
  const fragment=new URLSearchParams(location.hash.slice(1));
  const mode=query.get('auth');
  const tokenHash=fragment.get('token_hash')??query.get('token_hash');
  const code=query.get('code');
  const error=query.has('error')||fragment.has('error')||fragment.has('access_token');
  if(!tokenHash&&!code&&!error&&mode!=='callback'&&mode!=='recovery') return null;
  return {tokenHash,code,error,recovery:mode==='recovery'||fragment.get('type')==='recovery'};
}
export type Callback=NonNullable<ReturnType<typeof readAuthCallback>>;
export default function AuthCallback({input,complete}:{input:Callback;complete:(session:Session,recovery:boolean)=>void}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(!client||input.error||(!input.tokenHash&&!input.code));
  const started=useRef(false);
  const completeRef=useRef(complete);
  completeRef.current=complete;
  async function exchange(){
    if(started.current||!client) return;
    started.current=true;setBusy(true);
    try{
      if(input.tokenHash){
        // Supabase names its email-link redemption endpoint verifyOtp. No code is shown or entered.
        const {data,error}=await client.auth.verifyOtp({token_hash:input.tokenHash,type:input.recovery?'recovery':'email'});
        if(error||!data.session?.user.email_confirmed_at) throw Error('Invalid email link.');
        completeRef.current(data.session,input.recovery);
      }else if(input.code){
        const {data,error}=await client.auth.exchangeCodeForSession(input.code);
        if(error||!data.session?.user.email_confirmed_at) throw Error('Invalid callback.');
        // The installed Auth SDK returns redirectType from the stored PKCE verifier.
        const verifiedRecovery='redirectType' in data&&data.redirectType==='recovery';
        if(input.recovery&&!verifiedRecovery) throw Error('Invalid recovery session.');
        completeRef.current(data.session,verifiedRecovery);
      }
    }catch{
      setError(true);
      history.replaceState(history.state,'',location.pathname+'#/'+(input.recovery?'forgot-password':'login'));
    }finally{setBusy(false);}
  }
  useEffect(()=>{
    // OAuth needs an automatic exchange. Email links require a deliberate click,
    // so opening the URL in a mail client's link scanner doesn't redeem it.
    if(input.code&&!input.tokenHash&&!error) void exchange();
  },[]);
  return <AuthFrame title={error?'This sign-in link is unavailable':input.recovery?'Recover your account':'Complete sign-in'} links={false}>
    {error?<><p role="alert">The link may be expired, already used, or opened in a different browser. Request a fresh link or sign in again.</p>
      <div className="auth-actions"><a className="button primary" href={'/#/'+(input.recovery?'forgot-password':'resend-verification')}>Request a new email</a><a className="button" href="/#/login">Sign in</a></div></>
      :<><p role="status">{busy?'Verifying with Supabase…':input.recovery?'Continue to verify your password reset link.':'Continue to verify your email and open DARBAR.'}</p>
        {input.tokenHash&&<button className="primary" disabled={busy} onClick={()=>void exchange()}>{busy?'Verifying…':'Continue'}</button>}</>}
  </AuthFrame>;
}
