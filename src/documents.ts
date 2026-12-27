import {jsPDF} from 'jspdf';
import autoTable from 'jspdf-autotable';
import {balance,earned,lineAmount,money,num,str,sum,type Data,type Row} from './data';

const banned=/\b(?:gst\w*|tax\w*|vat\w*|cgst\w*|sgst\w*|igst\w*|utgst\w*)\b/gi;
const clean=(value:unknown)=>String(value??'').replace(banned,'').trim();
const amount=(value:number)=>money(value).replace('₹','INR ');
type Snapshot={
  business:string;phone:string;signature:string;event:string;venue:string;date:string;notes:string;
  charges:{label:string;count:number;base:number;overtime:number;adjustments:number}[];
  wages:number;misc:number;items:{name:string;quantity:number;unit:string;rate:number;amount:number}[];
};
const theme={headStyles:{fillColor:'#222D52'},styles:{fontSize:10,overflow:'linebreak' as const,cellPadding:3}};
export function notepad({event,palace,profile,items}:{event:Row;palace:Row;profile?:Row;items:Row[]}){
  const {doc,y}=page(str(profile,'business')||'DARBAR',[
    str(profile,'phone'),'Temporary Bill',str(event,'event_date'),
    str(palace,'name')+' · '+str(event,'name')
  ]);
  autoTable(doc,{...theme,startY:y,head:[['Item','Cost']],body:items.map(row=>[clean(row.name),amount(lineAmount(row))]),
    columnStyles:{0:{cellWidth:135},1:{halign:'right'}},margin:{left:14,right:14}});
  autoTable(doc,{...theme,showHead:'never',body:[['Total',amount(sum(items,lineAmount))]],pageBreak:'avoid',columnStyles:{0:{cellWidth:135},1:{halign:'right'}}});
  doc.save('DARBAR-notepad-'+str(event,'event_date')+'.pdf');
}
function page(title:string,lines:string[]){
  const doc=new jsPDF({format:'a4'});
  doc.setTextColor('#222D52');
  doc.setFontSize(22);doc.text(clean(title),14,23,{maxWidth:181});
  doc.setFontSize(10);doc.setTextColor('#242220');
  let y=33;
  for(const line of lines.filter(Boolean)){
    const text=doc.splitTextToSize(clean(line),181) as string[];
    doc.text(text,14,y);y+=text.length*4+2;
  }
  return {doc,y};
}
function openPdf(doc:jsPDF){
  const href=URL.createObjectURL(doc.output('blob'));
  const link=document.createElement('a');link.href=href;link.target='_blank';link.rel='noopener noreferrer';link.click();
  setTimeout(()=>URL.revokeObjectURL(href),60000);
}
export async function bill(row:Row,mode:'download'|'share'|'preview'){
  const s=row.snapshot as unknown as Snapshot;
  const name='DARBAR-'+str(row,'number')+'.pdf';
  const {doc,y}=page(s.business,[s.phone,`${str(row,'kind')} #${row.number}  |  ${s.date}`,`${s.venue} · ${s.event}`]);
  autoTable(doc,{...theme,startY:y,head:[['Helper charges','Count','Wages','Overtime','Adjustments']],
    body:s.charges.map(r=>[r.label,r.count,amount(r.base),amount(r.overtime),amount(r.adjustments)])});
  autoTable(doc,{...theme,head:[['#','Miscellaneous item','Quantity','Rate','Amount']],
    body:s.items.map((r,i)=>[i+1,clean(r.name),clean(r.quantity+' '+r.unit),amount(r.rate),amount(r.amount)])});
  autoTable(doc,{...theme,showHead:'never',body:[['Helper total',amount(s.wages)],['Miscellaneous total',amount(s.misc)],['Grand total',amount(s.wages+s.misc)]],pageBreak:'avoid'});
  if(s.notes||s.signature) autoTable(doc,{...theme,showHead:'never',body:[[clean(s.notes)],[clean(s.signature)]]});
  if(mode==='preview') return openPdf(doc);
  if(mode==='share'){
    const file=new File([doc.output('blob')],name,{type:'application/pdf'});
    if(navigator.canShare?.({files:[file]})){
      try{await navigator.share({files:[file],title:str(row,'kind')});return;}
      catch(e){if(e instanceof DOMException && e.name==='AbortError') return;}
    }
  }
  doc.save(name);
}
export function statement(worker:Row,data:Data,month:string){
  const b=balance(data,worker.id);
  const {doc,y}=page('Helper statement',[str(worker,'name'),month||'All dates',
    `Overall earned: ${amount(b.total)}   Paid: ${amount(b.paid)}   Balance: ${amount(b.pending)}`]);
  autoTable(doc,{...theme,startY:y,head:[['Date','Palace','Function','Shift','Overtime','Earned']],
    body:b.work.flatMap(r=>{
      const event=data.event_dates.find(e=>e.id===r.event_date_id);
      if(!event||!str(event,'event_date').startsWith(month)) return [];
      const venue=data.work_bases.find(p=>p.id===event.work_base_id);
      return [[str(event,'event_date'),str(venue,'name'),str(event,'name'),str(r,'attendance'),num(r,'minutes')+' min',amount(earned(r))]];
    })});
  autoTable(doc,{...theme,head:[['Date','Payment type','Method','Amount']],
    body:b.payments.filter(r=>str(r,'payment_date').startsWith(month)).map(r=>[str(r,'payment_date'),str(r,'kind'),str(r,'method'),amount(num(r,'amount'))])});
  doc.save('DARBAR-helper-statement.pdf');
}
export function receipt(row:Row,worker?:Row){
  const {doc,y}=page('Payment receipt',[str(worker,'name'),str(row,'payment_date')]);
  autoTable(doc,{...theme,startY:y,head:[['Type','Method','Reference','Amount']],
    body:[[str(row,'kind'),str(row,'method'),str(row,'reference'),amount(num(row,'amount'))]]});
  doc.save('DARBAR-payment-receipt.pdf');
}
