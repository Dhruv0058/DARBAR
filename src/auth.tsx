import {type FormEvent,useEffect,useRef,useState} from 'react';
import {Check,Eye,EyeOff,LoaderCircle,Mail,MessageSquare} from 'lucide-react';
import {Link,useLocation,useNavigate} from 'react-router-dom';
import type {Session} from '@supabase/supabase-js';
import {client,phone} from './data';

export function Wordmark(){
  return <div className="wordmark"><svg className="brand-arch" width="39" height="44" viewBox="0 0 44 49" fill="none" aria-hidden="true"><path d="M3 45h38M7 42V24c0-9 11-12 15-20 4 8 15 11 15 20v18M13 42V27c0-6 6-8 9-13 3 5 9 7 9 13v15M18 42V29c0-3 2-5 4-6 2 1 4 3 4 6v13M6 35h8m16 0h8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg>DARBAR</div>;
}
type Channel='email'|'sms';
type Code={channel:Channel;destination:string;purpose:'signup'|'recovery'};
type Factor={id:string;challenge:string;type:'phone'|'totp';qr?:string;secret?:string};
type Route='login'|'signup'|'forgot';
const stageTitle={login:'Sign In',signup:'Create Account',forgot:'Forgot Password'};
const codeError='That code is incorrect or expired. Enter the latest code or request a new one.';
const sendError=(error:unknown,channel:Channel)=>{
  const e=error as {status?:number;code?:string;message?:string};
  if(e?.status===429||e?.code?.includes('rate_limit')) return Error('Please wait before requesting another code.');
  if(channel==='sms'&&(['phone_provider_disabled','sms_send_failed','sms_provider_disabled'].includes(e?.code??'')||/(phone|sms) provider.*disabled/i.test(e?.message??''))) return Error('SMS delivery is unavailable. Choose email if it is enabled for your account.');
  return error instanceof Error?error:Error('Could not send a code. Try again.');
};
const verifyStorage='darbar.pending-verification';
function previousCode(route:Route):Code|undefined{
  try {
    const saved=JSON.parse(sessionStorage.getItem(verifyStorage)??'null');
    return saved?.purpose===(route==='signup'?'signup':route==='forgot'?'recovery':null)?saved:undefined;
  }catch{return undefined;}
}

