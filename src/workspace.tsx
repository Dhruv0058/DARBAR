import {useEffect,useRef,useState,type FormEvent,type ReactNode} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {NavLink,Link,Navigate,Route,Routes,useParams,useNavigate} from 'react-router-dom';
import {Landmark,Users,Wallet,ReceiptText,User,Plus,ChevronRight,Search,Phone,MessageCircle,ArrowLeft,CloudOff,RefreshCw,Settings,Sun,Moon,Menu,X,Pencil} from 'lucide-react';
import type {Session} from '@supabase/supabase-js';
import {Wordmark} from './auth';
import {balance,clearDevice,client,discard,earned,enqueue,eventCost,lineAmount,money,num,overlay,paise,phone,queued,records,str,sum,sync,today,upload,type Data,type Row,type Table} from './data';

const haptic=()=>{try{navigator.vibrate?.(12);}catch{}};
function HoldButton({label,hint,className='primary',disabled,onConfirm}:{label:string;hint?:string;className?:string;disabled?:boolean;onConfirm:()=>void}){
  const [pct,setPct]=useState(0);
  const timer=useRef<number>();
  function start(){
    if(disabled||timer.current) return;
    const t0=Date.now();
    timer.current=window.setInterval(()=>{
      const p=Math.min(100,((Date.now()-t0)/900)*100);
      setPct(p);
      if(p>=100){stop();haptic();onConfirm();}
    },30);
  }
  function stop(){clearInterval(timer.current);timer.current=undefined;setPct(0);}
  return <button type="button" className={`${className} hold-btn`} disabled={disabled} aria-label={hint?`${label} (${hint})`:label}
    onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
    onKeyDown={e=>{if((e.key===' '||e.key==='Enter')&&!e.repeat){e.preventDefault();start();}}}
    onKeyUp={e=>{if(e.key===' '||e.key==='Enter') stop();}}>
    <span className="hold-fill" style={{width:pct+'%'}} aria-hidden="true"/>
    <span>{pct>0?`${Math.round(pct)}%…`:label}</span>
  </button>;
}
function SkeletonList(){
  return <div className="skeleton-list" aria-busy="true" aria-label="Loading">
    {[1,2,3,4].map(n=><div className="skeleton-row" key={n}><div className="skeleton-circle"/><div className="skeleton-lines"><div className="skeleton-line"/><div className="skeleton-line short"/></div></div>)}
  </div>;
}
function ThemeToggle(){
  const [theme,setTheme]=useState(()=>localStorage.getItem('darbar-theme')||document.documentElement.dataset.theme||'system');
  function toggle(){
    const next=theme==='dark'?'light':'dark';
    setTheme(next);localStorage.setItem('darbar-theme',next);document.documentElement.dataset.theme=next;haptic();
  }
  return <button type="button" className="theme-pill" onClick={toggle} aria-label="Toggle theme">
    <span className="thumb">{theme==='dark'?<Moon size={16}/>:<Sun size={16}/>}</span>
    <span>{theme==='dark'?'Dark':'Light'}</span>
  </button>;
}
type Fields=Parameters<typeof enqueue>[2];
type Save=(table:Table,fields:Fields,old?:Row,id?:string)=>Promise<string>;
type Context={data:Data;save:Save;owner:string};
const tabs=[['Palaces','/palaces',Landmark],['Helpers','/helpers',Users],['Payments','/payments',Wallet],['Bills','/bills',ReceiptText],['Profile','/profile',User],['Account','/account',Settings]] as const;
const status=['Enquiry','Fixed','In Progress','Completed','Cancelled'];
const active=(rows:Row[])=>rows.filter(r=>!r.archived).sort((a,b)=>str(a,'name').localeCompare(str(b,'name')));
const date=(value:string)=>value?new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z')):'';
const read=(f:FormData,n:string)=>String(f.get(n)??'').trim();
const formMoney=(f:FormData,n:string)=>paise(read(f,n)||'0');
const withEvent=(rows:Row[],id:string)=>rows.filter(r=>r.event_date_id===id);
const pdf=()=>import('./documents');
const refreshRecords=()=>window.dispatchEvent(new Event('darbar:refresh'));
function celebrate(){
  void import('canvas-confetti').then(({default:confetti})=>{
    void confetti({particleCount:24,spread:44,startVelocity:18,origin:{y:.75},colors:['#D2B68A','#EEE5D9','#222D52'],disableForReducedMotion:true});
  }).catch(()=>undefined);
}

function Form({title,children,action,submit='Save',cancel}:{title:string;children:ReactNode;action:(f:FormData)=>Promise<void>;submit?:string;cancel?:()=>void}){
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function handle(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(busy) return;
    const form=new FormData(e.currentTarget);
    setBusy(true);setError('');
    try{await action(form);}catch(e){setError(e instanceof Error?e.message:'Could not save. Try again.');}
    finally{setBusy(false);}
  }
  const body=<form className="edit-form" onSubmit={handle}>
    <h2>{title}</h2>{children}
    {error&&<p role="alert" className="error">{error}</p>}
    <div className="actions"><button className="primary" disabled={busy}>{busy?'Saving…':submit}</button>{cancel&&<button type="button" onClick={cancel}>Cancel</button>}</div>
  </form>;
  return cancel?<section className="sheet" aria-label={title}>{body}</section>:body;
}
function Input({name,label,row,required=false,type='text',value}:{name:string;label:string;row?:Row;required?:boolean;type?:string;value?:string|number}){
  return <label>{label}<input name={name} type={type} required={required} defaultValue={value??str(row,name)} maxLength={type==='text'?400:undefined} /></label>;
}
function Select({name,label,choices,value}:{name:string;label:string;choices:string[];value?:string}){
  return <label>{label}<select name={name} defaultValue={value}>{choices.map(choice=><option key={choice}>{choice}</option>)}</select></label>;
}
function Add({children,onClick}:{children:ReactNode;onClick:()=>void}){return <button className="primary" onClick={onClick}><Plus size={20}/>{children}</button>;}
function Avatar({row}:{row?:Row}){
  const image=str(row,'image');
  const signed=useQuery({queryKey:['image',image],enabled:!!image,queryFn:async()=>{
    const {data,error}=await client!.storage.from('darbar-images').createSignedUrl(image,300);
    if(error) throw error;
    return data.signedUrl;
  },staleTime:240000});
  return <span className="avatar">{signed.data?<img src={signed.data} alt="" loading="lazy"/>:str(row,'name').split(/\s+/).filter(Boolean).slice(0,2).map(n=>n[0]).join('')||<User size={19}/>}</span>;
}
function Heading({title,back,children}:{title:string;back?:string;children?:ReactNode}){
  return <div className="heading">{back&&<Link className="back" to={back}><ArrowLeft size={18}/> Back</Link>}<div><h1>{title}</h1>{children}</div></div>;
}
function Empty({children}:{children:ReactNode}) {return <div className="empty"><span className="arch"><Landmark size={31}/></span><h2>{children}</h2></div>;}
function SearchBox({value,onChange,label}:{value:string;onChange:(s:string)=>void;label:string}) {
  return <label className="search"><Search size={20}/><input aria-label={label} placeholder={label} value={value} onChange={e=>onChange(e.target.value)}/></label>;
}
function Palette({children}:{children:ReactNode}){return <div className="list">{children}</div>;}
function whatsapp(number:string,message:string){return 'https://wa.me/'+number.replace(/\D/g,'')+'?text='+encodeURIComponent(message);}

