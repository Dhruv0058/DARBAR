import {useEffect,useState} from 'react';
import {key,money,url} from './data';
import {Wordmark} from './auth';

type Statement={name:string;earned:number;paid:number;balance:number;
  work:{date:string;palace:string;shift:string;minutes:number;earned:number}[];
  payments:{date:string;kind:string;amount:number}[]};
export default function Shared({token}:{token:string}){
  const [statement,setStatement]=useState<Statement|null>();
  useEffect(()=>{
    const controller=new AbortController();
    if(!url||!key||!/^[a-f0-9]{64}$/.test(token)){setStatement(null);return;}
    void fetch(url+'/rest/v1/rpc/read_share',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},
      body:JSON.stringify({token}),cache:'no-store',signal:controller.signal}).then(async response=>{
      if(!response.ok) throw Error('Unavailable');
      setStatement(await response.json() as Statement|null);
    }).catch(()=>{if(!controller.signal.aborted) setStatement(null);});
    return ()=>controller.abort();
  },[token]);
  return <main className="main"><header className="identity"><Wordmark/></header>{statement===undefined?<p role="status">Opening statement…</p>:!statement?<p role="alert">This link has expired or is unavailable.</p>:<>
    <h1>{statement.name}</h1><dl className="ledger"><dt>Earned</dt><dd>{money(statement.earned)}</dd><dt>Paid</dt><dd>{money(statement.paid)}</dd><dt>Balance for this period</dt><dd>{money(statement.balance)}</dd></dl>
    <h2>Work history</h2>{statement.work.map((r,i)=><div className="record" key={i}><span>{r.date} · {r.palace} · {r.shift} · {r.minutes} min overtime</span><b>{money(r.earned)}</b></div>)}
    <h2>Payments</h2>{statement.payments.map((r,i)=><div className="record" key={i}><span>{r.date} · {r.kind}</span><b>{money(r.amount*(r.kind==='Reversal'?-1:1))}</b></div>)}
  </>}</main>;
}