export default function Auth({session,recovering,onReady,onRecovery}:{session:Session|null;recovering:boolean;onReady:()=>void;onRecovery:(value:boolean)=>void}){
  const {pathname}=useLocation();
  const navigate=useNavigate();
  const route:Route=pathname==='/signup'?'signup':pathname==='/forgot-password'?'forgot':'login';
  const [show,setShow]=useState(false);
  const [confirming,setConfirming]=useState(false);
  const [busy,setBusy]=useState('');
  const lock=useRef(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [channel,setChannel]=useState<Channel>('email');
  const [code,setCode]=useState<Code>();
  const [factor,setFactor]=useState<Factor>();
  const [factorType,setFactorType]=useState<'phone'|'totp'>('totp');
  const [available,setAvailable]=useState<{phone:boolean;totp:boolean;known:boolean}>({phone:false,totp:true,known:false});
  const [reset,setReset]=useState(false);
  const [sentAt,setSentAt]=useState(0);
  const [clock,setClock]=useState(Date.now);
  useEffect(()=>{
    if(session) return;
    setCode(previousCode(route));setFactor(undefined);setReset(false);setError('');setNotice('');
  },[route,session?.user.id]);
  useEffect(()=>{
    if(!session||!client) return;
    let active=true;
    setAvailable(current=>({...current,known:false}));
    void client.auth.mfa.listFactors().then(({data,error})=>{
      if(!active) return;
      if(error||!data){setError('Could not load your security methods. Continue to retry.');setAvailable({phone:false,totp:true,known:true});return;}
      const enrolled=!!(data.phone.length||data.totp.length);
      const options={phone:!!(data.phone.length||(!enrolled&&session.user.phone_confirmed_at)),totp:!!(data.totp.length||!enrolled),known:true};
      setAvailable(options);setFactorType(data.phone.length||!options.totp?'phone':'totp');
    });
    return ()=>{active=false;};
  },[session?.user.id]);
  useEffect(()=>{
    if(!sentAt) return;
    const timer=setInterval(()=>setClock(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[sentAt]);
  const cooldown=Math.max(0,Math.ceil((sentAt+60000-clock)/1000));
  function sent(message:string){const now=Date.now();setSentAt(now);setClock(now);setNotice(message);}
  function remember(next:Code){setCode(next);sessionStorage.setItem(verifyStorage,JSON.stringify(next));}
  function clearCode(){setCode(undefined);sessionStorage.removeItem(verifyStorage);setSentAt(0);setNotice('');}
  async function run(label:string,work:()=>Promise<void>){
    if(lock.current) return;
    lock.current=true;setBusy(label);setError('');setNotice('');
    try{if(!client) throw Error('Connect a Supabase project first.');await work();}
    catch(e){setError(e instanceof Error?e.message:'Request failed. Try again.');}
    finally{lock.current=false;setBusy('');}
  }
  async function requestRecovery(next:Code){
    if(next.channel==='email'){
      const result=await client!.auth.resetPasswordForEmail(next.destination,{redirectTo:location.origin+'/'});
      if(result.error) throw sendError(result.error,'email');
    }else{
      const result=await client!.auth.signInWithOtp({phone:next.destination,options:{shouldCreateUser:false,channel:'sms'}});
      if(result.error) throw sendError(result.error,'sms');
    }
  }
  async function resend(){
    if(!code) return;
    if(code.purpose==='recovery') await requestRecovery(code);
    else {
      const result=await client!.auth.resend(code.channel==='email'?{email:code.destination,type:'signup',options:{emailRedirectTo:location.origin+'/'}}:{phone:code.destination,type:'sms'});
      if(result.error) throw sendError(result.error,code.channel);
    }
    sent('New code requested. Enter the latest code.');
  }
  async function prepareFactor(){
    const {data,error}=await client!.auth.mfa.listFactors();
    if(error) throw error;
    const verified=data[factorType].find(f=>f.status==='verified');
    let id=verified?.id;
    let setup:Pick<Factor,'qr'|'secret'>={};
    if(!id){
      if(recovering) throw Error('Recovery requires a previously enrolled security factor.');
      if(data.phone.length||data.totp.length) throw Error('Choose your enrolled verification method.');
      // Supabase does not return the QR or secret again for an abandoned setup.
      for(const previous of data.all.filter(f=>f.factor_type===factorType&&f.status==='unverified')){
        const result=await client!.auth.mfa.unenroll({factorId:previous.id});
        if(result.error) throw result.error;
      }
      if(factorType==='phone'&&(!session?.user.phone||!session.user.phone_confirmed_at)) throw Error('Choose an authenticator app or sign up with a verified mobile.');
      const enrollment=await client!.auth.mfa.enroll(factorType==='phone'
        ?{factorType:'phone',phone:phone(session!.user.phone!),friendlyName:'DARBAR mobile'}
        :{factorType:'totp',issuer:'DARBAR',friendlyName:'DARBAR authenticator'});
      if(enrollment.error) throw enrollment.error;
      id=enrollment.data.id;
      if(enrollment.data.type==='totp'){
        setup={qr:enrollment.data.totp.qr_code,secret:enrollment.data.totp.secret};
      }
    }
    const result=await client!.auth.mfa.challenge(factorType==='phone'?{factorId:id,channel:'sms'}:{factorId:id});
    if(result.error) throw sendError(result.error,factorType==='phone'?'sms':'email');
    setFactor({id,challenge:result.data.id,type:factorType,...setup});
    if(factorType==='phone') sent('Code sent to your registered mobile.');
  }
  async function resendFactor(){
    if(!factor||factor.type!=='phone') return;
    const result=await client!.auth.mfa.challenge({factorId:factor.id,channel:'sms'});
    if(result.error) throw sendError(result.error,'sms');
    setFactor({...factor,challenge:result.data.id});sent('New code sent to your registered mobile.');
  }
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    const form=new FormData(e.currentTarget);
    const value=(name:string)=>String(form.get(name)??'');
    const token=value('code').trim();
    if(!session&&code) return void run('Verifying…',async()=>{
      if(code.purpose==='recovery') onRecovery(true);
      const result=await client!.auth.verifyOtp(code.channel==='email'
        ?{email:code.destination,token,type:code.purpose==='recovery'?'recovery':'email'}
        :{phone:code.destination,token,type:'sms'});
      if(result.error||!result.data.session){
        if(code.purpose==='recovery') onRecovery(false);
        throw Error(codeError);
      }
      clearCode();setNotice('Code verified.');
    });
    if(session&&factor&&!reset) return void run('Verifying…',async()=>{
      const result=await client!.auth.mfa.verify({factorId:factor.id,challengeId:factor.challenge,code:token});
      if(result.error) throw Error(codeError);
      if(recovering){setReset(true);setFactor(undefined);setNotice('Identity verified. Set a new password.');}else onReady();
    });
    if(session&&reset) return void run('Saving password…',async()=>{
      if(value('password')!==value('confirm')) throw Error('Passwords must match.');
      const {error}=await client!.auth.updateUser({password:value('password')});
      if(error) throw error;
      const signedOut=await client!.auth.signOut({scope:'global'});
      if(signedOut.error) throw signedOut.error;
      onRecovery(false);navigate('/login');setNotice('Password updated. Sign in again.');
    });
    if(route==='signup'||route==='forgot') return void run('Requesting code…',async()=>{
      const next:Code={channel,destination:channel==='email'?value('email').trim():phone(value('mobile')),purpose:route==='signup'?'signup':'recovery'};
      if(route==='forgot') await requestRecovery(next);
      else {
        if(value('password')!==value('confirm')) throw Error('Passwords must match.');
        const username=value('username').trim().toLowerCase();
        if(!/^[a-z][a-z0-9_]{2,29}$/.test(username)) throw Error('Use 3–30 letters, digits or underscores, starting with a letter.');
        const data={name:value('name').trim(),business:value('business').trim(),username};
        const password=value('password');
        const result=await client!.auth.signUp(channel==='email'
          ?{email:next.destination,password,options:{data,emailRedirectTo:location.origin+'/'}}
          :{phone:next.destination,password,options:{data,channel:'sms'}});
        if(result.error) throw sendError(result.error,channel);
        if(result.data.session){
          await client!.auth.signOut({scope:'local'});
          throw Error('This channel returned a session without a code. Ask your administrator to enable confirmations.');
        }
      }
      remember(next);sent('Code requested. Check your '+(channel==='email'?'inbox.':'messages.'));
    });
    void run('Signing in…',async()=>{
      const identifier=value('login').trim();
      const password=value('password');
      if(/^[a-z][a-z0-9_]{2,29}$/i.test(identifier)){
        const response=await client!.functions.invoke('username-sign-in',{body:{username:identifier,password}});
        if(response.error||!response.data) throw Error('Could not sign in with this username. You can also use your email or mobile.');
        const {error}=await client!.auth.setSession(response.data);
        if(error) throw Error('Could not start the session.');
      }else{
        const {error}=await client!.auth.signInWithPassword(identifier.includes('@')?{email:identifier,password}:{phone:phone(identifier),password});
        if(error) throw Error('Could not sign in. Check your password and verify your email or mobile first.');
      }
    });
  }
  const stage=session?(reset?'reset':'factor'):code?'code':route;
  const title=stage==='reset'?'Set a new password':stage==='factor'?'Security verification':stage==='code'?'Enter your verification code':stageTitle[stage];
  const passwords=['signup','login','reset'].includes(stage);
  const submitLabel=stage==='reset'?'Save password':stage==='login'?'Sign in':stage==='code'||stage==='factor'?'Verify code':`Send ${channel==='email'?'email':'SMS'} code`;
  return <main className="auth"><section className="auth-panel">
    <Link className="home-brand" to="/"><Wordmark/></Link><div className="gold-rule"/>
    {!session&&<nav className="auth-tabs" aria-label="Account"><Link to="/login">Sign In</Link><Link to="/signup">Create Account</Link><Link to="/forgot-password">Forgot Password</Link></nav>}
    <h1>{title}</h1>
    {!client&&<p className="notice">Connect a project to enable account access. <Link to="/connect">Supabase connection</Link></p>}
    <form className="auth-form" key={stage} onSubmit={submit} aria-busy={!!busy}>
      {stage==='signup'&&<>
        <label>Full name<input name="name" autoComplete="name" maxLength={160} required/></label>
        <label>Business name<input name="business" autoComplete="organization" maxLength={160} required/></label>
        <label>Username<input name="username" autoComplete="username" autoCapitalize="none" minLength={3} maxLength={30} required/></label>
      </>}
      {(stage==='signup'||stage==='forgot')&&<><fieldset className="channel-picker"><legend>Send verification code by</legend>
        <button type="button" aria-pressed={channel==='email'} disabled={!!busy} onClick={()=>setChannel('email')}><Mail size={17}/> Email</button>
        <button type="button" aria-pressed={channel==='sms'} disabled={!!busy} onClick={()=>setChannel('sms')}><MessageSquare size={17}/> SMS</button>
      </fieldset>{channel==='email'?<label>Email address<input name="email" type="email" autoComplete="email" required/></label>:<label>Mobile number (+91)<input name="mobile" type="tel" autoComplete="tel" required/></label>}</>}
      {stage==='login'&&<label>Username, email or mobile number<input name="login" autoComplete="username" required/></label>}
      {passwords&&<label>{stage==='login'?'Password':'New password'}<span className="password">
        <input name="password" type={show?'text':'password'} autoComplete={stage==='login'?'current-password':'new-password'} minLength={stage==='login'?undefined:12} maxLength={128} required/>
        <button type="button" aria-label={show?'Hide password':'Show password'} onClick={()=>setShow(!show)}>{show?<EyeOff size={20}/>:<Eye size={20}/>}</button>
      </span></label>}
      {['signup','reset'].includes(stage)&&<label>Confirm password<input type="password" name="confirm" minLength={12} required autoComplete="new-password"/></label>}
      {stage==='code'&&code&&<p>Enter the six-digit code sent to <strong className="code-destination">{code.destination}</strong>.</p>}
      {stage==='code'&&code?.channel==='email'&&<p className="otp-help">If your email only contains a link, the project’s email template still needs to be switched to verification codes.</p>}
      {stage==='factor'&&!factor&&<>
        <p>Choose a second verification method for your private workspace.</p>
        {available.known&&Number(available.phone)+Number(available.totp)>1&&<fieldset className="channel-picker"><legend>Security method</legend>
          <button type="button" aria-pressed={factorType==='totp'} onClick={()=>setFactorType('totp')}>Authenticator app</button>
          <button type="button" aria-pressed={factorType==='phone'} onClick={()=>setFactorType('phone')}>SMS</button>
        </fieldset>}
      </>}
      {stage==='factor'&&factor?.qr&&<div className="factor-setup"><p>Scan this QR in an authenticator app, or enter the setup key manually. Then enter the six-digit code it shows.</p><img src={factor.qr} width="176" height="176" alt="Authenticator setup QR"/><details><summary>Show setup key</summary><code>{factor.secret}</code></details></div>}
      {(stage==='code'||(stage==='factor'&&factor))&&<label>Verification code<input className="otp-input" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} autoFocus required/></label>}
      {notice&&<p role="status" className="auth-success"><Check size={18}/>{notice}</p>}{error&&<p role="alert" className="error">{error}</p>}
      {stage==='factor'&&!factor
        ? <button className="primary" type="button" disabled={!!busy||!available.known} onClick={()=>void run(factorType==='phone'?'Requesting code…':'Preparing verification…',prepareFactor)}>{busy?<><LoaderCircle className="auth-spinner" size={18}/>{busy}</>:factorType==='phone'?'Send SMS code':'Continue with authenticator'}</button>
        : <button className="primary" disabled={!!busy||!client}>{busy&&<LoaderCircle className="auth-spinner" size={18}/>}<span>{busy||submitLabel}</span></button>}
      {(stage==='code'||(stage==='factor'&&factor?.type==='phone'))&&<div className="auth-actions"><button type="button" disabled={!!busy||cooldown>0} onClick={()=>void run('Requesting new code…',stage==='code'?resend:resendFactor)}>{cooldown?`Resend in ${cooldown}s`:'Resend code'}</button>
        {stage==='code'&&<button type="button" disabled={!!busy} onClick={()=>{clearCode();setError('');}}>Change destination</button>}
      </div>}
      {stage==='signup'&&<button type="button" disabled={!!busy} onClick={()=>setConfirming(!confirming)}>{confirming?'Hide verification options':'Already requested a code?'}</button>}
      {stage==='signup'&&confirming&&<button type="button" disabled={!!busy} onClick={event=>{
        try{
          const form=new FormData(event.currentTarget.form!);
          const address=String(form.get(channel==='email'?'email':'mobile')??'').trim();
          if(channel==='email'&&!/^\S+@\S+\.\S+$/.test(address)) throw Error('Enter your email address above first.');
          remember({channel,destination:channel==='sms'?phone(address):address,purpose:'signup'});setError('');
        }catch(e){setError(e instanceof Error?e.message:'Enter your verification destination.');}
      }}>Open code entry</button>}
      {session&&<button type="button" disabled={!!busy} onClick={()=>void run('Signing out…',async()=>{
        await client!.auth.signOut({scope:'local'});onRecovery(false);navigate('/login');
      })}>Back to sign in</button>}
    </form>
  </section></main>;
}