export default function Workspace({session}:{session:Session}){
  const owner=session.user.id;
  const query=useQueryClient();
  const snapshot=useQuery({queryKey:['records',owner],queryFn:()=>records(owner),networkMode:'always',refetchInterval:45000});
  const operations=useQuery({queryKey:['queue',owner],queryFn:()=>queued(owner),networkMode:'always'});
  const [syncing,setSyncing]=useState(false);
  const [syncError,setSyncError]=useState('');
  const [online,setOnline]=useState(navigator.onLine);
  async function refresh(){
    setOnline(navigator.onLine);
    setSyncing(true);setSyncError('');
    try{await sync(owner);await snapshot.refetch();}
    catch(e){setSyncError(e instanceof Error?e.message:'Sync failed');}
    finally{await operations.refetch();setSyncing(false);}
  }
  useEffect(()=>{
    const run=()=>void refresh();
    run();
    for(const name of ['online','offline','focus','darbar:refresh']) window.addEventListener(name,run);
    document.addEventListener('visibilitychange',run);
    return ()=>{
      for(const name of ['online','offline','focus','darbar:refresh']) window.removeEventListener(name,run);
      document.removeEventListener('visibilitychange',run);
    };
  },[owner]);
  const data=snapshot.data?overlay(snapshot.data,operations.data??[]):undefined;
  const profile=data?.profiles[0];
  const profileComplete=Boolean(str(snapshot.data?.profiles[0],'name').trim()&&str(snapshot.data?.profiles[0],'business').trim());
  const defaultName=String(session.user.user_metadata.name??session.user.user_metadata.full_name??'');
  const defaultBusiness=String(session.user.user_metadata.business??'');
  const attemptedProfile=useRef(false);
  useEffect(()=>{
    if(!snapshot.data||profileComplete||attemptedProfile.current||!defaultName.trim()||!defaultBusiness.trim()||!navigator.onLine) return;
    attemptedProfile.current=true;
    void client!.rpc('complete_profile',{full_name:defaultName,business_name:defaultBusiness}).then(({error})=>{
      if(!error) void snapshot.refetch();
    });
  },[snapshot.data,profileComplete,defaultName,defaultBusiness]);
  useEffect(()=>{
    const savedTheme=localStorage.getItem('darbar-theme')||str(profile,'theme')||'system';
    document.documentElement.dataset.theme=savedTheme;
  },[profile?.theme]);
  async function save(table:Table,fields:Fields,old?:Row,id?:string){
    const pending=await queued(owner);
    if(old && pending.some(op=>op.row.id===old.id)) throw Error('This record has changes waiting to sync.');
    const op=await enqueue(owner,table,fields,old,id);
    await operations.refetch();
    if(navigator.onLine) await refresh();
    const failed=(await queued(owner)).find(candidate=>candidate.id===op.id);
    if(failed?.error) throw Error(failed.error);
    return op.row.id;
  }
  async function logout(scope:'local'|'global'='local'){
    if((await queued(owner)).length) throw Error('Sync or discard waiting changes before signing out.');
    await clearDevice(owner);
    const {error}=await client!.auth.signOut({scope});
    if(error) throw error;
    query.clear();
  }
  const state=syncError?'Sync failed':syncing?'Saving…':!online?'Offline':operations.data?.length?'Waiting to sync':'Saved';
  if(data&&!profileComplete) return <main className="auth"><section className="auth-panel"><Wordmark/><div className="gold-rule"/>
    <Form title="Set up your workspace" submit="Open my workspace" action={async f=>{
      if(!navigator.onLine) throw Error('Connect to the internet to set up your workspace.');
      const {data:record,error}=await client!.rpc('complete_profile',{full_name:read(f,'name'),business_name:read(f,'business')});
      if(error) throw new Error(error.message);
      const file=f.get('image');
      if(file instanceof File&&file.size) await save('profiles',{image:await upload(owner,file)},record as Row,owner);
      await snapshot.refetch();
    }}><Input name="name" label="Full name" value={str(profile,'name')||defaultName} required/>
      <Input name="business" label="Business name" value={str(profile,'business')||defaultBusiness} required/>
      <label>Profile photograph (optional)<input type="file" name="image" accept="image/jpeg,image/png,image/webp"/></label>
    </Form><button onClick={()=>void logout().catch(e=>alert(e.message))}>Sign out</button>
  </section></main>;
  const [menuOpen,setMenuOpen]=useState(false);
  return <div className="workspace">
    {menuOpen&&<><div className="drawer-backdrop" onClick={()=>setMenuOpen(false)}/>
      <aside className="drawer" aria-label="Navigation drawer">
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}><Wordmark/><button type="button" className="menu-btn" aria-label="Close menu" onClick={()=>setMenuOpen(false)}><X size={22}/></button></div>
        <nav aria-label="Main navigation">
          {tabs.map(([name,path,Icon])=><NavLink to={path} key={name} onClick={()=>setMenuOpen(false)}><Icon size={21}/><span>{name}</span></NavLink>)}
        </nav>
        <div className="drawer-footer"><ThemeToggle/><button type="button" onClick={()=>{if(confirm('Are you sure you want to sign out?')) void logout().catch(e=>alert(e.message));}}>Sign out</button></div>
      </aside>
    </>}
    <main className="main"><header className="top"><button type="button" className="menu-btn" aria-label={menuOpen?'Close menu':'Open menu'} onClick={()=>setMenuOpen(!menuOpen)}>{menuOpen?<X size={22}/>:<Menu size={22}/>}</button><Wordmark/><time>{date(today())}</time><ThemeToggle/><button onClick={()=>void refresh()} aria-label={state+' — sync now'}>{online?<RefreshCw size={17}/>:<CloudOff size={17}/>}<span>{state}</span></button><Link to="/profile" aria-label="Profile"><Avatar row={profile}/></Link></header>
    {syncError&&<p className="error" role="alert">{syncError}</p>}
    {operations.data?.filter(op=>op.error).map(op=><div className="notice" role="alert" key={op.id}>{op.error} <button onClick={async()=>{await discard(op.id);await refresh();}}>Discard change</button></div>)}
    {!data ? snapshot.isError?<div className="notice">Could not load your records. <button onClick={()=>void refresh()}>Try again</button></div>:<SkeletonList/> :
      <Routes>
        <Route path="/" element={<Navigate to="/palaces" replace/>}/>
        <Route path="/palaces" element={<Palaces data={data} save={save} owner={owner}/>}/>
        <Route path="/palaces/:id" element={<Schedule data={data} save={save} owner={owner}/>}/>
        <Route path="/events/:id" element={<EventPage data={data} save={save} owner={owner}/>}/>
        <Route path="/helpers" element={<Helpers data={data} save={save} owner={owner}/>}/>
        <Route path="/helpers/:id" element={<Helpers data={data} save={save} owner={owner}/>}/>
        <Route path="/payments" element={<Payments data={data} save={save} owner={owner}/>}/>
        <Route path="/bills" element={<Bills data={data}/>}/>
        <Route path="/profile" element={<Profile data={data} save={save} owner={owner}/>}/>
        <Route path="/account" element={<Account owner={owner} logout={logout}/>}/>
        <Route path="*" element={<Navigate to="/palaces" replace/>}/>
      </Routes>}
  </main></div>;
}

