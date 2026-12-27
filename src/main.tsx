import {Component,lazy,Suspense,useEffect,useRef,useState,type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {HashRouter,Link,useLocation,useNavigate} from 'react-router-dom';
import type {Session} from '@supabase/supabase-js';
import Auth from './auth';
import AuthCallback,{readAuthCallback} from './auth-callback';
import {client} from './data';
import './darbar.css';

const Workspace=lazy(()=>import('./workspace'));
const Shared=lazy(()=>import('./shared'));
const Landing=lazy(()=>import('./landing'));
const Connect=lazy(()=>import('./connect'));
const query=new QueryClient({defaultOptions:{queries:{retry:1,staleTime:20000}}});
class Boundary extends Component<{children:ReactNode},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed?<main className="auth"><div className="auth-panel"><h1>DARBAR</h1><p>Could not open the application.</p><button onClick={()=>location.reload()}>Reload</button></div></main>:this.props.children;}
}
function App(){
  const {pathname}=useLocation();
  const navigate=useNavigate();
  const sharedToken=location.hash.startsWith('#/record/')?location.hash.slice(9):null;
  const [session,setSession]=useState<Session|null>(null);
  const [callback,setCallback]=useState(readAuthCallback);
  const [loading,setLoading]=useState(Boolean(client));
  const [recovery,setRecovery]=useState<Session|null>(null);
  useEffect(()=>{
    if(!client||sharedToken) return;
    const timer=setTimeout(()=>setLoading(false),10000);
    const {data}=client.auth.onAuthStateChange((event,next)=>{
      clearTimeout(timer);
      setSession(next?.user.email_confirmed_at?next:null);
      if(event==='SIGNED_OUT'){setRecovery(null);query.clear();}
      setLoading(false);
    });
    return ()=>{clearTimeout(timer);data.subscription.unsubscribe();};
  },[sharedToken]);
  useEffect(()=>{
    if(session&&!callback&&!recovery&&['/','/login','/signup','/forgot-password','/resend-verification'].includes(pathname)) navigate('/palaces',{replace:true});
  },[session,callback,recovery,pathname,navigate]);
  if(sharedToken) return <Suspense fallback={<div className="loading">Opening statement…</div>}><Shared token={sharedToken}/></Suspense>;
  if(callback) return <AuthCallback input={callback} complete={(next,reset)=>{
    setSession(next);setRecovery(reset?next:null);setLoading(false);
    history.replaceState(history.state,'',location.pathname);
    navigate(reset?'/reset-password':'/palaces',{replace:true});setCallback(null);
  }}/>;
  if(loading) return <div className="loading" role="status">Opening DARBAR…</div>;
  if(pathname==='/reset-password'&&!recovery) return <main className="auth"><section className="auth-panel"><h1>Request a reset link</h1><p>Open a fresh recovery email to set your password.</p><Link className="button primary" to="/forgot-password">Forgot password</Link></section></main>;
  if(!session&&pathname==='/') return <Suspense fallback={null}><Landing/></Suspense>;
  if(!session&&pathname==='/connect') return <Suspense fallback={null}><Connect/></Suspense>;
  if(!session&&['/privacy','/terms'].includes(pathname)) return <main className="main policy">
    <Link to="/">Back to DARBAR</Link>
    <h1>{pathname==='/privacy'?'Privacy':'Terms of use'}</h1>
    {pathname==='/privacy'?<><p>Account and business records are stored in the configured Supabase project. Authorized devices can keep a local copy to support offline work.</p><p>A helper statement link can be opened by anyone who has it until it expires or is revoked. You can export business data or request account deletion from Profile.</p></>:<><p>Use DARBAR to manage records you are authorized to keep. Check amounts, schedules and recipients before recording payments or sharing statements.</p><p>Retain any records you need before permanently deleting your account.</p></>}
  </main>;
  if(!session||recovery) return <Auth recovery={recovery} onReset={()=>setRecovery(null)}/>;
  return <Suspense fallback={<div className="loading">Opening workspace…</div>}><Workspace key={session.user.id} session={session}/></Suspense>;
}
function TapFeedback({children}:{children:ReactNode}){
  const lastTap=useRef(new WeakMap<HTMLElement,ReturnType<typeof setTimeout>>());
  return <div style={{display:'contents'}} onClickCapture={event=>{
    if(!(event.target instanceof Element)) return;
    const target=event.target.closest<HTMLElement>('button:not(:disabled), .button, .auth-tabs a, .sidebar nav a');
    if(!target||target.getAttribute('aria-disabled')==='true') return;
    const previous=lastTap.current.get(target);
    if(previous) clearTimeout(previous);
    target.classList.remove('darbar-tapped');
    void target.offsetWidth;
    target.classList.add('darbar-tapped');
    lastTap.current.set(target,setTimeout(()=>target.classList.remove('darbar-tapped'),240));
  }}>{children}</div>;
}
createRoot(document.getElementById('root')!).render(<Boundary><QueryClientProvider client={query}><HashRouter><TapFeedback><App/></TapFeedback></HashRouter></QueryClientProvider></Boundary>);
