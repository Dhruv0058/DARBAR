import {Component,lazy,Suspense,useEffect,useRef,useState,type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {HashRouter,Link,useLocation,useNavigate} from 'react-router-dom';
import type {Session} from '@supabase/supabase-js';
import Auth from './auth';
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
  const [authorized,setAuthorized]=useState(false);
  const [loading,setLoading]=useState(Boolean(client));
  const [recovering,setRecovering]=useState(()=>new URLSearchParams(location.hash.slice(1)).get('type')==='recovery');
  useEffect(()=>{
    if(!client||sharedToken) return;
    let timer:ReturnType<typeof setTimeout>;
    let alive=true;
    const {data}=client.auth.onAuthStateChange((event,next)=>{
      clearTimeout(timer);
      setSession(next);
      if(event==='PASSWORD_RECOVERY') setRecovering(true);
      if(!next&&event==='SIGNED_OUT') setRecovering(false);
      if(!next||event==='PASSWORD_RECOVERY') setAuthorized(false);
      timer=setTimeout(async()=>{
        if(next && event!=='PASSWORD_RECOVERY'){
          const result=await client!.auth.mfa.getAuthenticatorAssuranceLevel();
          if(alive) setAuthorized(result.data?.currentLevel==='aal2');
        }
        if(alive) setLoading(false);
      },0);
    });
    return ()=>{alive=false;clearTimeout(timer);data.subscription.unsubscribe();};
  },[]);
  useEffect(()=>{
    if(session&&authorized&&!recovering&&['/','/login','/signup','/forgot-password'].includes(pathname)) navigate('/palaces',{replace:true});
  },[session,authorized,recovering,pathname,navigate]);
  if(sharedToken) return <Suspense fallback={<div className="loading">Opening statement…</div>}><Shared token={sharedToken}/></Suspense>;
  if(loading) return <div className="loading" role="status">Opening DARBAR…</div>;
  if(!session&&pathname==='/') return <Suspense fallback={null}><Landing/></Suspense>;
  if(!session&&pathname==='/connect') return <Suspense fallback={null}><Connect/></Suspense>;
  if(!session&&['/privacy','/terms'].includes(pathname)) return <main className="main policy">
    <Link to="/">Back to DARBAR</Link>
    <h1>{pathname==='/privacy'?'Privacy':'Terms of use'}</h1>
    {pathname==='/privacy'?<><p>Account and business records are stored in the configured Supabase project. Authorized devices can keep a local copy to support offline work.</p><p>A helper statement link can be opened by anyone who has it until it expires or is revoked. You can export business data or request account deletion from Profile.</p></>:<><p>Use DARBAR to manage records you are authorized to keep. Check amounts, schedules and recipients before recording payments or sharing statements.</p><p>Retain any records you need before permanently deleting your account.</p></>}
  </main>;
  if(!session||!authorized||recovering) return <Auth session={session} recovering={recovering} onReady={()=>setAuthorized(true)} onRecovery={setRecovering}/>;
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