function Palaces({data,save,owner}:Context){
  const [search,setSearch]=useState('');
  const [edit,setEdit]=useState<Row|null|undefined>();
  const [archived,setArchived]=useState(false);
  const navigate=useNavigate();
  const rows=data.work_bases.filter(r=>Boolean(r.archived)===archived&&[r.name,r.contact,r.location].join(' ').toLowerCase().includes(search.toLowerCase())).sort((a,b)=>str(a,'name').localeCompare(str(b,'name')));
  const current=data.event_dates.filter(r=>r.event_date===today()&&['Fixed','In Progress'].includes(str(r,'status')));
  return <>
    <Heading title="Palaces"><Add onClick={()=>setEdit(null)}>Add palace</Add></Heading>
    <SearchBox label="Search palaces and locations" value={search} onChange={setSearch}/>
    {!!current.length&&!archived&&<section className="today"><h2>Today's work</h2>{current.map(r=><Link key={r.id} to={'/events/'+r.id}>{str(r,'name')} · {str(data.work_bases.find(p=>p.id===r.work_base_id),'name')} <ChevronRight size={17}/></Link>)}</section>}
    {edit!==undefined&&<Form title={edit?'Edit palace':'Add palace'} cancel={()=>setEdit(undefined)} action={async f=>{
      const fields:Fields={name:read(f,'name'),location:read(f,'location'),contact:read(f,'contact'),phone:read(f,'phone')?phone(read(f,'phone')):'',notes:read(f,'notes')};
      const file=f.get('image');
      if(file instanceof File&&file.size) fields.image=await upload(owner,file);
      const id=await save('work_bases',fields,edit??undefined);
      setEdit(undefined);if(!edit) navigate('/palaces/'+id);
    }}><Input name="name" label="Palace name" required row={edit??undefined}/><Input name="contact" label="Organised by" row={edit??undefined}/><Input name="location" label="Location" row={edit??undefined}/><Input name="phone" label="Phone number" type="tel" row={edit??undefined}/><Input name="notes" label="Notes" row={edit??undefined}/><label>Palace image<input name="image" type="file" accept="image/jpeg,image/png,image/webp"/></label></Form>}
    {!rows.length&&<Empty>{search?'No matching palaces':archived?'No archived palaces':'Add your first palace'}</Empty>}
    <Palette>{rows.map(r=>{
      const events=data.event_dates.filter(e=>e.work_base_id===r.id&&str(e,'event_date')>=today()&&['Fixed','In Progress'].includes(str(e,'status'))).sort((a,b)=>str(a,'event_date').localeCompare(str(b,'event_date')));
      return <div className="record" key={r.id}><Link className="record-main" to={'/palaces/'+r.id}><span className="tile"><Landmark size={22}/></span><span><strong>{str(r,'name')}</strong>{str(r,'contact')&&<small>Organised by: {str(r,'contact')}</small>}<small>{str(r,'location')}{events[0]?` · ${date(str(events[0],'event_date'))} · ${events.length} upcoming`:''}</small></span><ChevronRight size={20}/></Link>
      {archived?<button onClick={()=>void save('work_bases',{archived:false},r).catch(e=>alert(e.message))}>Restore</button>:<button onClick={()=>setEdit(r)}>Edit</button>}</div>;
    })}</Palette>
    <button className="quiet" onClick={()=>setArchived(!archived)}>{archived?'Active palaces':'Archived palaces'}</button>
  </>;
}

function Schedule({data,save}:Context){
  const {id}=useParams();
  const palace=data.work_bases.find(r=>r.id===id);
  const [edit,setEdit]=useState<Row|null|undefined>();
  const [month,setMonth]=useState(today().slice(0,7));
  const [calendar,setCalendar]=useState(false);
  const navigate=useNavigate();
  if(!palace) return <Navigate to="/" replace/>;
  const events=data.event_dates.filter(r=>r.work_base_id===id).sort((a,b)=>str(a,'event_date').localeCompare(str(b,'event_date')));
  const upcoming=events.filter(r=>str(r,'event_date')>=today()&&['Fixed','In Progress'].includes(str(r,'status')));
  const monthly=events.filter(r=>str(r,'event_date').startsWith(month));
  const monthDate=new Date(month+'-01T12:00:00Z');
  function shift(amount:number){const d=new Date(monthDate);d.setUTCMonth(d.getUTCMonth()+amount);setMonth(d.toISOString().slice(0,7));}
  function eventLink(r:Row){return <Link className="event-link" key={r.id} to={'/events/'+r.id}><time>{date(str(r,'event_date'))}</time><span><strong>{str(r,'name')}</strong><small>{str(r,'status')} · {str(r,'reporting_time').slice(0,5)||str(r,'period')} · {withEvent(data.worker_assignments,r.id).filter(a=>!a.removed).length} helpers</small></span><ChevronRight size={18}/></Link>;}
  return <>
    <Heading title={str(palace,'name')} back="/"><Add onClick={()=>setEdit(null)}>Add date</Add></Heading>
    <p>{str(palace,'location')}</p>
    <div className="actions"><button onClick={()=>setCalendar(!calendar)}>{calendar?'Date list':'Calendar'}</button><button onClick={()=>{if(confirm('Archive this palace? Its events will be kept.')) void save('work_bases',{archived:true},palace).then(()=>navigate('/')).catch(e=>alert(e.message));}}>Archive palace</button></div>
    {edit!==undefined&&<Form title={edit?'Edit event':'Add event'} cancel={()=>setEdit(undefined)} action={async f=>{
      const fields={work_base_id:palace.id,name:read(f,'name'),event_date:read(f,'event_date'),period:'Full Day',status:'Fixed',client:read(f,'client'),phone:read(f,'phone')?phone(read(f,'phone')):'',notes:read(f,'notes')};
      const saved=await save('event_dates',fields,edit??undefined);setEdit(undefined);navigate('/events/'+saved);
    }}><Input name="name" label="Function name" required/><Input name="event_date" label="Date" type="date" required value={today()}/><Input name="client" label="Client name"/><Input name="phone" label="Client phone" type="tel"/><Input name="notes" label="Notes"/></Form>}
    {!!upcoming.length&&<section className="today"><h2>Upcoming events</h2>{upcoming.map(eventLink)}</section>}
    <section><div className="month"><button aria-label="Previous month" onClick={()=>shift(-1)}>‹</button><h2>{new Intl.DateTimeFormat('en-IN',{month:'long',year:'numeric',timeZone:'UTC'}).format(monthDate)}</h2><button aria-label="Next month" onClick={()=>shift(1)}>›</button></div>
    {calendar&&<div className="calendar" aria-label="Calendar">{Array.from({length:new Date(monthDate.getUTCFullYear(),monthDate.getUTCMonth()+1,0).getDate()},(_,i)=>{
      const matches=monthly.filter(r=>Number(str(r,'event_date').slice(-2))===i+1);
      return matches.length?<Link key={i} className="booked" to={'/events/'+matches[0].id} aria-label={`${i+1}: ${matches.length} events`}>{i+1}</Link>:<span key={i}>{i+1}</span>;
    })}</div>}
    <Palette>{monthly.map(eventLink)}</Palette>{!monthly.length&&<Empty>No events this month</Empty>}</section>
  </>;
}

function HelperForm({owner,save,row,cancel,done}:{owner:string;save:Save;row?:Row;cancel:()=>void;done:(id:string)=>Promise<void>;profile?:Row}){
  return <Form title={row?'Edit helper':'Add helper'} cancel={cancel} action={async f=>{
    const fields:Fields={name:read(f,'name'),normalized_phone:read(f,'normalized_phone')?phone(read(f,'normalized_phone')):null,
      whatsapp:read(f,'whatsapp')?phone(read(f,'whatsapp')):null,rate:0,
      category:read(f,'category'),address:read(f,'address'),notes:read(f,'notes')};
    const file=f.get('image');
    if(file instanceof File&&file.size) fields.image=await upload(owner,file);
    await done(await save('workers',fields,row));
  }}>
    <Input name="name" label="Full name" row={row} required/><Input name="normalized_phone" label="Mobile number (optional)" row={row} type="tel"/>
    <Input name="whatsapp" label="WhatsApp number" row={row} type="tel"/>
    <Input name="category" label="Category" row={row}/><Input name="address" label="Address" row={row}/><Input name="notes" label="Notes" row={row}/>
    <label>Choose photo<input name="image" type="file" accept="image/jpeg,image/png,image/webp"/></label>
  </Form>;
}

function EventPage({data,owner,save}:Context){
  const {id=''}=useParams();
  const event=data.event_dates.find(r=>r.id===id);
  const palace=data.work_bases.find(r=>r.id===event?.work_base_id);
  const [tab,setTab]=useState('Helpers');
  const [adding,setAdding]=useState(false);
  const [search,setSearch]=useState('');
  const [selected,setSelected]=useState(false);
  const [error,setError]=useState('');
  const [edit,setEdit]=useState(false);
  const [shift,setShift]=useState<Row>();
  const [payment,setPayment]=useState<Row>();
  const [item,setItem]=useState<Row|null>();
  const [bill,setBill]=useState(false);
  const [downloading,setDownloading]=useState(false);
  const [removed,setRemoved]=useState<Row>();
  const [wageTarget,setWageTarget]=useState<{worker:Row;assignment?:Row}|null>(null);
  const [wageInput,setWageInput]=useState('');
  const [locked,setLocked]=useState(false);
  const cost=eventCost(data,id);
  if(!event||!palace) return <Navigate to="/" replace/>;
  const closed=['Completed','Cancelled'].includes(str(event,'status'));
  const profile=data.profiles[0];
  const required=num(event,'required');
  function run(work:()=>Promise<unknown>){setError('');void work().catch(e=>setError(e.message));}
  async function assign(worker:Row,assignment?:Row,override=false){
    try {
      return await save('worker_assignments',assignment
        ?{removed:!assignment.removed,allow_overlap:override}
        :{event_date_id:id,worker_id:worker.id,rate:num(worker,'rate'),overtime_rate:num(worker,'overtime_rate'),allow_overlap:override},
      assignment);
    } catch(e) {
      if(!override&&e instanceof Error&&e.message.includes('overlapping')){
        const conflict=(await queued(owner)).find(op=>op.table==='worker_assignments'&&op.error===e.message);
        const other=data.worker_assignments.find(a=>a.worker_id===worker.id&&a.event_date_id!==id&&!a.removed&&data.event_dates.find(d=>d.id===a.event_date_id&&d.event_date===event?.event_date));
        const detail=data.event_dates.find(d=>d.id===other?.event_date_id);
        const venue=data.work_bases.find(p=>p.id===detail?.work_base_id);
        if(confirm(`Overlapping work: ${str(venue,'name')} ${str(detail,'name')} ${str(detail,'reporting_time')}. Assign anyway?`)){
          if(conflict) await discard(conflict.id);
          return assign(worker,assignment,true);
        }
      }
      throw e;
    }
  }
  return <>
    <Heading title={str(event,'name')} back={'/palaces/'+palace.id}><button onClick={()=>setEdit(!edit)}>Edit event</button></Heading>
    <p>{str(palace,'name')} · {date(str(event,'event_date'))} · {str(event,'reporting_time').slice(0,5)||str(event,'period')}</p>
    {edit&&<Form title="Edit event" cancel={()=>setEdit(false)} action={async f=>{
      await save('event_dates',{name:read(f,'name'),event_date:read(f,'event_date'),reporting_time:read(f,'reporting_time')||null,period:read(f,'period'),required:Number(read(f,'required')),status:read(f,'status'),notes:read(f,'notes'),agreed:read(f,'agreed')?formMoney(f,'agreed'):null},event);setEdit(false);
    }}><Input name="name" label="Name" required row={event}/><Input type="date" name="event_date" label="Date" row={event} required/><Input type="time" name="reporting_time" label="Reporting time" row={event}/><Select name="period" label="Shift" choices={['Morning','Evening','Full Day']} value={str(event,'period')}/><Input type="number" name="required" label="Required helpers" row={event}/><Select name="status" label="Status" choices={closed?status:status.filter(s=>s!=='Completed')} value={str(event,'status')}/><Input name="notes" label="Notes" row={event}/><Input name="agreed" label="Agreed amount (₹)" value={event.agreed==null?'':num(event,'agreed')/100}/></Form>}
    <details className="cost"><summary><span>{closed?'Event cost':'Estimated event cost'}</span><strong>{money(cost.total)}</strong></summary><div>Helper wages {money(cost.wages)} · Expenses {money(cost.misc)}</div></details>
    <div className="segments" aria-label="Event sections">{['Helpers','Attendance','Notepad','Summary'].map(name=><button key={name} aria-pressed={tab===name} onClick={()=>setTab(name)}>{name}</button>)}</div>
    {error&&<p className="error" role="alert">{error}</p>}
    {tab==='Helpers'&&<>
      <div className="selection"><strong>{cost.work.length}{required?' / '+required:''} helpers selected</strong>{required>0&&<progress max={required} value={Math.min(required,cost.work.length)}/>}</div>
      {!!cost.work.length&&<div className="stack-bar" aria-label="Selected helpers">
        <div style={{display:'flex',alignItems:'center',gap:10}}>
          <div className="avatar-stack">{cost.work.slice(0,5).map(r=><Avatar key={r.id} row={data.workers.find(w=>w.id===r.worker_id)}/>)}</div>
          <strong>{cost.work.length} Helpers · {money(cost.wages)}</strong>
        </div>
        <button type="button" className="primary" style={{minHeight:56}} disabled={closed} onClick={()=>{
          const missing=cost.work.find(r=>num(r,'rate')<=0);
          if(missing){
            const w=data.workers.find(x=>x.id===missing.worker_id);
            setError(`${str(w,'name')||'Helper'} ka amount daalo`);
            return;
          }
          haptic();setLocked(true);setTab('Attendance');
        }}>{locked?'Locked ✓':'Finish'}</button>
      </div>}
      {wageTarget&&<Form title={str(wageTarget.worker,'name')} cancel={()=>setWageTarget(null)} action={async f=>{
        const amount=paise(wageInput);
        if(!amount) throw Error('Enter an amount above zero.');
        const newName=read(f,'name'),newPhone=read(f,'phone')?phone(read(f,'phone')):null;
        if(newName!==str(wageTarget.worker,'name')||newPhone!==(wageTarget.worker.normalized_phone??null)){
          await save('workers',{name:newName,normalized_phone:newPhone},wageTarget.worker);
        }
        if(wageTarget.assignment){
          await save('worker_assignments',{rate:amount,removed:false},wageTarget.assignment);
        }else{
          await save('worker_assignments',{event_date_id:id,worker_id:wageTarget.worker.id,rate:amount});
        }
        haptic();setWageTarget(null);
      }}>
        <div className="wage-chips" role="group" aria-label="Quick wage chips">
          {[800,1000,1200,1500,2000].map(amt=><button type="button" key={amt} className={'wage-chip'+(Number(wageInput)===amt?' selected':'')} onClick={()=>setWageInput(String(amt))}>₹{amt}</button>)}
        </div>
        <label>Event wage (₹)<input inputMode="numeric" value={wageInput} onChange={e=>setWageInput(e.target.value)} required/></label>
        <Input name="name" label="Full name" row={wageTarget.worker} required/>
        <Input name="phone" label="Mobile number (optional)" row={wageTarget.worker} type="tel"/>
      </Form>}
      <div className="actions"><Add onClick={()=>setAdding(true)}>Add helper</Add><button onClick={()=>setSelected(!selected)}>{selected?'Show all':'Selected only'}</button></div>
      {adding&&<HelperForm owner={owner} save={save} profile={profile} cancel={()=>setAdding(false)} done={async workerId=>{
        setAdding(false);
        if(!closed) await save('worker_assignments',{event_date_id:id,worker_id:workerId,rate:0,overtime_rate:0});
      }}/>}
      <SearchBox label="Search by name or mobile" value={search} onChange={setSearch}/>
      <Palette>{active(data.workers).filter(w=>[w.name,w.normalized_phone].join(' ').toLowerCase().includes(search.toLowerCase())).map(w=>{
        const a=withEvent(data.worker_assignments,id).find(r=>r.worker_id===w.id);
        const checked=!!a&&!a.removed;
        if(selected&&!checked) return null;
        const message=`Namaste ${w.name},\n\nAapka kaam fix hai.\n\nPalace: ${palace.name}\nDate: ${date(str(event,'event_date'))}\nReporting Time: ${str(event,'reporting_time').slice(0,5)}\nShift: ${a?.attendance??event.period}\nDay Rate: ${money(num(a??w,'rate'))}\n\nBaaki payment: ${money(balance(data,w.id).pending)}\n\nDhanyavaad.`;
        return <div className="record" key={w.id}><label className="check helper-check"><input type="checkbox" checked={checked} disabled={closed} onChange={()=>{
          if(!checked){setWageInput(a&&num(a,'rate')>0?String(num(a,'rate')/100):'');setWageTarget({worker:w,assignment:a});}
          else{run(()=>assign(w,a));}
        }}/><span className="sr-only">Assign {str(w,'name')}</span></label><Avatar row={w}/><div className="record-text"><strong>{str(w,'name')}</strong><small><a href={'tel:'+str(w,'normalized_phone')}>{str(w,'normalized_phone')}</a>{checked&&a?` · ${money(num(a,'rate'))}`:''}</small></div>{checked&&a&&<button type="button" className="icon" aria-label={'Edit '+w.name} onClick={()=>{setWageInput(num(a,'rate')>0?String(num(a,'rate')/100):'');setWageTarget({worker:w,assignment:a});}}><Pencil size={20}/></button>}{checked&&<a className="icon" href={whatsapp(str(w,'whatsapp')||str(w,'normalized_phone'),message)} target="_blank" rel="noreferrer" aria-label={'WhatsApp '+w.name}><MessageCircle size={20}/></a>}</div>;
      })}</Palette>
      {!data.workers.length&&<Empty>Add your first helper</Empty>}
    </>}
    {tab==='Attendance'&&<>
      {shift&&<Form title="Edit attendance" cancel={()=>setShift(undefined)} action={async f=>{
        const adjustment=read(f,'adjustment');
        await save('worker_assignments',{attendance:read(f,'attendance'),rate:formMoney(f,'rate'),adjustment:adjustment.startsWith('-')?-paise(adjustment.slice(1)):paise(adjustment||'0'),reason:read(f,'reason'),approved:f.has('approved')},shift);setShift(undefined);
      }}><Select name="attendance" label="Attendance" choices={['Full Day','Absent']} value={str(shift,'attendance')}/><Input name="rate" label="Daily rate (₹)" value={num(shift,'rate')/100} required/><Input name="adjustment" label="Wage adjustment (₹)" value={num(shift,'adjustment')/100}/><Input name="reason" label="Adjustment reason" row={shift}/><label className="check"><input name="approved" type="checkbox" defaultChecked={Boolean(shift.approved)}/>Approve earned wages</label></Form>}
      {payment&&<PaymentForm data={data} save={save} worker={payment} event={id} cancel={()=>setPayment(undefined)}/>}
      <Palette>{cost.work.map(r=>{
        const w=data.workers.find(w=>w.id===r.worker_id);
        return <div className="attendance" key={r.id}><div className="record"><Avatar row={w}/><div className="record-text"><strong>{str(w,'name')}</strong><small>{str(r,'attendance')}</small></div><b>{money(earned(r))}</b></div><div className="actions">
          {['Full Day','Absent'].map(day=><button key={day} aria-pressed={r.attendance===day} disabled={closed} onClick={()=>run(()=>save('worker_assignments',{attendance:day},r))}>{day}</button>)}
          <button disabled={closed} onClick={()=>setShift(r)}>Rate / adjust</button>{w&&<button onClick={()=>setPayment(w)}>Pay</button>}
        </div></div>;
      })}</Palette>
      {!cost.work.length&&<Empty>Select helpers to mark attendance</Empty>}
    </>}
    {tab==='Notepad'&&<>
      <div className="actions"><Add onClick={()=>{setItem(null);}}>Add item</Add><button className="primary" disabled={downloading} onClick={()=>run(async()=>{
        setDownloading(true);
        try{await (await pdf()).notepad({event,palace,profile,items:cost.items});}finally{setDownloading(false);}
      })}>{downloading?'Preparing PDF…':'Download notepad bill'}</button><button onClick={()=>setBill(!bill)}>Save event bill</button></div>
      {item!==undefined&&<Form title={item?'Edit item':'Add item'} cancel={()=>setItem(undefined)} action={async f=>{
        await save('misc_items',{event_date_id:id,name:read(f,'name'),quantity:1,unit:'',rate:formMoney(f,'cost')},item??undefined);
        setItem(undefined);
      }}><Input name="name" label="Item" required value={item?str(item,'name'):''}/><Input name="cost" label="Cost (₹)" value={item?lineAmount(item)/100:''}/></Form>}
      <div className="notepad-paper"><div className="notepad-columns"><strong>Item</strong><strong>Cost</strong></div>
        {cost.items.map(r=><div className="notepad-entry" key={r.id}><div className="notepad-line"><strong>{str(r,'name')}</strong><span>{money(lineAmount(r))}</span></div><div className="notepad-controls"><button onClick={()=>setItem(r)}>Edit</button><button onClick={()=>run(async()=>{await save('misc_items',{removed:true},r);setRemoved(r);})}>Remove</button></div></div>)}
        {!cost.items.length&&<p className="notepad-empty">Add an item and its cost.</p>}
      </div>
      {removed&&<button onClick={()=>run(async()=>{const row=data.misc_items.find(r=>r.id===removed.id);if(row) await save('misc_items',{removed:false},row);setRemoved(undefined);})}>Undo removal</button>}
      <p className="total">Notepad total <strong>{money(cost.misc)}</strong></p>
      {bill&&<Form title="Save bill" cancel={()=>setBill(false)} action={async f=>{
        if(!navigator.onLine) throw Error('Connect to the internet to save a bill.');
        const {error}=await client!.rpc('create_bill',{event_id:id,bill_id:crypto.randomUUID(),bill_kind:read(f,'kind'),notes:read(f,'notes')});
        if(error) throw error;
        celebrate();refreshRecords();location.hash='/bills';
      }}><Select name="kind" label="Document" choices={['Temporary Bill','Estimate','Expense Statement']}/><Input name="notes" label="Bill notes"/></Form>}
    </>}
    {tab==='Summary'&&<>
      <dl className="ledger"><dt>Helpers selected</dt><dd>{cost.work.length}</dd><dt>Full days</dt><dd>{cost.work.filter(r=>r.attendance==='Full Day').length}</dd><dt>Helper wages</dt><dd>{money(cost.wages)}</dd><dt>Expenses</dt><dd>{money(cost.misc)}</dd><dt>Total cost</dt><dd>{money(cost.total)}</dd><dt>Paid to helpers</dt><dd>{money(sum(withEvent(data.payment_allocations??[],id),p=>num(p,'amount')))}</dd>
      {event.agreed!=null&&<><dt>Client amount due</dt><dd>{money(num(event,'agreed')-sum(withEvent(data.client_payments,id),r=>num(r,'amount')))}</dd><dt>Estimated profit</dt><dd>{money(num(event,'agreed')-cost.total)}</dd></>}</dl>
      {!closed&&<HoldButton label="Hold to Complete Event — dabaye rakhein" hint="Hold 1 second to complete" onConfirm={()=>void run(async()=>{await save('event_dates',{status:'Completed'},event);if(!(await queued(owner)).some(op=>op.row.id===event.id)) celebrate();setTab('Notepad');})}/>}
      {event.status==='Completed'&&<button onClick={()=>run(async()=>{if(confirm('Reopen this event for corrections?')) await save('event_dates',{status:'In Progress'},event);})}>Reopen event</button>}
      {event.agreed!=null&&<Form title="Record client payment" action={async f=>{await save('client_payments',{event_date_id:id,amount:formMoney(f,'amount'),payment_date:read(f,'payment_date'),notes:read(f,'notes')});}}><Input name="amount" label="Amount (₹)" required/><Input name="payment_date" label="Date" type="date" value={today()} required/><Input name="notes" label="Notes"/></Form>}
    </>}
  </>;
}

function PaymentForm({data,save,worker,event,cancel}:{data:Data;save:Save;worker:Row;event?:string;cancel:()=>void}){
  const [amount,setAmount]=useState('');
  const b=balance(data,worker.id);
  return <Form title="Record payment" submit="Confirm payment" cancel={cancel} action={async f=>{
    const value=paise(amount);
    if(!value) throw Error('Enter an amount above zero.');
    await save('payments',{worker_id:worker.id,event_date_id:read(f,'event')||event||null,amount:value,
      kind:'Payment',method:read(f,'method'),payment_date:read(f,'payment_date'),reference:read(f,'reference'),notes:read(f,'notes')});
    cancel();
  }}>
    <div className="total">{str(worker,'name')} <strong>{money(b.pending)}</strong></div>
    <label>Amount (₹)<input inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} required/></label>
    <p>Balance after payment <strong>{money(b.pending-Math.round((Number(amount)||0)*100))}</strong></p>
    {b.pending>0&&<button type="button" onClick={()=>setAmount(String(b.pending/100))}>Use full balance</button>}
    <Input name="payment_date" label="Date" type="date" value={today()} required/>
    <Select name="method" label="Method" choices={['Cash','UPI']}/>
    {!event&&<label>Related event<select name="event"><option value="">General payment</option>{data.worker_assignments.filter(a=>a.worker_id===worker.id&&!a.removed).map(a=>{
      const e=data.event_dates.find(e=>e.id===a.event_date_id);
      return e?<option key={e.id} value={e.id}>{str(e,'name')} · {date(str(e,'event_date'))}</option>:null;
    })}</select></label>}
    <Input name="reference" label="Reference"/><Input name="notes" label="Notes"/>
  </Form>;
}

