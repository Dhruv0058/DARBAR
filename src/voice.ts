const spoken:Record<string,number>={
  zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,
  eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,
  twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90,
  ek:1,do:2,teen:3,char:4,chaar:4,paanch:5,panch:5,chhe:6,saat:7,aath:8,nau:9,das:10,
  bees:20,tees:30,chalis:40,pachas:50,saath:60,sattar:70,assi:80,nabbe:90,ढाई:2.5,डेढ़:1.5,
  'एक':1,'दो':2,'तीन':3,'चार':4,'पाँच':5,'पांच':5,'छह':6,'सात':7,'आठ':8,'नौ':9,'दस':10,
  'बीस':20,'तीस':30,'चालीस':40,'पचास':50,'साठ':60,'सत्तर':70,'अस्सी':80,'नब्बे':90
};
const multiplier:Record<string,number>={hundred:100,sau:100,'सौ':100,thousand:1000,hazaar:1000,'हज़ार':1000,'हजार':1000};
function numberPhrase(phrase:string){
  if(/^\d+(\.\d+)?$/.test(phrase)) return Number(phrase);
  let total=0,part=0;
  for(const word of phrase.toLowerCase().split(/[\s-]+/)){
    if(word==='and'||word==='और') continue;
    if(word in spoken){part+=spoken[word];continue;}
    if(multiplier[word]===100){part=(part||1)*100;continue;}
    if(multiplier[word]===1000){total+=(part||1)*1000;part=0;continue;}
    return undefined;
  }
  return total+part||undefined;
}
export function parseVoice(source:string){
  const text=source.trim().replace(/[०-९]/g,d=>String(d.charCodeAt(0)-0x966))
    .replace(/(\d),(?=\d)/g,'$1').replace(/[।.!?]+$/,'')
    .replace(/\s+(?:rupees?|rupaye|रुपये|रुपए|रुपया)$/iu,'');
  const parts=text.split(/\s+/);
  let rate:number|undefined;
  let name=text;
  for(let i=parts.length-1;i>=1;i--){
    const parsed=numberPhrase(parts.slice(i).join(' '));
    if(parsed===undefined) break;
    rate=parsed;name=parts.slice(0,i).join(' ');
  }
  name=name.replace(/\s+(?:at|for|rate|का|के|में)$/iu,'').trim();
  const quantityPattern='(?:kg|kilo|litres?|liters?|pcs|pieces?|packets?|किलो|लीटर|पीस)';
  const match=name.match(new RegExp('^(.+)\\s+('+quantityPattern+')\\s+(.+)$','iu'));
  const qty=match?numberPhrase(match[1]):undefined;
  return {name:match&&qty?match[3]:name,quantity:qty??1,unit:match&&qty?match[2]:'',rate};
}
