import {type FormEvent,useRef,useState} from 'react';
import {Check,Eye,EyeOff,LoaderCircle} from 'lucide-react';
import {Link,useLocation,useNavigate} from 'react-router-dom';
import type {Session} from '@supabase/supabase-js';
import {client,url,key} from './data';

export function Wordmark(){
  return <div className="wordmark"><svg className="brand-arch" width="39" height="44" viewBox="0 0 44 49" fill="none" aria-hidden="true"><path d="M3 45h38M7 42V24c0-9 11-12 15-20 4 8 15 11 15 20v18M13 42V27c0-6 6-8 9-13 3 5 9 7 9 13v15M18 42V29c0-3 2-5 4-6 2 1 4 3 4 6v13M6 35h8m16 0h8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg>DARBAR</div>;
}

type Stage='login'|'signup'|'forgot'|'resend'|'reset';
const titles={login:'Sign In',signup:'Create Account',forgot:'Forgot Password',resend:'Verify Email',reset:'Set a new password'};
const actions={login:'Sign in',signup:'Create account',forgot:'Send password reset email',resend:'Send verification code',reset:'Save password'};
export const callbackURL=(mode:'callback'|'recovery')=>new URL('/?auth='+mode,location.origin).href;
const emailValue=(value:string)=>value.trim().toLowerCase();

export function AuthFrame({title,children,links=true}:{title:string;children:React.ReactNode;links?:boolean}){
  return <main className="auth"><section className="auth-panel"><Link className="home-brand" to="/"><Wordmark/></Link><div className="gold-rule"/>
    {links&&<nav className="auth-tabs" aria-label="Account"><Link to="/login">Sign In</Link><Link to="/signup">Create Account</Link><Link to="/forgot-password">Forgot Password</Link></nav>}
    <h1>{title}</h1>{children}
  </section></main>;
}
function message(e:unknown){
  const authError=e as {code?:string;status?:number;message?:string};
  if(authError?.code==='email_not_confirmed') return 'Verify your email with the 6-digit code first. You can request a new code below.';
  if(authError?.status===429) return 'Too many requests. Wait before requesting a new email.';
  if(['email_address_not_authorized','over_email_send_rate_limit','email_provider_disabled'].includes(authError?.code??'')) return 'Email delivery is restricted by the Supabase project. Try again later or contact the project administrator.';
  if(authError?.code==='invalid_credentials') return 'That email and password did not match. Try again or reset your password.';
  return e instanceof Error?e.message:'Could not complete the request. Try again.';
}