function Helpers({data,save,owner}:Context){
  const {id}=useParams();
  const worker=data.workers.find(r=>r.id===id);
  const [search,setSearch]=useState('');
  const [sort,setSort]=useState('Name');
  const [archive,setArchive]=useState(false);
  const [edit,setEdit]=useState(false);
  const [pay,setPay]=useState(false);
  const [panel,setPanel]=useState('Work history');
  const [month,setMonth]=useState('');
  const [share,setShare]=useState(false);
  if(id&&!worker) return <Navigate to="/helpers" replace/>;
  const b=worker?balance(data,worker.id):null;
  const navigatorNumber=str(worker,'whatsapp')||str(worker,'normalized_phone');
  const rows=data.workers.filter(r=>Boolean(r.archived)===archive&&[r.name,r.normalized_phone].join(' ').toLowerCase().includes(search.toLowerCase()))
    .sort((a,b)=>sort==='Highest balance'?balance(data,b.id).pending-balance(data,a.id).pending:sort==='Recently added'?str(b,'created_at').localeCompare(str(a,'created_at')):str(a,'name').localeCompare(str(b,'name')));
  return <>
    <Heading title={worker?str(worker,'name'):'Helpers'} back={worker?'/helpers':undefined}><Add onClick={()=>setEdit(!edit)}>{worker?'Edit helper':'Add helper'}</Add></Heading>
    {edit&&<HelperForm owner={owner} save={save} row={worker} profile={data.profiles[0]} cancel={()=>setEdit(false)} done={async()=>setEdit(false)}/>}
    {worker&&b?<><div className="identity"><Avatar row={worker}/><div><strong>H-{str(worker,'helper_number').padStart(4,'0')}</strong><p><a href={'tel:'+str(worker,'normalized_phone')}>{str(worker,'normalized_phone')}</a></p></div></div>
      <dl className="ledger"><dt>Earned</dt><dd>{money(b.total)}</dd><dt>Paid</dt><dd>{money(b.paid)}</dd><dt>{b.pending<0?'Credit carried forward':'Pending'}</dt><dd>{money(Math.abs(b.pending))}</dd><dt>Full days</dt><dd>{b.work.filter(r=>r.attendance==='Full Day').length}</dd></dl>
      <div className="actions"><button className="primary" onClick={()=>setPay(!pay)}>Record payment</button><a className="button" href={'tel:'+str(worker,'normalized_phone')}>Call</a><button onClick={()=>setShare(!share)}>Share Helper Record</button><button onClick={()=>void pdf().then(m=>m.statement(worker,data,month)).catch(e=>alert(e.message))}>Download statement</button></div>
      {pay&&<PaymentForm data={data} save={save} worker={worker} cancel={()=>setPay(false)}/>}
      {share&&<section className="sheet"><h2>Share Helper Record</h2><div className="identity"><Avatar row={worker}/><strong>{str(worker,'name')}</strong></div><div className="actions">
        <button className="primary" onClick={async()=>{
          const {data:result,error}=await client!.rpc('share_record',{worker:worker.id,days:1,starts:null,ends:null});
          if(error||!result?.token){alert('WhatsApp nahi khula. SMS try karein.');return;}
          const link=location.origin+'/#/record/'+result.token;
          location.assign(whatsapp(navigatorNumber,link));
        }}>WhatsApp</button>
        <button onClick={async()=>{
          const {data:result,error}=await client!.rpc('share_record',{worker:worker.id,days:1,starts:null,ends:null});
          if(error||!result?.token){alert('Could not create link.');return;}
          const link=location.origin+'/#/record/'+result.token;
          location.assign('sms:'+navigatorNumber+'?body='+encodeURIComponent(link));
        }}>SMS</button>
        <button onClick={()=>setShare(false)}>Close</button>
      </div></section>}
      <div className="segments">{['Work history','Payments','Details'].map(n=><button key={n} aria-pressed={panel===n} onClick={()=>setPanel(n)}>{n}</button>)}</div>
      {panel==='Work history'&&<><label>Filter by month<input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label>
        <Palette>{b.work.map(r=>{
          const event=data.event_dates.find(e=>e.id===r.event_date_id);
          if(!event||!str(event,'event_date').startsWith(month)) return null;
          const venue=data.work_bases.find(p=>p.id===event.work_base_id);
          return <Link className="event-link" key={r.id} to={'/events/'+event.id}><span><strong>{str(event,'name')}</strong><small>{str(venue,'name')} · {date(str(event,'event_date'))} · {str(r,'attendance')}</small></span><b>{money(earned(r))}</b></Link>;
        })}</Palette></>}
      {panel==='Payments'&&<History data={data} save={save} rows={b.payments}/>}
      {panel==='Details'&&<><dl className="ledger"><dt>Address</dt><dd>{str(worker,'address')}</dd><dt>Notes</dt><dd>{str(worker,'notes')}</dd></dl><button onClick={()=>void save('workers',{archived:!worker.archived},worker).catch(e=>alert(e.message))}>{worker.archived?'Restore helper':'Archive helper'}</button></>}
    </>:<>
      <SearchBox label="Search helpers by name or mobile" value={search} onChange={setSearch}/>
      <div className="actions"><select aria-label="Sort helpers" value={sort} onChange={e=>setSort(e.target.value)}>{['Name','Highest balance','Recently added'].map(s=><option key={s}>{s}</option>)}</select><button onClick={()=>setArchive(!archive)}>{archive?'Show active':'Show archived'}</button></div>
      {!rows.length&&<Empty>{search?'No matching helpers':archive?'No archived helpers':'Add your first helper'}</Empty>}
      <Palette>{rows.map(w=><div className="record" key={w.id}><Link className="record-main" to={'/helpers/'+w.id}><Avatar row={w}/><span><strong>{str(w,'name')}</strong><small>{str(w,'normalized_phone')}</small></span><b>{money(balance(data,w.id).pending)}</b></Link><a className="icon" aria-label={'Call '+w.name} href={'tel:'+str(w,'normalized_phone')}><Phone size={19}/></a><a className="icon" aria-label={'WhatsApp '+w.name} href={whatsapp(str(w,'whatsapp')||str(w,'normalized_phone'),`Namaste ${w.name}`)} target="_blank" rel="noreferrer"><MessageCircle size={19}/></a></div>)}</Palette>
    </>}
  </>;
}

