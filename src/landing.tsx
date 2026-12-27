import {useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowRight,Landmark,Users,ReceiptText,CalendarCheck,Phone,Mic,CloudOff} from 'lucide-react';
import {Wordmark} from './auth';
import {money} from './data';

const features=[
  [Landmark,'Palace bookings','Keep venue details, fixed dates and event costs together.'],
  [Users,'Helper attendance','Select regular helpers and track full days, half days and overtime.'],
  [ReceiptText,'Payments & bills','Record Kharchi, pending balances and expenses. Download or share a bill.']
] as const;
const steps=[['Add a palace',Landmark],['Fix an event date',CalendarCheck],['Select your helpers',Users],['Settle payments and generate bills',ReceiptText]] as const;

export default function Landing(){
  const root=useRef<HTMLDivElement>(null);
  const [extras,setExtras]=useState(50000);
  const wages=225000;
  useEffect(()=>{
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let dispose:(()=>void)|undefined;
    let active=true;
    void Promise.all([import('gsap'),import('gsap/ScrollTrigger')]).then(([{gsap},{ScrollTrigger}])=>{
      if(!active||!root.current) return;
      gsap.registerPlugin(ScrollTrigger);
      const context=gsap.context(()=>{
        gsap.timeline({defaults:{ease:'power2.out'}})
          .from('.hero-kicker,.hero-line',{y:24,opacity:0,duration:.62,stagger:.09},0)
          .from('.hero-art',{opacity:0,duration:.9},.08)
          .from('.hero-description,.hero-actions',{y:12,opacity:0,duration:.48,stagger:.08},.23)
          .from('.event-preview',{y:18,opacity:0,duration:.58},.34);
        gsap.from('.workflow-line',{scaleX:0,transformOrigin:'left',duration:.7,scrollTrigger:{trigger:'.workflow',start:'top 76%',once:true}});
      },root.current);
      dispose=()=>context.revert();
    }).catch(()=>undefined);
    return ()=>{active=false;dispose?.();};
  },[]);
  return <div className="landing" ref={root}>
    <header className="marketing-header"><Link className="home-brand" to="/" aria-label="DARBAR home"><Wordmark/></Link>
      <nav aria-label="Explore"><a href="/?section=features" onClick={jump('features')}>Features</a><a href="/?section=workflow" onClick={jump('workflow')}>How it works</a></nav>
      <div className="marketing-actions"><Link className="button secondary-cta" to="/login">Sign In</Link><Link className="button primary desktop-create" to="/signup">Create Account</Link></div>
    </header>
    <main>
      <section className="marketing-hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="hero-kicker">THE CATERING LEDGER</p>
          <h1 id="hero-title"><span className="hero-line">Every event.</span><span className="hero-line">One ledger.</span></h1>
          <p className="hero-description">Manage palace bookings, helpers and payments in one place.</p>
          <div className="hero-actions"><Link className="button primary" to="/signup">Create Account <ArrowRight size={18}/></Link><Link className="button secondary-cta" to="/login">Sign In</Link></div>
        </div>
        <div className="hero-scene">
          <picture className="hero-art">
            <source media="(max-width: 700px)" type="image/avif" srcSet="/palace-mobile.avif"/>
            <source media="(max-width: 700px)" type="image/webp" srcSet="/palace-mobile.webp"/>
            <source type="image/avif" srcSet="/palace.avif"/>
            <img src="/palace.webp" width="1800" height="600" alt="Fine-line engraving of a Rajasthani palace with domes, terraces and a courtyard fountain" fetchPriority="high"/>
          </picture>
          <section className="event-preview" aria-label="Example event preview">
            <p className="preview-label">EXAMPLE EVENT</p><h2>Royal Palace</h2>
            <div className="preview-meta"><span>12 Jan · Wedding</span><span className="preview-status">Fixed</span></div>
            <div className="preview-helpers"><div aria-hidden="true" className="preview-avatars">{[1,2,3].map(n=><span key={n}><img src={`/example-helper-${n}.webp`} width="30" height="30" alt=""/></span>)}</div><span>3 helpers confirmed</span></div>
            <dl><dt>Helper wages</dt><dd>{money(wages)}</dd><dt>Expenses</dt><dd>{money(extras)}</dd></dl>
            <div className="preview-total"><span>Total cost</span><strong>{money(wages+extras)}</strong></div>
          </section>
        </div>
      </section>
      <section className="feature-strip" aria-label="Ledger essentials">{features.map(([Icon,name])=><div key={name}><Icon strokeWidth={1.25} size={34}/><span>{name}</span></div>)}</section>
      <section className="marketing-section workflow" id="workflow"><h2>From booking to billing.</h2><div className="workflow-line"/><ol>{steps.map(([label,Icon])=><li key={label}><Icon size={35} strokeWidth={1.25}/><span>{label}</span></li>)}</ol></section>
      <section className="marketing-section features" id="features"><div><h2>Know what each event costs.</h2>{features.map(([Icon,title,description])=><div className="feature-detail" key={title}><Icon size={22}/><div><h3>{title}</h3><p>{description}</p></div></div>)}</div>
        <div className="feature-detail-panel">
          <h3>Try the event budget</h3>
          <label>Example expenses (₹)<input type="range" min="0" max="2000" step="50" value={extras/100} onChange={e=>setExtras(Number(e.target.value)*100)}/></label>
          <p className="preview-total"><span>{money(wages)} wages + {money(extras)} expenses</span><strong>{money(wages+extras)}</strong></p>
          <ul><li><Phone size={19}/> Contact helpers on WhatsApp</li><li><Mic size={19}/> Add expenses by voice</li><li><CloudOff size={19}/> Queue edits when connection drops</li></ul>
        </div>
      </section>
      <section className="marketing-close"><h2>Your business.<br/>All in one place.</h2><Link className="button" to="/signup">Create Account <ArrowRight size={18}/></Link></section>
    </main>
    <footer className="marketing-footer"><Link className="home-brand" to="/"><Wordmark/></Link><div><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link><Link to="/login">Sign In</Link><Link to="/signup">Create Account</Link><Link to="/connect">Supabase connection</Link></div></footer>
  </div>;
}
function jump(id:string){
  return (event:React.MouseEvent<HTMLAnchorElement>)=>{
    event.preventDefault();document.getElementById(id)?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  };
}
