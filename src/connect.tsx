import {useState,type FormEvent} from 'react';
import {Link} from 'react-router-dom';
import {Wordmark} from './auth';
import {checkConnection,getConnection,parseConnection,saveConnection} from './connection';

export default function Connect(){
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState('');
  const saved=getConnection();
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setStatus('');
    try{
      const form=new FormData(event.currentTarget);
      const config=parseConnection(String(form.get('url')),String(form.get('key')));
      const result=await checkConnection(config);
      if(!result.installed){setStatus('Supabase is reachable. Apply the DARBAR migrations, then test again.');return;}
      if(import.meta.env.VITE_SUPABASE_URL){setStatus('DARBAR migrations found. This deployment uses its configured project.');return;}
      if(config.url===saved?.url&&config.key===saved?.key){
        const phoneEnabled=result.settings?.external?.phone===true;
        setStatus('Connection verified. DARBAR migrations are installed. '+(phoneEnabled?'Phone sign-in is enabled. Test SMS delivery by signing in.':'Enable Phone Auth and configure SMS to verify mobile accounts.'));
        return;
      }
      saveConnection(config);
      location.replace('/#/login');location.reload();
    }catch(e){setStatus(e instanceof Error?e.message:'Unable to reach the project.');}
    finally{setBusy(false);}
  }
  return <main className="auth"><section className="auth-panel"><Link to="/" className="home-brand"><Wordmark/></Link><div className="gold-rule"/>
    <h1>Connect Supabase</h1>
    <p>Use a project URL and publishable key. The connection is saved in this browser.</p>
    <form onSubmit={submit}>
      <label>Project URL<input type="url" name="url" autoComplete="off" defaultValue={saved?.url} placeholder="https://your-project.supabase.co" required/></label>
      <label>Publishable key<input name="key" autoComplete="off" spellCheck={false} defaultValue={saved?.key} placeholder="sb_publishable_…" required/></label>
      {status&&<p role="status" className="notice">{status}</p>}
      <button className="primary" disabled={busy}>{busy?'Checking…':'Test and connect'}</button>
      <Link to="/login" className="button secondary-cta">Back to sign in</Link>
    </form>
  </section></main>;
}