function History({data,save,rows}:Pick<Context,'data'|'save'>&{rows:Row[]}){
  const [reverse,setReverse]=useState<Row>();
  return <>
    {reverse&&<Form title="Reverse payment" cancel={()=>setReverse(undefined)} action={async f=>{
      await save('payments',{kind:'Reversal',reverses:reverse.id,worker_id:str(reverse,'worker_id'),amount:num(reverse,'amount'),method:str(reverse,'method'),payment_date:today(),notes:read(f,'notes')});setReverse(undefined);
    }}><Input name="notes" label="Reason for reversing this payment" required/></Form>}
    <Palette>{[...rows].sort((a,b)=>str(b,'payment_date').localeCompare(str(a,'payment_date'))||str(b,'created_at').localeCompare(str(a,'created_at'))).map(r=>{
      const worker=data.workers.find(w=>w.id===r.worker_id);
      return <div className="record" key={r.id}><div className="record-text"><strong>{str(worker,'name')} · {str(r,'kind')}</strong><small>{date(str(r,'payment_date'))} · {str(r,'method')} {str(r,'notes')}</small></div><b>{money(num(r,'amount')*(r.kind==='Reversal'?-1:1))}</b><button onClick={()=>void pdf().then(m=>m.receipt(r,worker)).catch(e=>alert(e.message))}>Receipt</button>
        {r.kind!=='Reversal'&&!rows.some(p=>p.reverses===r.id)&&<button onClick={()=>setReverse(r)}>Reverse</button>}
      </div>;
    })}</Palette>
    {!rows.length&&<Empty>No payments recorded</Empty>}
  </>;
}

