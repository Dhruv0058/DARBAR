import {type FormEvent,useEffect,useState} from 'react';
import {Eye,EyeOff} from 'lucide-react';
import {Link,useLocation,useNavigate} from 'react-router-dom';
import type {Session} from '@supabase/supabase-js';
import {client,phone} from './data';

export function Wordmark(){
  return <div className="wordmark"><svg className="brand-arch" width="39" height="44" viewBox="0 0 44 49" fill="none" aria-hidden="true"><path d="M3 45h38M7 42V24c0-9 11-12 15-20 4 8 15 11 15 20v18M13 42V27c0-6 6-8 9-13 3 5 9 7 9 13v15M18 42V29c0-3 2-5 4-6 2 1 4 3 4 6v13M6 35h8m16 0h8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg>DARBAR</div>;
}
type Stage='login'|'signup'|'forgot'|'phone'|'factor'|'reset';
export default function Auth({session,recovering,onReady}:{session:Session|null;recovering:boolean;onReady:()=>void}){
  const {pathname}=useLocation();
  const navigate=useNavigate();
  const [stage,setStage]=useState<Stage>(()=>session?(session.user.phone_confirmed_at||recovering?'factor':'phone'):pathname==='/signup'?'signup':pathname==='/forgot-password'?'forgot':'login');
  const [show,setShow]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [pendingPhone,setPendingPhone]=useState('');
  const [challenge,setChallenge]=useState<{factorId:string;challengeId:string}>();
  const [sentAt,setSentAt]=useState(0);
  const [clock,setClock]=useState(Date.now);
  useEffect(()=>{
    if(!session){setStage(pathname==='/signup'?'signup':pathname==='/forgot-password'?'forgot':'login');return;}
    setStage(current=>current==='reset'?current:session.user.phone_confirmed_at||recovering?'factor':'phone');
  },[session?.user.id,session?.user.phone_confirmed_at,pathname,recovering]);
  useEffect(()=>{
    if(!sentAt) return;
    const timer=setInterval(()=>setClock(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[sentAt]);
  const cooldown=Math.max(0,Math.ceil((sentAt+60000-clock)/1000));
  function sent(message:string){const now=Date.now();setSentAt(now);setClock(now);setNotice(message);}
  async function sendFactor(){
    const {data,error}=await client!.auth.mfa.listFactors();
    if(error) throw error;
    let factorId=data.phone.find(f=>f.status==='verified')?.id;
    if(!factorId){
      if(recovering) throw Error('Password recovery needs an enrolled mobile factor. Contact your project administrator.');
      if(!session?.user.phone||!session.user.phone_confirmed_at) throw Error('Verify your registered mobile first.');
      factorId=data.all.find(f=>f.factor_type==='phone'&&f.status==='unverified')?.id;
      if(!factorId){
        const enrollment=await client!.auth.mfa.enroll({factorType:'phone',phone:phone(session.user.phone),friendlyName:'DARBAR mobile'});
        if(enrollment.error) throw enrollment.error;
        factorId=enrollment.data.id;
      }
    }
    const result=await client!.auth.mfa.challenge({factorId,channel:'sms'});
    if(result.error) throw result.error;
    setChallenge({factorId,challengeId:result.data.id});sent('Code sent to your registered mobile.');
  }
  async function run(work:()=>Promise<void>){
    if(busy) return;
    setBusy(true);setError('');setNotice('');
    try{if(!client) throw Error('Connect a Supabase project first.');await work();}
    catch(e){setError(e instanceof Error?e.message:'Request failed. Try again.');}
    finally{setBusy(false);}
  }
  async function sendPhone(mobile:string){
    const {data,error}=await client!.auth.updateUser({phone:mobile});
    if(error) throw error;
    if(data.user.phone?.replace(/^\+/,'')===mobile.replace(/^\+/,'')&&data.user.phone_confirmed_at) throw Error('Enable phone confirmations in Supabase. DARBAR requires a verified SMS challenge.');
    setPendingPhone(mobile);sent('Verification code sent by SMS.');
  }
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const form=new FormData(e.currentTarget);
    const value=(name:string)=>String(form.get(name)??'');
    const origin=location.origin+'/';
    void run(async()=>{
      if(stage==='signup'){
        if(value('password')!==value('confirm')) throw Error('Passwords must match.');
        const username=value('username').trim().toLowerCase();
        if(!/^[a-z][a-z0-9_]{2,29}$/.test(username)) throw Error('Use 3–30 letters, digits or underscores, starting with a letter.');
        const {data,error}=await client!.auth.signUp({email:value('email').trim(),password:value('password'),options:{emailRedirectTo:origin,data:{
          name:value('name').trim(),business:value('business').trim(),username,requested_phone:phone(value('mobile'))
        }}});
        if(error) throw error;
        if(data.session) setStage('phone');
        else setNotice('Open the confirmation email, then verify your mobile by SMS.');
      }else if(stage==='forgot'){
        const {error}=await client!.auth.resetPasswordForEmail(value('email').trim(),{redirectTo:origin});
        if(error?.status===429) throw Error('Please wait before requesting another recovery link.');
        setNotice('If this email is registered, a recovery link will arrive shortly.');
      }else if(stage==='phone'){
        if(!pendingPhone){await sendPhone(phone(value('mobile')));return;}
        const result=await client!.auth.verifyOtp({phone:pendingPhone,token:value('code'),type:'phone_change'});
        if(result.error) throw result.error;
        setSentAt(0);setPendingPhone('');setStage('factor');
      }else if(stage==='factor'&&challenge){
        const result=await client!.auth.mfa.verify({...challenge,code:value('code')});
        if(result.error) throw Error('The code is incorrect or expired. Request another code if needed.');
        if(recovering) setStage('reset');else onReady();
      }else if(stage==='reset'){
        if(value('password')!==value('confirm')) throw Error('Passwords must match.');
        const {error}=await client!.auth.updateUser({password:value('password')});
        if(error) throw error;
        const signedOut=await client!.auth.signOut({scope:'global'});
        if(signedOut.error) throw signedOut.error;
        setStage('login');navigate('/login');setNotice('Password updated. Sign in again.');
      }else if(stage==='login'){
        const identifier=value('login').trim();
        if(/^[a-z][a-z0-9_]{2,29}$/i.test(identifier)){
          const response=await client!.functions.invoke('username-sign-in',{body:{username:identifier,password:value('password')}});
          if(response.error||!response.data) throw Error('Could not sign in with this username. Check your details or use your mobile.');
          const {error}=await client!.auth.setSession(response.data);
          if(error) throw Error('Could not start the session.');
        }else{
          const {error}=await client!.auth.signInWithPassword({phone:phone(identifier),password:value('password')});
          if(error) throw Error('Could not sign in. Check your mobile and password.');
        }
      }
    });
  }
  const passwords=['signup','login','reset'].includes(stage);
  const titles={login:'Sign In',signup:'Create Account',forgot:'Forgot Password',phone:'Verify mobile',factor:'SMS verification',reset:'Set a new password'};
  return <main className="auth"><section className="auth-panel">
    <Link className="home-brand" to="/"><Wordmark/></Link><div className="gold-rule"/>
    {!session&&<nav className="auth-tabs" aria-label="Account"><Link to="/login">Sign In</Link><Link to="/signup">Create Account</Link><Link to="/forgot-password">Forgot Password</Link></nav>}
    <h1>{titles[stage]}</h1>
    {!client&&<p className="notice">Connect a project to enable account access. <Link to="/connect">Supabase connection</Link></p>}
    <form key={stage+(pendingPhone?'otp':'')} onSubmit={submit}>
      {stage==='signup'&&<>
        <label>Full name<input name="name" autoComplete="name" maxLength={160} required/></label>
        <label>Business name<input name="business" autoComplete="organization" maxLength={160} required/></label>
        <label>Username<input name="username" autoComplete="username" autoCapitalize="none" minLength={3} maxLength={30} required/></label>
        <label>Mobile number (+91)<input name="mobile" type="tel" autoComplete="tel" required/></label>
      </>}
      {stage==='login'&&<label>Username or mobile number<input name="login" autoComplete="username" required/></label>}
      {['signup','forgot'].includes(stage)&&<label>Recovery email<input name="email" type="email" autoComplete="email" required/></label>}
      {passwords&&<label>{stage==='login'?'Password':'New password'}<span className="password">
        <input name="password" type={show?'text':'password'} autoComplete={stage==='login'?'current-password':'new-password'} minLength={stage==='login'?undefined:12} maxLength={128} required/>
        <button type="button" aria-label={show?'Hide password':'Show password'} onClick={()=>setShow(!show)}>{show?<EyeOff size={20}/>:<Eye size={20}/>}</button>
      </span></label>}
      {['signup','reset'].includes(stage)&&<label>Confirm password<input type={show?'text':'password'} name="confirm" minLength={12} required autoComplete="new-password"/></label>}
      {stage==='phone'&&!pendingPhone&&<label>Mobile number (+91)<input name="mobile" type="tel" autoComplete="tel" defaultValue={session?.user.user_metadata.requested_phone} required/></label>}
      {((stage==='phone'&&pendingPhone)||(stage==='factor'&&challenge))&&<label>SMS code<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" autoFocus required/></label>}
      {notice&&<p role="status">{notice}</p>}{error&&<p role="alert" className="error">{error}</p>}
      {stage==='factor'&&!challenge?<button className="primary" type="button" disabled={busy} onClick={()=>void run(sendFactor)}>Send SMS code</button>
        :<button className="primary" disabled={busy||!client}>{busy?'Please wait…':({login:'Sign in',signup:'Send confirmation email',forgot:'Send recovery link',phone:pendingPhone?'Verify mobile':'Send OTP',factor:'Verify code',reset:'Save password'}[stage])}</button>}
      {((stage==='factor'&&challenge)||(stage==='phone'&&pendingPhone))&&<button type="button" disabled={busy||cooldown>0} onClick={()=>void run(stage==='factor'?sendFactor:async()=>{
        const {error}=await client!.auth.resend({phone:pendingPhone,type:'phone_change'});
        if(error) throw error;sent('Verification code sent by SMS.');
      })}>{cooldown?`Resend in ${cooldown}s`:'Resend code'}</button>}
      {session&&<button type="button" disabled={busy} onClick={()=>void run(async()=>{
        await client!.auth.signOut({scope:'local'});navigate('/login');
      })}>Back to sign in</button>}
    </form>
  </section></main>;
}
