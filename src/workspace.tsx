import {useEffect,useState,type FormEvent,type ReactNode} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {NavLink,Link,Navigate,Route,Routes,useParams,useNavigate} from 'react-router-dom';
import {Landmark,Users,Wallet,ReceiptText,User,Plus,ChevronRight,Search,Phone,MessageCircle,ArrowLeft,CloudOff,RefreshCw} from 'lucide-react';
import type {Session} from '@supabase/supabase-js';
import {Wordmark} from './auth';
import {parseVoice} from './voice';
import {balance,clearDevice,client,discard,earned,enqueue,eventCost,lineAmount,money,num,overlay,paise,phone,queued,records,str,sum,sync,today,upload,type Data,type Row,type Table} from './data';

type Fields=Parameters<typeof enqueue>[2];
type Save=(table:Table,fields:Fields,old?:Row,id?:string)=>Promise<string>;
type Context={data:Data;save:Save;owner:string};
const tabs=[['Palaces','/palaces',Landmark],['Helpers','/helpers',Users],['Payments','/payments',Wallet],['Bills','/bills',ReceiptText],['Profile','/profile',User]] as const;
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
  useEffect(()=>{
    document.documentElement.dataset.theme=str(profile,'theme')||'system';
    return ()=>{delete document.documentElement.dataset.theme;};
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
  if(data&&!snapshot.data?.profiles[0]?.username) return <main className="auth"><section className="auth-panel"><Wordmark/><div className="gold-rule"/>
    <Form title="Set up your workspace" submit="Open my workspace" action={async f=>{
      if(!navigator.onLine) throw Error('Connect to the internet to set up your workspace.');
      const username=read(f,'username').toLowerCase();
      if(!/^[a-z][a-z0-9_]{2,29}$/.test(username)) throw Error('Use 3–30 letters, digits or underscores, starting with a letter.');
      const duplicate=(await queued(owner)).find(op=>op.table==='profiles'&&!!op.error);
      if(duplicate) await discard(duplicate.id);
      const fields:Fields={name:read(f,'name'),business:read(f,'business'),username};
      const file=f.get('image');
      if(file instanceof File&&file.size) fields.image=await upload(owner,file);
      try{await save('profiles',fields,profile,owner);}
      catch(e){if(e instanceof Error&&e.message.includes('profiles_username_unique')) throw Error('Username already taken. Choose another.');throw e;}
    }}><Input name="name" label="Full name" value={str(profile,'name')||session.user.user_metadata.name||''} required/>
      <Input name="business" label="Business name" value={str(profile,'business')||session.user.user_metadata.business||''} required/>
      <Input name="username" label="Username" value={session.user.user_metadata.username||''} required/>
      <label>Profile photograph (optional)<input type="file" name="image" accept="image/jpeg,image/png,image/webp"/></label>
    </Form><button onClick={()=>void logout().catch(e=>alert(e.message))}>Sign out</button>
  </section></main>;
  return <div className="workspace"><aside className="sidebar"><Wordmark/><nav aria-label="Main navigation">
    {tabs.map(([name,path,Icon])=><NavLink to={path} key={name}><Icon size={21}/><span>{name}</span></NavLink>)}
  </nav></aside><main className="main"><header className="top"><Wordmark/><time>{date(today())}</time><button onClick={()=>void refresh()} aria-label={state+' — sync now'}>{online?<RefreshCw size={17}/>:<CloudOff size={17}/>}<span>{state}</span></button><Link to="/profile" aria-label="Profile"><Avatar row={profile}/></Link></header>
    {syncError&&<p className="error" role="alert">{syncError}</p>}
    {operations.data?.filter(op=>op.error).map(op=><div className="notice" role="alert" key={op.id}>{op.error} <button onClick={async()=>{await discard(op.id);await refresh();}}>Discard change</button></div>)}
    {!data ? snapshot.isError?<div className="notice">Could not load your records. <button onClick={()=>void refresh()}>Try again</button></div>:<div className="skeleton" role="status" aria-label="Loading records"/> :
      <Routes>
        <Route path="/" element={<Navigate to="/palaces" replace/>}/>
        <Route path="/palaces" element={<Palaces data={data} save={save} owner={owner}/>}/>
        <Route path="/palaces/:id" element={<Schedule data={data} save={save} owner={owner}/>}/>
        <Route path="/events/:id" element={<EventPage data={data} save={save} owner={owner}/>}/>
        <Route path="/helpers" element={<Helpers data={data} save={save} owner={owner}/>}/>
        <Route path="/helpers/:id" element={<Helpers data={data} save={save} owner={owner}/>}/>
        <Route path="/payments" element={<Payments data={data} save={save} owner={owner}/>}/>
        <Route path="/bills" element={<Bills data={data}/>}/>
        <Route path="/profile" element={<Profile data={data} save={save} owner={owner} logout={logout} session={session}/>}/>
        <Route path="*" element={<Navigate to="/palaces" replace/>}/>
      </Routes>}
  </main></div>;
}

function Palaces({data,save,owner}:Context){
  const [search,setSearch]=useState('');
  const [edit,setEdit]=useState<Row|null|undefined>();
  const [archived,setArchived]=useState(false);
  const navigate=useNavigate();
  const rows=data.work_bases.filter(r=>Boolean(r.archived)===archived&&[r.name,r.location].join(' ').toLowerCase().includes(search.toLowerCase())).sort((a,b)=>str(a,'name').localeCompare(str(b,'name')));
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
    }}><Input name="name" label="Palace name" required row={edit??undefined}/><Input name="location" label="Location" row={edit??undefined}/><Input name="contact" label="Contact person" row={edit??undefined}/><Input name="phone" label="Phone number" type="tel" row={edit??undefined}/><Input name="notes" label="Notes" row={edit??undefined}/><label>Palace image<input name="image" type="file" accept="image/jpeg,image/png,image/webp"/></label></Form>}
    {!rows.length&&<Empty>{search?'No matching palaces':archived?'No archived palaces':'Add your first palace'}</Empty>}
    <Palette>{rows.map(r=>{
      const events=data.event_dates.filter(e=>e.work_base_id===r.id&&str(e,'event_date')>=today()&&['Fixed','In Progress'].includes(str(e,'status'))).sort((a,b)=>str(a,'event_date').localeCompare(str(b,'event_date')));
      return <div className="record" key={r.id}><Link className="record-main" to={'/palaces/'+r.id}><span className="tile"><Landmark size={22}/></span><span><strong>{str(r,'name')}</strong><small>{str(r,'location')}{events[0]?` · ${date(str(events[0],'event_date'))} · ${events.length} upcoming`:''}</small></span><ChevronRight size={20}/></Link>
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
  const [duplicate,setDuplicate]=useState(false);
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
    <div className="actions"><button onClick={()=>setCalendar(!calendar)}>{calendar?'Date list':'Calendar'}</button><button disabled={!events.length} onClick={()=>setDuplicate(!duplicate)}>Duplicate previous event</button><button onClick={()=>{if(confirm('Archive this palace? Its events will be kept.')) void save('work_bases',{archived:true},palace).then(()=>navigate('/')).catch(e=>alert(e.message));}}>Archive palace</button></div>
    {duplicate&&<Form title="Duplicate previous event" cancel={()=>setDuplicate(false)} action={async f=>{
      if(!navigator.onLine) throw Error('Connect to the internet to duplicate an event.');
      const eventId=crypto.randomUUID();
      const {error}=await client!.rpc('duplicate_event',{source_id:read(f,'event'),new_id:eventId,new_date:read(f,'date'),copy_helpers:f.has('helpers'),copy_items:f.has('items'),keep_rates:f.has('rates')});
      if(error) throw error;
      setDuplicate(false);refreshRecords();
    }}><label>Previous event<select name="event">{events.map(r=><option key={r.id} value={r.id}>{str(r,'name')} · {date(str(r,'event_date'))}</option>)}</select></label><Input type="date" name="date" label="New event date" required/><label className="check"><input type="checkbox" name="helpers" defaultChecked/>Copy helpers and shifts</label><label className="check"><input type="checkbox" name="items"/>Copy notepad quantities and prices</label><label className="check"><input type="checkbox" name="rates"/>Keep previous rates</label></Form>}
    {edit!==undefined&&<Form title={edit?'Edit event':'Add event'} cancel={()=>setEdit(undefined)} action={async f=>{
      const fields={work_base_id:palace.id,name:read(f,'name'),event_date:read(f,'event_date'),function_type:read(f,'function_type'),period:read(f,'period'),reporting_time:read(f,'reporting_time')||null,required:Number(read(f,'required')),status:read(f,'status'),client:read(f,'client'),phone:read(f,'phone')?phone(read(f,'phone')):'',notes:read(f,'notes'),agreed:read(f,'agreed')?formMoney(f,'agreed'):null};
      const saved=await save('event_dates',fields,edit??undefined);setEdit(undefined);navigate('/events/'+saved);
    }}><Input name="name" label="Function name" required/><Input name="event_date" label="Date" type="date" required value={today()}/><Input name="function_type" label="Function type"/><Select name="period" label="Shift" choices={['Morning','Evening','Full Day']} value="Evening"/><Input name="reporting_time" label="Reporting time" type="time"/><Input name="required" label="Required helpers" type="number" value={0}/><Select name="status" label="Booking status" choices={['Enquiry','Fixed','In Progress']}/><Input name="client" label="Client name"/><Input name="phone" label="Client phone" type="tel"/><Input name="notes" label="Notes"/><Input name="agreed" label="Agreed amount (₹)"/></Form>}
    {!!upcoming.length&&<section className="today"><h2>Upcoming events</h2>{upcoming.map(eventLink)}</section>}
    <section><div className="month"><button aria-label="Previous month" onClick={()=>shift(-1)}>‹</button><h2>{new Intl.DateTimeFormat('en-IN',{month:'long',year:'numeric',timeZone:'UTC'}).format(monthDate)}</h2><button aria-label="Next month" onClick={()=>shift(1)}>›</button></div>
    {calendar&&<div className="calendar" aria-label="Calendar">{Array.from({length:new Date(monthDate.getUTCFullYear(),monthDate.getUTCMonth()+1,0).getDate()},(_,i)=>{
      const matches=monthly.filter(r=>Number(str(r,'event_date').slice(-2))===i+1);
      return matches.length?<Link key={i} className="booked" to={'/events/'+matches[0].id} aria-label={`${i+1}: ${matches.length} events`}>{i+1}</Link>:<span key={i}>{i+1}</span>;
    })}</div>}
    <Palette>{monthly.map(eventLink)}</Palette>{!monthly.length&&<Empty>No events this month</Empty>}</section>
  </>;
}

function HelperForm({owner,save,row,cancel,done,profile}:{owner:string;save:Save;row?:Row;cancel:()=>void;done:(id:string)=>Promise<void>;profile?:Row}){
  return <Form title={row?'Edit helper':'Add helper'} cancel={cancel} action={async f=>{
    const fields:Fields={name:read(f,'name'),normalized_phone:phone(read(f,'normalized_phone')),
      whatsapp:read(f,'whatsapp')?phone(read(f,'whatsapp')):null,rate:formMoney(f,'rate'),
      overtime_rate:formMoney(f,'overtime_rate'),category:read(f,'category'),address:read(f,'address'),notes:read(f,'notes')};
    const file=f.get('image');
    if(file instanceof File&&file.size) fields.image=await upload(owner,file);
    await done(await save('workers',fields,row));
  }}>
    <Input name="name" label="Full name" row={row} required/><Input name="normalized_phone" label="Mobile number" row={row} type="tel" required/>
    <Input name="whatsapp" label="WhatsApp number" row={row} type="tel"/>
    <Input name="rate" label="Full-day wage (₹)" value={(num(row??profile,'rate')/100)||''} required/>
    <Input name="overtime_rate" label="Overtime per hour (₹)" value={num(row??profile,'overtime_rate')/100}/>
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
  const [copy,setCopy]=useState(false);
  const [search,setSearch]=useState('');
  const [selected,setSelected]=useState(false);
  const [error,setError]=useState('');
  const [edit,setEdit]=useState(false);
  const [shift,setShift]=useState<Row>();
  const [payment,setPayment]=useState<Row>();
  const [item,setItem]=useState<Row|null>();
  const [bill,setBill]=useState(false);
  const [removed,setRemoved]=useState<Row>();
  const [transcript,setTranscript]=useState('');
  const [listening,setListening]=useState<{stop:()=>void}>();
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
  function speech(){
    if(listening){listening.stop();setListening(undefined);return;}
    type Recognition={lang:string;onresult:((e:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null;onerror:(()=>void)|null;onend:(()=>void)|null;start:()=>void;stop:()=>void};
    const browser=window as unknown as {SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
    const Speech=browser.SpeechRecognition??browser.webkitSpeechRecognition;
    if(!Speech){setError('Voice entry is unavailable in this browser. Use Add item.');return;}
    const recognition=new Speech();
    recognition.lang=localStorage.getItem('darbar-voice')||'en-IN';
    recognition.onresult=e=>{setTranscript(e.results[0][0].transcript);setItem(null);};
    recognition.onerror=()=>{setListening(undefined);setError('Could not hear an item. Check microphone access or enter it manually.');};
    recognition.onend=()=>setListening(undefined);
    try{recognition.start();setListening(recognition);}catch{setError('Microphone is unavailable.');}
  }
  const parsed=transcript?parseVoice(transcript):undefined;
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
      <div className="actions"><Add onClick={()=>setAdding(true)}>Add helper</Add><button onClick={()=>setSelected(!selected)}>{selected?'Show all':'Selected only'}</button><button disabled={closed||!data.event_dates.some(r=>r.id!==id&&r.work_base_id===palace.id&&str(r,'event_date')<=str(event,'event_date'))} onClick={()=>setCopy(!copy)}>Copy helpers from last event</button></div>
      {copy&&<Form title="Copy helpers" cancel={()=>setCopy(false)} action={async f=>{
        const {error}=await client!.rpc('copy_event_helpers',{source_id:read(f,'event'),destination_id:id});
        if(error) throw error;
        setCopy(false);refreshRecords();
      }}><label>Previous event<select name="event">{data.event_dates.filter(r=>r.id!==id&&r.work_base_id===palace.id&&str(r,'event_date')<=str(event,'event_date')).sort((a,b)=>str(b,'event_date').localeCompare(str(a,'event_date'))).map(r=><option value={r.id} key={r.id}>{date(str(r,'event_date'))} · {str(r,'name')}</option>)}</select></label></Form>}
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
        return <div className="record" key={w.id}><label className="check helper-check"><input type="checkbox" checked={checked} disabled={closed} onChange={()=>run(()=>assign(w,a))}/><span className="sr-only">Assign {str(w,'name')}</span></label><Avatar row={w}/><div className="record-text"><strong>{str(w,'name')}</strong><small><a href={'tel:'+str(w,'normalized_phone')}>{str(w,'normalized_phone')}</a> · {money(num(a??w,'rate'))}</small></div><Link className="icon" to={'/helpers/'+w.id} aria-label={'Edit '+w.name}><Plus size={20}/></Link>{checked&&<a className="icon" href={whatsapp(str(w,'whatsapp')||str(w,'normalized_phone'),message)} target="_blank" rel="noreferrer" aria-label={'WhatsApp '+w.name}><MessageCircle size={20}/></a>}</div>;
      })}</Palette>
      {!data.workers.length&&<Empty>Add your first helper</Empty>}
    </>}
    {tab==='Attendance'&&<>
      {shift&&<Form title="Edit attendance" cancel={()=>setShift(undefined)} action={async f=>{
        const adjustment=read(f,'adjustment');
        await save('worker_assignments',{attendance:read(f,'attendance'),minutes:Number(read(f,'minutes')),overtime_rate:formMoney(f,'overtime_rate'),rate:formMoney(f,'rate'),adjustment:adjustment.startsWith('-')?-paise(adjustment.slice(1)):paise(adjustment||'0'),reason:read(f,'reason'),approved:f.has('approved')},shift);setShift(undefined);
      }}><Select name="attendance" label="Attendance" choices={['Full Day','Half Day','Absent']} value={str(shift,'attendance')}/><Input name="rate" label="Daily rate (₹)" value={num(shift,'rate')/100} required/><Input name="minutes" label="Overtime minutes" value={num(shift,'minutes')} type="number"/><Input name="overtime_rate" label="Overtime hourly rate (₹)" value={num(shift,'overtime_rate')/100}/><Input name="adjustment" label="Wage adjustment (₹)" value={num(shift,'adjustment')/100}/><Input name="reason" label="Adjustment reason" row={shift}/><label className="check"><input name="approved" type="checkbox" defaultChecked={Boolean(shift.approved)}/>Approve earned wages</label></Form>}
      {payment&&<PaymentForm data={data} save={save} worker={payment} event={id} kind="Kharchi" cancel={()=>setPayment(undefined)}/>}
      <Palette>{cost.work.map(r=>{
        const w=data.workers.find(w=>w.id===r.worker_id);
        return <div className="attendance" key={r.id}><div className="record"><Avatar row={w}/><div className="record-text"><strong>{str(w,'name')}</strong><small>{str(r,'attendance')} · {num(r,'minutes')} min overtime</small></div><b>{money(earned(r))}</b></div><div className="actions">
          {['Full Day','Half Day','Absent'].map(day=><button key={day} aria-pressed={r.attendance===day} disabled={closed} onClick={()=>run(()=>save('worker_assignments',{attendance:day},r))}>{day}</button>)}
          <button disabled={closed} onClick={()=>setShift(r)}>Overtime / rate</button>{w&&<button onClick={()=>setPayment(w)}>Kharchi</button>}
        </div></div>;
      })}</Palette>
      {!cost.work.length&&<Empty>Select helpers to mark attendance</Empty>}
    </>}
    {tab==='Notepad'&&<>
      <div className="actions"><Add onClick={()=>{setTranscript('');setItem(null);}}>Add item</Add><button onClick={speech}>{listening?'Stop listening':'Voice entry'}</button><select aria-label="Voice language" defaultValue={localStorage.getItem('darbar-voice')||'en-IN'} onChange={e=>localStorage.setItem('darbar-voice',e.target.value)}><option value="en-IN">English</option><option value="hi-IN">Hindi</option></select><button onClick={()=>setBill(!bill)}>Create bill</button></div>
      {item!==undefined&&<Form title={item?'Edit item':'Add item'} cancel={()=>{setItem(undefined);setTranscript('');}} action={async f=>{
        const rawQuantity=read(f,'quantity');
        const quantity=Number(rawQuantity);
        if(!/^\d{1,7}(\.\d{1,3})?$/.test(rawQuantity)||quantity<=0) throw Error('Enter a quantity above zero with up to three decimal places.');
        await save('misc_items',{event_date_id:id,name:read(f,'name'),quantity,unit:read(f,'unit'),rate:formMoney(f,'rate')},item??undefined);
        setItem(undefined);setTranscript('');
      }}>{transcript&&<p>Heard: {transcript}</p>}<Input name="name" label="Item" required value={item?str(item,'name'):parsed?.name??transcript}/><Input name="quantity" label="Quantity" required value={num(item??undefined,'quantity')||parsed?.quantity||1}/><Input name="unit" label="Unit" value={item?str(item,'unit'):parsed?.unit}/><Input name="rate" label="Rate (₹)" required value={item?num(item,'rate')/100:parsed?.rate??''}/></Form>}
      <div className="table-scroll"><table><thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Amount</th><th>Actions</th></tr></thead><tbody>{cost.items.map(r=><tr key={r.id}><th scope="row">{str(r,'name')}</th><td>{num(r,'quantity')} {str(r,'unit')}</td><td>{money(num(r,'rate'))}</td><td>{money(lineAmount(r))}</td><td><button onClick={()=>setItem(r)}>Edit</button><button onClick={()=>run(async()=>{await save('misc_items',{removed:true},r);setRemoved(r);})}>Remove</button></td></tr>)}</tbody></table></div>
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
      <dl className="ledger"><dt>Helpers selected</dt><dd>{cost.work.length}</dd><dt>Full days</dt><dd>{cost.work.filter(r=>r.attendance==='Full Day').length}</dd><dt>Half days</dt><dd>{cost.work.filter(r=>r.attendance==='Half Day').length}</dd><dt>Overtime minutes</dt><dd>{sum(cost.work,r=>num(r,'minutes'))}</dd><dt>Helper wages</dt><dd>{money(cost.wages)}</dd><dt>Expenses</dt><dd>{money(cost.misc)}</dd><dt>Total cost</dt><dd>{money(cost.total)}</dd><dt>Paid to helpers</dt><dd>{money(sum(withEvent(data.payment_allocations??[],id),p=>num(p,'amount')))}</dd>
      {event.agreed!=null&&<><dt>Client amount due</dt><dd>{money(num(event,'agreed')-sum(withEvent(data.client_payments,id),r=>num(r,'amount')))}</dd><dt>Estimated profit</dt><dd>{money(num(event,'agreed')-cost.total)}</dd></>}</dl>
      {!closed&&<button className="primary" onClick={()=>run(async()=>{if(confirm(`Complete event with ${money(cost.wages)} wages and ${money(cost.misc)} expenses?`)){await save('event_dates',{status:'Completed'},event);if(!(await queued(owner)).some(op=>op.row.id===event.id)) celebrate();setTab('Notepad');}})}>Complete event</button>}
      {event.status==='Completed'&&<button onClick={()=>run(async()=>{if(confirm('Reopen this event for corrections?')) await save('event_dates',{status:'In Progress'},event);})}>Reopen event</button>}
      {event.agreed!=null&&<Form title="Record client payment" action={async f=>{await save('client_payments',{event_date_id:id,amount:formMoney(f,'amount'),payment_date:read(f,'payment_date'),notes:read(f,'notes')});}}><Input name="amount" label="Amount (₹)" required/><Input name="payment_date" label="Date" type="date" value={today()} required/><Input name="notes" label="Notes"/></Form>}
    </>}
  </>;
}

function PaymentForm({data,save,worker,event,kind,cancel}:{data:Data;save:Save;worker:Row;event?:string;kind?:string;cancel:()=>void}){
  const [amount,setAmount]=useState('');
  const b=balance(data,worker.id);
  return <Form title={'Record '+(kind==='Kharchi'?'Kharchi':'payment')} submit="Confirm payment" cancel={cancel} action={async f=>{
    const value=paise(amount);
    if(!value) throw Error('Enter an amount above zero.');
    await save('payments',{worker_id:worker.id,event_date_id:read(f,'event')||event||null,amount:value,
      kind:read(f,'kind'),method:read(f,'method'),payment_date:read(f,'payment_date'),reference:read(f,'reference'),notes:read(f,'notes')});
    cancel();
  }}>
    <div className="total">{str(worker,'name')} <strong>{money(b.pending)}</strong></div>
    <label>Amount (₹)<input inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} required/></label>
    <p>Balance after payment <strong>{money(b.pending-Math.round((Number(amount)||0)*100))}</strong></p>
    {b.pending>0&&<button type="button" onClick={()=>setAmount(String(b.pending/100))}>Use full balance</button>}
    <Input name="payment_date" label="Date" type="date" value={today()} required/>
    <Select name="kind" label="Payment type" choices={['Payment','Kharchi']} value={kind}/>
    <Select name="method" label="Method" choices={['Cash','UPI','Bank']}/>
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
  const [recordLink,setRecordLink]=useState('');
  if(id&&!worker) return <Navigate to="/helpers" replace/>;
  const b=worker?balance(data,worker.id):null;
  const navigatorNumber=str(worker,'whatsapp')||str(worker,'normalized_phone');
  const message=worker&&b?`Namaste ${worker.name},\n\nAapki payment details:\nTotal Kamai: ${money(b.total)}\nKharchi: ${money(b.advances)}\nPayment: ${money(b.paid-b.advances)}\nBaaki: ${money(b.pending)}`:'';
  const rows=data.workers.filter(r=>Boolean(r.archived)===archive&&[r.name,r.normalized_phone].join(' ').toLowerCase().includes(search.toLowerCase()))
    .sort((a,b)=>sort==='Highest balance'?balance(data,b.id).pending-balance(data,a.id).pending:sort==='Recently added'?str(b,'created_at').localeCompare(str(a,'created_at')):str(a,'name').localeCompare(str(b,'name')));
  return <>
    <Heading title={worker?str(worker,'name'):'Helpers'} back={worker?'/helpers':undefined}><Add onClick={()=>setEdit(!edit)}>{worker?'Edit helper':'Add helper'}</Add></Heading>
    {edit&&<HelperForm owner={owner} save={save} row={worker} profile={data.profiles[0]} cancel={()=>setEdit(false)} done={async()=>setEdit(false)}/>}
    {worker&&b?<><div className="identity"><Avatar row={worker}/><div><strong>H-{str(worker,'helper_number').padStart(4,'0')}</strong><p><a href={'tel:'+str(worker,'normalized_phone')}>{str(worker,'normalized_phone')}</a></p></div></div>
      <dl className="ledger"><dt>Earned</dt><dd>{money(b.total)}</dd><dt>Regular payments</dt><dd>{money(b.paid-b.advances)}</dd><dt>Kharchi</dt><dd>{money(b.advances)}</dd><dt>{b.pending<0?'Credit carried forward':'Pending'}</dt><dd>{money(Math.abs(b.pending))}</dd><dt>Full days</dt><dd>{b.work.filter(r=>r.attendance==='Full Day').length}</dd><dt>Half days</dt><dd>{b.work.filter(r=>r.attendance==='Half Day').length}</dd></dl>
      <div className="actions"><button className="primary" onClick={()=>setPay(!pay)}>Record payment</button><a className="button" href={'tel:'+str(worker,'normalized_phone')}>Call</a><a className="button" href={whatsapp(navigatorNumber,message)} target="_blank" rel="noreferrer">WhatsApp</a><a className="button" href={'sms:'+navigatorNumber+'?body='+encodeURIComponent(message)}>SMS</a><button onClick={()=>void navigator.clipboard.writeText(message).catch(()=>alert('Could not copy message.'))}>Copy message</button><button onClick={()=>void pdf().then(m=>m.statement(worker,data,month)).catch(e=>alert(e.message))}>Download statement</button></div>
      {pay&&<PaymentForm data={data} save={save} worker={worker} cancel={()=>setPay(false)}/>}
      <div className="actions"><button onClick={()=>setShare(!share)}>Share record</button><button onClick={async()=>{
        if(!confirm('Revoke every shared link for this helper?')) return;
        const {error}=await client!.rpc('revoke_shares',{worker:worker.id});
        if(error) alert(error.message);else setRecordLink('');
      }}>Revoke links</button></div>
      {share&&<Form title="Create a private record link" cancel={()=>setShare(false)} action={async f=>{
        const {data:result,error}=await client!.rpc('share_record',{worker:worker.id,days:Number(read(f,'days')),starts:read(f,'starts')||null,ends:read(f,'ends')||null});
        if(error) throw error;
        setRecordLink(location.origin+'/#/record/'+result.token);setShare(false);
      }}><Input name="starts" label="From date (optional)" type="date"/><Input name="ends" label="To date (optional)" type="date"/><Input name="days" label="Expires after days (1–30)" type="number" required value={7}/></Form>}
      {recordLink&&<div className="actions"><button onClick={()=>void navigator.clipboard.writeText(recordLink).catch(()=>alert('Could not copy link.'))}>Copy record link</button><a className="button" target="_blank" rel="noreferrer" href={whatsapp(navigatorNumber,message+'\n\nApna record dekhein:\n'+recordLink)}>Share record on WhatsApp</a></div>}
      <div className="segments">{['Work history','Payments','Details'].map(n=><button key={n} aria-pressed={panel===n} onClick={()=>setPanel(n)}>{n}</button>)}</div>
      {panel==='Work history'&&<><label>Filter by month<input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label>
        <Palette>{b.work.map(r=>{
          const event=data.event_dates.find(e=>e.id===r.event_date_id);
          if(!event||!str(event,'event_date').startsWith(month)) return null;
          const venue=data.work_bases.find(p=>p.id===event.work_base_id);
          return <Link className="event-link" key={r.id} to={'/events/'+event.id}><span><strong>{str(event,'name')}</strong><small>{str(venue,'name')} · {date(str(event,'event_date'))} · {str(r,'attendance')} · {num(r,'minutes')} min</small></span><b>{money(earned(r))}</b></Link>;
        })}</Palette></>}
      {panel==='Payments'&&<History data={data} save={save} rows={b.payments}/>}
      {panel==='Details'&&<><dl className="ledger"><dt>Default daily rate</dt><dd>{money(num(worker,'rate'))}</dd><dt>Overtime rate</dt><dd>{money(num(worker,'overtime_rate'))}</dd><dt>Address</dt><dd>{str(worker,'address')}</dd><dt>Notes</dt><dd>{str(worker,'notes')}</dd></dl><button onClick={()=>void save('workers',{archived:!worker.archived},worker).catch(e=>alert(e.message))}>{worker.archived?'Restore helper':'Archive helper'}</button></>}
    </>:<>
      <SearchBox label="Search helpers by name or mobile" value={search} onChange={setSearch}/>
      <div className="actions"><select aria-label="Sort helpers" value={sort} onChange={e=>setSort(e.target.value)}>{['Name','Highest balance','Recently added'].map(s=><option key={s}>{s}</option>)}</select><button onClick={()=>setArchive(!archive)}>{archive?'Show active':'Show archived'}</button></div>
      {!rows.length&&<Empty>{search?'No matching helpers':archive?'No archived helpers':'Add your first helper'}</Empty>}
      <Palette>{rows.map(w=><div className="record" key={w.id}><Link className="record-main" to={'/helpers/'+w.id}><Avatar row={w}/><span><strong>{str(w,'name')}</strong><small>{str(w,'normalized_phone')} · {money(num(w,'rate'))} per day</small></span><b>{money(balance(data,w.id).pending)}</b></Link><a className="icon" aria-label={'Call '+w.name} href={'tel:'+str(w,'normalized_phone')}><Phone size={19}/></a><a className="icon" aria-label={'WhatsApp '+w.name} href={whatsapp(str(w,'whatsapp')||str(w,'normalized_phone'),`Namaste ${w.name}`)} target="_blank" rel="noreferrer"><MessageCircle size={19}/></a></div>)}</Palette>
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
    <h2>Helper balances</h2><Palette>{entries.map(({w,pending})=><div className="record" key={w.id}><Link className="record-main" to={'/helpers/'+w.id}><Avatar row={w}/><span><strong>{str(w,'name')}</strong><small>{pending<0?'Credit':pending===0?'Settled':'Pending'}</small></span><b>{money(Math.abs(pending))}</b></Link><button onClick={()=>setWorker(w)}>Record payment</button></div>)}</Palette>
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

function Profile({data,save,owner,logout,session}:Context&{logout:(scope?:'local'|'global')=>Promise<void>;session:Session}){
  const profile=data.profiles[0];
  const [password,setPassword]=useState(false);
  const [notice,setNotice]=useState('');
  const [security,setSecurity]=useState(false);
  const [deleting,setDeleting]=useState(false);
  const [mobile,setMobile]=useState<{number:string;factor?:string;challenge?:string;old?:string[]}>();
  function exportFile(format:'json'|'csv'){
    const cells=(line:unknown[])=>line.map(value=>'"'+String(value??'').replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'"').join(',');
    const content=format==='json'?JSON.stringify(data,null,2):[
      cells(['Helper','Phone','Earned (paise)','Paid (paise)','Balance (paise)']),
      ...data.workers.map(w=>{const b=balance(data,w.id);return cells([w.name,w.normalized_phone,b.total,b.paid,b.pending]);})
    ].join('\n');
    const url=URL.createObjectURL(new Blob([content],{type:format==='json'?'application/json':'text/csv'}));
    const link=document.createElement('a');link.href=url;link.download='darbar-'+today()+'.'+format;link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <><Heading title="Profile"/><div className="identity"><Avatar row={profile}/><strong>{str(profile,'name')||'Owner'}</strong></div>
    {notice&&<p className="notice" role="status">{notice}</p>}
    <Form title="Business settings" action={async f=>{
      const fields:Fields={name:read(f,'name'),business:read(f,'business'),phone:read(f,'phone')?phone(read(f,'phone')):'',address:read(f,'address'),signature:read(f,'signature'),rate:formMoney(f,'rate'),overtime_rate:formMoney(f,'overtime_rate'),theme:read(f,'theme')};
      for(const name of ['image','logo']){const file=f.get(name);if(file instanceof File&&file.size) fields[name]=await upload(owner,file);}
      await save('profiles',fields,profile,owner);setNotice(navigator.onLine?'Settings updated.':'Settings are waiting to sync.');
    }}><Input name="name" label="Full name" row={profile}/><Input name="business" label="Business name" row={profile}/><Input type="tel" name="phone" label="Business phone" row={profile}/><Input name="address" label="Business address" row={profile}/><Input name="signature" label="Signature name" row={profile}/><Input name="rate" label="Default daily wage (₹)" value={num(profile,'rate')/100}/><Input name="overtime_rate" label="Default overtime rate (₹)" value={num(profile,'overtime_rate')/100}/><Select name="theme" label="Appearance" choices={['system','light','dark']} value={str(profile,'theme')||'system'}/><label>Owner photo<input type="file" name="image" accept="image/jpeg,image/png,image/webp"/></label><label>Business logo<input type="file" name="logo" accept="image/jpeg,image/png,image/webp"/></label></Form>
    <div className="actions"><button onClick={()=>setPassword(!password)}>Change password</button><button onClick={()=>setSecurity(!security)}>Mobile and two-factor authentication</button><button onClick={()=>exportFile('json')}>Export JSON</button><button onClick={()=>exportFile('csv')}>Export balances CSV</button><button onClick={()=>void logout().catch(e=>setNotice(e.message))}>Sign out</button><button onClick={()=>void logout('global').catch(e=>setNotice(e.message))}>Sign out all devices</button><button onClick={()=>setDeleting(!deleting)}>Delete account</button></div>
    {security&&<section className="sheet"><h2>Mobile and two-factor authentication</h2><p>Registered mobile: {session.user.phone?'+…'+session.user.phone.slice(-4):'Not set'}. Workspace access requires an enrolled authenticator app or SMS factor.</p>
      {!mobile&&<Form title="Change registered mobile" submit="Send confirmation code" action={async f=>{
        const number=phone(read(f,'mobile'));
        if(number.replace(/^\+/,'')===session.user.phone?.replace(/^\+/,'')) throw Error('Enter a different mobile number.');
        const {error}=await client!.auth.updateUser({phone:number});
        if(error) throw error;
        setMobile({number});
      }}><Input name="mobile" label="New mobile (+91)" type="tel" required/></Form>}
      {mobile&&!mobile.factor&&<Form title="Confirm new mobile" submit="Confirm mobile and send MFA code" action={async f=>{
        const result=await client!.auth.verifyOtp({phone:mobile.number,token:read(f,'code'),type:'phone_change'});
        if(result.error) throw result.error;
        const {data,error}=await client!.auth.mfa.listFactors();
        if(error) throw error;
        const enrolled=await client!.auth.mfa.enroll({factorType:'phone',phone:mobile.number,friendlyName:'DARBAR mobile '+mobile.number.slice(-4)});
        if(enrolled.error) throw enrolled.error;
        const challenged=await client!.auth.mfa.challenge({factorId:enrolled.data.id,channel:'sms'});
        if(challenged.error) throw challenged.error;
        setMobile({...mobile,factor:enrolled.data.id,challenge:challenged.data.id,old:data.phone.map(factor=>factor.id)});
      }}><Input name="code" label="Mobile confirmation code" required/></Form>}
      {mobile?.factor&&mobile.challenge&&<Form title="Verify the new MFA factor" submit="Finish mobile change" action={async f=>{
        const {error}=await client!.auth.mfa.verify({factorId:mobile.factor!,challengeId:mobile.challenge!,code:read(f,'code')});
        if(error) throw error;
        for(const factorId of mobile.old??[]){
          const removed=await client!.auth.mfa.unenroll({factorId});
          if(removed.error) throw removed.error;
        }
        setMobile(undefined);setNotice('Registered mobile and SMS factor updated.');
      }}><Input name="code" label="New MFA code" required/></Form>}
    </section>}
    {deleting&&<Form title="Permanently delete account" submit="Delete my account" cancel={()=>setDeleting(false)} action={async f=>{
      if((await queued(owner)).length) throw Error('Sync or discard waiting changes before deletion.');
      if(read(f,'confirmation')!=='DELETE') throw Error('Type DELETE to confirm.');
      const result=await client!.functions.invoke('delete-account',{body:{confirmation:'DELETE',password:String(f.get('password')??'')}});
      if(result.error||!result.data?.deleted) throw Error('Deletion could not be confirmed. Check your password or try again later.');
      await logout('local');
    }}><p>This removes your account and its business records. Export any records you need beforehand.</p><Input name="password" type="password" label="Current password" required/><Input name="confirmation" label="Type DELETE" required/></Form>}
    {password&&<Form title="Change password" cancel={()=>setPassword(false)} action={async f=>{
      const value=read(f,'password');if(value.length<12||value!==read(f,'confirm')) throw Error('Enter matching passwords with at least 12 characters.');
      const {error}=await client!.auth.updateUser({password:value});if(error) throw error;
      setPassword(false);setNotice('Password updated.');
    }}><Input name="password" label="New password" type="password" required/><Input name="confirm" label="Confirm password" type="password" required/></Form>}
  </>;
}