function Payments({data,save}:Context){
  const [worker,setWorker]=useState<Row>();
  const entries=active(data.workers).map(w=>({w,...balance(data,w.id)}));
  return <><Heading title="Payments"/>
    <dl className="ledger"><dt>Earned wages</dt><dd>{money(entries.reduce((a,r)=>a+r.total,0))}</dd><dt>Payments and advances</dt><dd>{money(entries.reduce((a,r)=>a+r.paid,0))}</dd><dt>Outstanding wages</dt><dd>{money(entries.reduce((a,r)=>a+Math.max(0,r.pending),0))}</dd></dl>
    {worker&&<PaymentForm data={data} save={save} worker={worker} cancel={()=>setWorker(undefined)}/>}
      <h2>Pending balances and credits</h2><Palette>{entries.filter(entry=>entry.pending!==0).map(({w,pending})=><div className="record" key={w.id}><Link className="record-main" to={'/helpers/'+w.id}><Avatar row={w}/><span><strong>{str(w,'name')}</strong><small>{pending<0?'Credit':'Pending'}</small></span><b>{money(Math.abs(pending))}</b></Link><button onClick={()=>setWorker(w)}>Record payment</button></div>)}</Palette>
    {entries.every(entry=>entry.pending===0)&&<p>No pending balances.</p>}
    {entries.some(entry=>entry.pending===0&&entry.payments.length>0)&&<details><summary>Settled helpers</summary><Palette>{entries.filter(entry=>entry.pending===0&&entry.payments.length>0).map(({w})=><Link className="event-link" to={'/helpers/'+w.id} key={w.id}><strong>{str(w,'name')}</strong><span>Settled · {money(0)}</span></Link>)}</Palette></details>}
    <h2>Payment history</h2><History data={data} save={save} rows={data.payments}/>
  </>;
}