export default function Auth({recovery,onReset}:{recovery:Session|null;onReset:()=>void}){
  const {pathname}=useLocation();
  const navigate=useNavigate();
  const stage:Stage=recovery?'reset':pathname==='/signup'?'signup':pathname==='/forgot-password'?'forgot':pathname==='/resend-verification'?'resend':'login';
  const [show,setShow]=useState(false);
  const [busy,setBusy]=useState('');
  const lock=useRef(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [email,setEmail]=useState('');
  const [verifyEmail,setVerifyEmail]=useState('');
  const [verifyType,setVerifyType]=useState<'signup'|'recovery'>('signup');
  const [recoveryOtp,setRecoveryOtp]=useState<Session|null>(null);
  const [lastSent,setLastSent]=useState(0);
  const activeRecovery=recovery??recoveryOtp;
  const effectiveStage:Stage=activeRecovery?'reset':stage;
  const passwords=stage==='login'||stage==='signup'||stage==='reset';
  async function run(label:string,work:()=>Promise<void>){
    if(lock.current) return;
    lock.current=true;setBusy(label);setError('');setNotice('');
    try{if(!client) throw Error('Connect a Supabase project first.');await work();}
    catch(e){setError(message(e));}
    finally{lock.current=false;setBusy('');}
  }
  function google(){
    void run('Connecting to Google…',async()=>{
      const response=await fetch(url+'/auth/v1/settings',{headers:{apikey:key!},cache:'no-store',signal:AbortSignal.timeout(12000)});
      if(!response.ok) throw Error('Could not reach the sign-in service.');
      const settings=await response.json();
      if(settings.external?.google!==true) throw Error('Google sign-in is unavailable until it is enabled in Supabase.');
      const {data,error}=await client!.auth.signInWithOAuth({provider:'google',options:{redirectTo:callbackURL('callback'),queryParams:{prompt:'select_account'},skipBrowserRedirect:true}});
      if(error||!data.url) throw error??Error('Google sign-in is unavailable.');
      location.assign(data.url);
    });
  }
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const form=new FormData(e.currentTarget);
    const value=(name:string)=>String(form.get(name)??'');
    const password=value('password');
    void run(stage==='login'?'Signing in…':stage==='reset'?'Saving password…':'Requesting email…',async()=>{
      if(stage==='login'){
        const {error}=await client!.auth.signInWithPassword({email:emailValue(email),password});
        if(error) throw error;
        navigate('/palaces',{replace:true});
        return;
      }
      if(effectiveStage==='reset'){
        if(password!==value('confirm')) throw Error('Passwords must match.');
        const {data}=await client!.auth.getSession();
        if(!activeRecovery||data.session?.user.id!==activeRecovery.user.id||data.session.access_token!==activeRecovery.access_token){
          throw Error('This recovery session has expired. Request a new password reset code.');
        }
        const {error}=await client!.auth.updateUser({password});
        if(error) throw error;
        const result=await client!.auth.signOut({scope:'global'});
        if(result.error) throw result.error;
        setRecoveryOtp(null);
        onReset();
        navigate('/login',{replace:true});
        setNotice('Password updated. Sign in with your new password.');
        return;
      }
      if(verifyEmail){
        const token=value('otp').trim();
        if(!/^\d{6}$/.test(token)) throw Error('Enter the 6-digit code from your email.');
        const {data,error}=await client!.auth.verifyOtp({email:verifyEmail,token,type:verifyType});
        if(error) throw error;
        if(data.session){
          if(verifyType==='recovery'){setVerifyEmail('');setRecoveryOtp(data.session);return;}
          navigate('/palaces',{replace:true});return;
        }
        throw Error('Verification succeeded, but no session was created. Try signing in.');
      }
      const address=emailValue(email);
      if(Date.now()-lastSent<60000) throw Error('Wait one minute before requesting another email.');
      if(stage==='signup'){
        if(password!==value('confirm')) throw Error('Passwords must match.');
        const {data,error}=await client!.auth.signUp({email:address,password,options:{
          data:{name:value('name').trim(),business:value('business').trim()}
        }});
        if(error) throw error;
        if(data.session){navigate('/palaces',{replace:true});return;}
        setVerifyType('signup');
        setVerifyEmail(address);
        setNotice('Enter the 6-digit code sent to your email to verify and sign in.');
      }else if(stage==='forgot'){
        const {error}=await client!.auth.resetPasswordForEmail(address);
        if(error) throw error;
        setVerifyType('recovery');
        setVerifyEmail(address);
        setNotice('If an account exists, enter the 6-digit reset code sent to your inbox.');
      }else{
        const {error}=await client!.auth.resend({type:'signup',email:address});
        if(error) throw error;
        setVerifyType('signup');
        setVerifyEmail(address);
        setNotice('If this address still needs verification, enter the 6-digit code sent to your inbox.');
      }
      setLastSent(Date.now());
    });
  }
  if(verifyEmail&&!activeRecovery){
    return <AuthFrame title={verifyType==='recovery'?'Reset Password':'Verify Email'} links={!recovery}>
      <form className="auth-form" key="verify" onSubmit={submit} aria-busy={!!busy}>
        <p className="muted">Code sent to <strong>{verifyEmail}</strong></p>
        <label>6-digit verification code<input name="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="000000" required/></label>
        {notice&&<p role="status" className="auth-success"><Check size={18}/>{notice}</p>}
        {error&&<p role="alert" className="error">{error}</p>}
        <button className="primary" disabled={!!busy||!client}>{busy&&<LoaderCircle className="auth-spinner" size={18}/>}<span>{busy||'Verify & sign in'}</span></button>
        <button type="button" className="secondary-cta" disabled={!!busy||!client} onClick={()=>void run('Sending code…',async()=>{
          if(Date.now()-lastSent<60000) throw Error('Wait one minute before requesting another email.');
          const {error}=verifyType==='recovery'?await client!.auth.resetPasswordForEmail(verifyEmail):await client!.auth.resend({type:'signup',email:verifyEmail});
          if(error) throw error;
          setLastSent(Date.now());
          setNotice('A new 6-digit code was sent to your inbox.');
        })}>Resend code</button>
        <button type="button" className="secondary-cta" disabled={!!busy} onClick={()=>{setVerifyEmail('');setError('');setNotice('');}}>Use a different email</button>
      </form>
    </AuthFrame>;
  }
  return <AuthFrame title={titles[effectiveStage]} links={!activeRecovery}>
    <form className="auth-form" key={effectiveStage} onSubmit={submit} aria-busy={!!busy}>
      {(stage==='signup'||stage==='login')&&<button type="button" onClick={google} disabled={!!busy||!client}>{busy==='Connecting to Google…'?<LoaderCircle size={18} className="auth-spinner"/>:<svg aria-hidden width="18" height="18" viewBox="0 0 48 48"><path fill="#4285F4" d="M43 24c0-1.2-.1-2.4-.3-3.5H24v7.2h10.7a9 9 0 0 1-4 5.8v4.8h6.5c3.8-3.4 5.8-8.4 5.8-14.3Z"/><path fill="#34A853" d="M24 44c5.4 0 10-1.8 13.2-5.7l-6.5-4.8c-1.8 1.2-4 1.9-6.7 1.9-5.2 0-9.6-3.5-11.2-8.2H6.1v5c3.3 7 10 11.8 17.9 11.8Z"/><path fill="#FBBC05" d="M12.8 27.2a12 12 0 0 1 0-7.6v-5H6.1a19.8 19.8 0 0 0 0 17.6Z"/><path fill="#EA4335" d="M24 12c3 0 5.5 1 7.5 3l5.7-5.7A19.2 19.2 0 0 0 24 4C16 4 9.4 8.4 6.1 14.6l6.7 5c1.6-4.5 6-7.6 11.2-7.6Z"/></svg>}{busy==='Connecting to Google…'?busy:'Continue with Google'}</button>}
      {stage==='signup'&&<><label>Full name<input name="name" autoComplete="name" maxLength={160} required/></label><label>Business name<input name="business" autoComplete="organization" maxLength={160} required/></label></>}
      {stage!=='reset'&&<label>Email address<input name="email" type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" required/></label>}
      {passwords&&<label>{stage==='login'?'Password':'New password'}<span className="password"><input name="password" type={show?'text':'password'} autoComplete={stage==='login'?'current-password':'new-password'} minLength={stage==='login'?undefined:12} maxLength={128} required/><button type="button" aria-label={show?'Hide password':'Show password'} onClick={()=>setShow(!show)}>{show?<EyeOff size={20}/>:<Eye size={20}/>}</button></span></label>}
      {(stage==='signup'||stage==='reset')&&<label>Confirm password<input type="password" name="confirm" minLength={12} autoComplete="new-password" required/></label>}
      {notice&&<p role="status" className="auth-success"><Check size={18}/>{notice}</p>}
      {error&&<p role="alert" className="error">{error}</p>}
      <button className="primary" disabled={!!busy||!client}>{busy&&busy!=='Connecting to Google…'&&<LoaderCircle className="auth-spinner" size={18}/>}<span>{busy&&busy!=='Connecting to Google…'?busy:actions[stage]}</span></button>
      {(stage==='signup'||stage==='login')&&<Link to="/resend-verification" className="button secondary-cta">Resend verification email</Link>}
    </form>
  </AuthFrame>;
}