function Bills({data}:{data:Data}){
  const [selected,setSelected]=useState<Row>();
  return <><Heading title="Bills"/>{!data.bills.length&&<Empty>No saved bills</Empty>}
    {selected&&<section className="sheet"><h2>{str(selected,'kind')} #{str(selected,'number')}</h2><p>{String((selected.snapshot as {event?:string}).event??'')}</p><div className="actions">
      <button className="primary" onClick={()=>void pdf().then(m=>m.bill(selected,'download')).catch(e=>alert(e.message))}>Download PDF</button>
      <button onClick={()=>void pdf().then(m=>m.bill(selected,'share')).catch(e=>alert(e.message))}>Share PDF</button>
      <button onClick={()=>void pdf().then(m=>m.bill(selected,'preview')).catch(e=>alert(e.message))}>Preview / print</button>
      <button onClick={()=>setSelected(undefined)}>Close</button></div></section>}
    <Palette>{[...data.bills].sort((a,b)=>num(b,'number')-num(a,'number')).map(r=><div className="record" key={r.id}><div className="record-text"><strong>{str(r,'kind')} #{str(r,'number')}</strong><small>{String((r.snapshot as {event?:string}).event??'')} · {date(str(r,'created_at').slice(0,10))}</small></div><button onClick={()=>setSelected(r)}>Open</button></div>)}</Palette>
  </>;
}

function Profile({data,save,owner}:Context){
  const profile=data.profiles[0];
  const [notice,setNotice]=useState('');
  return <><Heading title="Profile"/><div className="identity"><Avatar row={profile}/><strong>{str(profile,'name')||'Owner'}</strong></div>
    {notice&&<p className="notice" role="status">{notice}</p>}
    <Form title="Business settings" action={async f=>{
      const fields:Fields={name:read(f,'name'),business:read(f,'business'),phone:read(f,'phone')?phone(read(f,'phone')):'',address:read(f,'address'),signature:read(f,'signature'),rate:0,theme:read(f,'theme')};
      for(const name of ['image','logo']){const file=f.get(name);if(file instanceof File&&file.size) fields[name]=await upload(owner,file);}
      await save('profiles',fields,profile,owner);setNotice(navigator.onLine?'Settings updated.':'Settings are waiting to sync.');
    }}><Input name="name" label="Full name" row={profile}/><Input name="business" label="Business name" row={profile}/><Input type="tel" name="phone" label="Business phone" row={profile}/><Input name="address" label="Business address" row={profile}/><Input name="signature" label="Signature name" row={profile}/><Select name="theme" label="Appearance" choices={['system','light','dark']} value={str(profile,'theme')||'system'}/><label>Owner photo<input type="file" name="image" accept="image/jpeg,image/png,image/webp"/></label><label>Business logo<input type="file" name="logo" accept="image/jpeg,image/png,image/webp"/></label></Form>
  </>;
}
function Account({owner,logout}:{owner:string;logout:(scope?:'local'|'global')=>Promise<void>}){
  const [password,setPassword]=useState(false);
  const [deleting,setDeleting]=useState(false);
  const [notice,setNotice]=useState('');
  return <><Heading title="Account"/>
    {notice&&<p className="notice" role="status">{notice}</p>}
    <div className="actions">
      <button onClick={()=>setPassword(!password)}>Change password</button>
      <button onClick={()=>setDeleting(!deleting)}>Delete account</button>
      <button onClick={()=>void logout().catch(e=>setNotice(e.message))}>Sign out</button>
    </div>
    {deleting&&<Form title="Permanently delete account" submit="Delete my account" cancel={()=>setDeleting(false)} action={async f=>{
      if((await queued(owner)).length) throw Error('Sync or discard waiting changes before deletion.');
      if(read(f,'confirmation')!=='DELETE') throw Error('Type DELETE to confirm.');
      const result=await client!.functions.invoke('delete-account',{body:{confirmation:'DELETE',password:String(f.get('password')??'')}});
      if(result.error||!result.data?.deleted) throw Error('Deletion could not be confirmed. Check your password or try again later.');
      await logout('local');
    }}><p>This removes your account and its business records.</p><Input name="password" type="password" label="Current password"/><Input name="confirmation" label="Type DELETE" required/></Form>}
    {password&&<Form title="Change password" cancel={()=>setPassword(false)} action={async f=>{
      const value=read(f,'password');if(value.length<12||value!==read(f,'confirm')) throw Error('Enter matching passwords with at least 12 characters.');
      const {error}=await client!.auth.updateUser({password:value});if(error) throw error;
      setPassword(false);setNotice('Password updated.');
    }}><Input name="password" label="New password" type="password" required/><Input name="confirm" label="Confirm password" type="password" required/></Form>}
  </>;
}
