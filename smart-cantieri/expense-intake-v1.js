/* Smart Cantieri · acquisizione guidata dei documenti di spesa.
   PDF e OCR sono elaborati localmente; nel registro si salvano solo metadati e hash. */
const TK_EXPENSE_KINDS=['Fattura','Bolla / DDT','Ordine','Preventivo','Scontrino','Spesa manuale'];
const TK_EXPENSE_CATEGORIES=['Materiali','Subappalti','Noleggi','Trasporti / pedaggi','Carburante','Altro'];
function tkExpenseState(kind){return kind==='Preventivo'?'preventivo':['Ordine','Bolla / DDT'].includes(kind)?'impegno':['Fattura','Scontrino','Spesa manuale'].includes(kind)?'consuntivo':''}
function tkExpenseClean(x){return String(x||'').replace(/\u00a0/g,' ').replace(/[ \t]+/g,' ').trim()}
function tkExpenseName(file){return String(file||'').replace(/\.(pdf|xml|png|jpe?g|webp)$/i,'').replace(/_/g,' ').trim()}
function tkExpenseDate(s){
 const m=String(s||'').replace(/_/g,'-').match(/\b(?:(20\d{2})[-._/](\d{1,2})[-._/](\d{1,2})|(\d{1,2})[./_-](\d{1,2})[./_-](20\d{2}))\b/);
 if(!m)return '';const d=(m[1]||m[6])+'-'+(m[2]||m[5]).padStart(2,'0')+'-'+(m[3]||m[4]).padStart(2,'0');return dateIndex(d)!==null?d:'';
}
function tkExpenseDates(lines,file){
 const labeled=[],header=[];
 for(let i=0;i<Math.min(lines.length,60);i++){
  const line=lines[i];if(/\b(?:scadenz|consegna|pagamento|evasione|validit[aà])\b/i.test(line)&&!/\bdata\s+(?:documento|fattura|ordine|preventivo|ddt)\b/i.test(line))continue;
  const label=line.match(/\b(?:data\s+(?:del\s+)?(?:documento|fattura|ordine|preventivo|ddt|emissione)|data(?=\s*[:\d]|\s*$)|(?:fattura|ordine|preventivo|ddt)\s+del)\b\s*:?/i);
  if(label){const d=tkExpenseDate(line.slice(label.index+label[0].length))||tkExpenseDate(lines[i+1]);if(d)labeled.push(d)}
  if(i<18){const d=tkExpenseDate(line);if(d)header.push(d)}
 }
 const fname=tkExpenseDate(file),l=[...new Set(labeled)],h=[...new Set(header)];
 if(l.length===1)return {value:l[0],source:'Data documento',conflict:!!fname&&fname!==l[0]};
 if(l.length>1)return {value:'',source:'Date documento multiple'};
 if(fname)return {value:fname,source:'Data dal nome del file',conflict:h.length===1&&h[0]!==fname};
 return {value:h.length===1?h[0]:'',source:h.length===1?'Data nell’intestazione':'Data non univoca'};
}
function tkExpenseKind(lines,file){
 const classify=x=>{
  if(/\b(?:NOTA\s+(?:DI\s+)?CREDITO|CREDIT\s+NOTE|TD04)\b/i.test(x))return 'credit';
  const hits=[['Fattura',/\b(?:FATTURA(?:\s+(?:IMMEDIATA|ACCOMPAGNATORIA|DIFFERITA|ELETTRONICA))?|INVOICE)\b/i],['Bolla / DDT',/\b(?:D[.\s]?D[.\s]?T\.?|DOCUMENTO\s+DI\s+TRASPORTO|BOLLA(?:\s+DI\s+CONSEGNA)?)\b/i],['Ordine',/\b(?:ORDINE(?:\s+(?:DI\s+)?ACQUISTO)?|CONFERMA\s+D[’']?ORDINE)\b/i],['Preventivo',/\b(?:PREVENTIVO|OFFERTA\s+(?:ECONOMICA|COMMERCIALE)|QUOTATION)\b/i],['Scontrino',/\b(?:SCONTRINO|DOCUMENTO\s+COMMERCIALE|RICEVUTA\s+FISCALE)\b/i]].filter(rule=>rule[1].test(x));
  return hits.length===1?hits[0][0]:'';
 };
 const filename=classify(tkExpenseName(file)),titles=lines.slice(0,30).filter(x=>/^(?:(?:tipo|documento)\s*:\s*)?(?:fattura|invoice|ddt|d\.d\.t\.?|bolla|documento di trasporto|ordine|conferma d[’']?ordine|preventivo|offerta economica|offerta commerciale|scontrino|documento commerciale|nota (?:di )?credito)\b/i.test(x));
 const titleKinds=[...new Set(titles.map(classify).filter(Boolean))];
 if(filename==='credit'||titleKinds.includes('credit')||lines.slice(0,20).some(x=>/^\s*(?:TD04|TD08|NOTA\s+(?:DI\s+)?CREDITO)\b/i.test(x)))return {kind:'',credit:true};
 if(filename&&titleKinds.length&& !titleKinds.includes(filename))return {kind:'',conflict:true};
 return {kind:filename||(titleKinds.length===1?titleKinds[0]:'')||classify(lines.slice(0,12).join(' '))};
}
function tkExpenseNumber(lines,kind){
 const labeled=/\b(?:numero\s+(?:del\s+)?(?:documento|fattura|ordine|preventivo|ddt|bolla)|n(?:umero|r|[.°º])\s*(?:documento|fattura|ordine|preventivo|ddt|bolla))\s*[:.]?\s*/i;
 const head=/\b(?:fattura|invoice|preventivo|ordine|ddt|d\.d\.t\.?|bolla|offerta|scontrino)\s*(?:n(?:r|umero)?[.°º]?\s*[:.]?\s*|#\s*)/i;
 const token=v=>{const m=String(v||'').trim().match(/^([A-Z0-9][A-Z0-9./_-]{0,35})(?=\s|$|[:,;])/i);if(!m||!/\d/.test(m[1])||tkExpenseDate(m[1]))return '';return m[1]};
 const hits=[];
 for(let i=0;i<Math.min(lines.length,45);i++){const line=lines[i],m=line.match(labeled)||line.match(head);if(m){const tail=line.slice(m.index+m[0].length);const value=token(tail)||(!tail.trim()||/^(?:data|tipo|cliente|codice)\b/i.test(tail.trim())?token(lines[i+1]):'');if(value)hits.push(value)}}
 const unique=[...new Set(hits)];if(unique.length===1)return unique[0];if(unique.length>1)return '';
 const m=lines.slice(0,20).map(l=>l.match(/^(?:fattura|preventivo|ordine|ddt|bolla)\s+([A-Z0-9][A-Z0-9/_-]{0,35})(?:\s+del\b|\s*$)/i)).filter(Boolean);
 const vals=[...new Set(m.map(x=>token(x[1])).filter(Boolean))];return vals.length===1?vals[0]:'';
}
function tkExpenseMoney(raw){
 let v=String(raw||'').replace(/[€\s\u00a0']/g,'').trim();if(!v||!/^[0-9.,]+$/.test(v))return null;
 if(v.includes(',')){if(!/^\d+(?:\.\d{3})*,\d{2}$/.test(v))return null;v=v.replace(/\./g,'').replace(',','.')}
 else if(!/^\d+(?:\.\d{2})?$/.test(v))return null;
 const n=Number(v);return Number.isFinite(n)&&n>=0&&n<=100000000?cr(n):null;
}
function tkExpenseMoneyValues(line){
 return [...String(line||'').matchAll(/(?<![\d.,/-])(?:\d{1,3}(?:[. ]\d{3})+|\d+)[,.]\d{2}(?![\d.,/%-])/g)].map(m=>tkExpenseMoney(m[0])).filter(n=>n!==null);
}
function tkExpenseAmount(lines){
 const groups=[[],[],[]],labels=[/\b(?:totale\s+(?:imponibile|netto(?:\s+(?:iva|documento))?|esclus[ao]\s+iva|al\s+netto\s+dell['’]iva)|imponibile\s+(?:totale|complessivo)|importo\s+totale\s+imponibile|totale\s+iva\s+esclusa)\b/i,/\b(?:imponibile(?:\s+iva)?|importo\s+(?:netto|iva\s+esclusa)|totale\s+senza\s+iva)\b/i,/\b(?:totale\s+(?:merce|fornitura|servizi|lavori|materiali)|netto\s+merce)\b/i];
 for(let i=0;i<lines.length;i++){
  const line=lines[i];if(/\b(?:esente|non\s+imponibile)\b/i.test(line))continue;
  const level=labels.findIndex(l=>l.test(line));if(level<0)continue;
  const m=line.match(labels[level]),prefix=line.slice(0,m.index),tail=line.slice(m.index+m[0].length);
  // A clear amount to the right of, or immediately before, an explicit tax-base label.
  const before=tail.split(/\b(?:iva\s+\d+(?:[,.]\d+)?|totale\s+(?:iva|documento|da\s+pagare|lordo)|imposta|aliquota)\b/i)[0];
  let values=tkExpenseMoneyValues(before);
  if(!values.length&&/^\s*[:€]?\s*$/.test(tail)){values=tkExpenseMoneyValues(prefix);if(!values.length&&/^\s*(?:€\s*)?[\d., ]+\s*€?\s*$/.test(lines[i+1]||''))values=tkExpenseMoneyValues(lines[i+1]);}
  if(!values.length&&/^\s*[:€]?\s*\d+(?:[.,]\d{2})?\s*€?\s*$/.test(before)){const n=tkExpenseMoney(before.replace(':',''));if(n!==null)values=[n]}
  if(values.length===1)groups[level].push(values[0]);
 }
 for(let i=0;i<groups.length;i++){
  const u=[...new Set(groups[i])];if(u.length===1)return {amount:u[0],source:i===0?'Totale imponibile esplicito':i===1?'Imponibile esplicito':'Totale merce / fornitura: verifica sconti e spese',review:i===2};
  if(u.length>1)return {amount:null,source:'Più imponibili diversi: verifica il riepilogo IVA'};
 }
 // Typical invoice table: columns "Imponibile | IVA | Totale" and a single values row.
 for(let i=0;i<lines.length-1;i++){
  const l=lines[i];if(/^\s*(?:totale\s+)?imponibile\s+(?:aliquota\s+)?(?:iva|imposta)\s+(?:totale|importo)/i.test(l)&&!tkExpenseMoneyValues(l).length){const a=tkExpenseMoneyValues(lines[i+1]);if(a.length===3&&Math.abs(a[0]+a[1]-a[2])<.03)return {amount:a[0],source:'Riepilogo imponibile + IVA = totale'}}
 }
 const gross=[],tax=[];
 for(const l of lines){const a=tkExpenseMoneyValues(l);if(a.length!==1)continue;if(/\b(?:totale\s+(?:documento|fattura|lordo|da\s+pagare|complessivo)|importo\s+totale)\b/i.test(l)&&!/\b(?:imponibile|esclusa)\b/i.test(l))gross.push(a[0]);if(/\b(?:totale\s+(?:iva|imposta)|iva\s+totale)\b/i.test(l))tax.push(a[0])}
 const g=[...new Set(gross)],v=[...new Set(tax)];
 if(g.length===1&&v.length===1&&g[0]>=v[0]&&!lines.some(x=>/\b(?:ritenuta|bollo|acconto|arrotondamento|split\s+payment|cassa\s+previdenziale)\b/i.test(x)))return {amount:cr(g[0]-v[0]),source:'Totale documento meno IVA esplicita',review:true};
 return {amount:null,source:g.length?'Trovato il totale lordo, ma non l’imponibile':'Imponibile non riconosciuto'};
}
function tkExpenseSupplier(lines,kind){
 const exclude=x=>!x||/\bTEKNO\s+CONSULTING\b/i.test(x)||/^(?:p\.?\s*iva|partita iva|codice fiscale|c\.f\.|via |viale |piazza |tel|fax|email|pec|iban|sede |cliente|destinatario|cantiere|fattura|ordine|preventivo|ddt|bolla|numero|data|documento|ragione sociale|fornitore|cedente|prestatore)\b/i.test(x)||!/[a-zA-ZÀ-ÿ]{3}/.test(x)||x.length>130;
 const clean=x=>tkExpenseClean(x).replace(/^(?:denominazione|ragione sociale|nome\s+fornitore)\s*[:\-]\s*/i,'').split(/\s+(?:cliente|cessionario|committente|destinatario|p\.?\s*iva|partita iva|codice fiscale|cantiere)\s*[: ]/i)[0].trim();
 const label=/^(?:fornitore|cedente(?:\s*\/\s*prestatore)?|prestatore|emittente|ragione\s+sociale\s+fornitore)\s*[:\-]?\s*/i;
 const labeled=[];
 for(let i=0;i<Math.min(lines.length,45);i++){const m=lines[i].match(label);if(!m)continue;let v=clean(lines[i].slice(m[0].length));if(!v||/^\(?fornitore\)?$/i.test(v))v=clean(lines[i+1]||'');if(!exclude(v)&&!/^[(]/.test(v))labeled.push(v)}
 const unique=[...new Set(labeled)];if(unique.length===1)return {value:unique[0],source:'Fornitore indicato nel documento'};
 if(kind==='Ordine'){const recipients=lines.slice(0,30).map((l,i)=>{const m=l.match(/^(?:spett\.?\s*le|spettabile|destinatario\s+ordine)\s*[:\-]?\s*/i);return m?clean(l.slice(m[0].length)||lines[i+1]):''}).filter(x=>!exclude(x));if([...new Set(recipients)].length===1)return {value:recipients[0],source:'Destinatario dell’ordine: verificare'};}
 const first=lines.slice(0,14).map(clean).filter(x=>!exclude(x)&&/\b(?:S\s*\.?\s*R\s*\.?\s*L|S\s*\.?\s*P\s*\.?\s*A|S\s*\.?\s*N\s*\.?\s*C|S\s*\.?\s*A\s*\.?\s*S|SOCIET[AÀ]|S\.R\.L\.S\.)\b/i.test(x));
 const names=[...new Set(first)];if(names.length===1)return {value:names[0],source:'Ragione sociale in intestazione: verificare'};
 return {value:'',source:'Fornitore non univoco'};
}
function tkExpenseSite(lines,file,all=sites){
 const skip=new Set(['ROMA','VITERBO','ITALIA','CONDOMINIO','CANTIERE','LAVORI','VIA','VIALE','PIAZZA','STRADA','CORSO','DELLA','DELLE','DEGLI','DELL','TORRE','PRESSO','COMUNE','CAPOLUOGO','SISTEMAZIONI','ESTERNE','VILLINO','EDIFICIO','CENTRO','COMUNITA']);
 const data=all.map(s=>{const addr=costData(s).settings.address;const names=[s.name,addr].map(x=>String(x||'').split(',')[0]);const phrases=[s.code,...names].map(ckey).filter(x=>x.length>=4);const tokens=[...new Set(names.flatMap(x=>ckey(x).split(' ')).filter(x=>x.length>=5&&!skip.has(x)&&!/\d/.test(x)))];return {id:s.id,phrases,tokens}});
 const tokenCount=new Map();for(const x of data)for(const t of x.tokens)tokenCount.set(t,(tokenCount.get(t)||0)+1);
 const score=text=>{const k=' '+ckey(text)+' ';return data.map(x=>({id:x.id,score:Math.max(0,...x.phrases.filter(p=>k.includes(' '+p+' ')).map(p=>p.length>8?10:7),...x.tokens.filter(t=>tokenCount.get(t)===1&&k.includes(' '+t+' ')).map(()=>4))})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score)};
 const unique=x=>x.length&&(!x[1]||x[0].score>x[1].score)?x[0].id:'';
 const fname=score(tkExpenseName(file)),context=score(lines.flatMap((l,i)=>/\b(?:cantiere|destinazione(?:\s+merce)?|luogo\s+di\s+consegna|indirizzo\s+consegna|riferimento\s+cantiere)\b/i.test(l)?[l,lines[i+1]||'']:[]).join(' ')),body=score(lines.join(' '));
 const f=unique(fname),c=unique(context),b=unique(body);
 if((f&&c&&f!==c)||(fname.length>1&&!f)||(context.length>1&&!c))return {id:'',source:'Più cantieri citati: scegli quello corretto'};
 if(c||f)return {id:c||f,source:c?'Cantiere / destinazione nel documento':'Riferimento nel nome del file'};
 if(b)return {id:b,source:'Indirizzo o nome nel testo: verificare'};
 return {id:'',source:'Cantiere non riconosciuto'};
}
function tkExpenseCategory(lines,file){
 const text=tkExpenseName(file)+' '+lines.join(' ');
 const rules=[['Carburante',/\b(?:gasolio|diesel|carburante|benzina|rifornimento)\b/i],['Noleggi',/\b(?:noleggio|locazione\s+operativa|piattaforma\s+aerea|nolo)\b/i],['Subappalti',/\b(?:subappalto|subappaltatore|prestazione\s+d['’]opera|manodopera\s+esterna)\b/i],['Trasporti / pedaggi',/\b(?:pedaggio|trasporto\s+merci|autotrasporto|smaltimento)\b/i],['Materiali',/\b(?:materiali\s+edili|cemento|malta|intonaco|calcestruzzo|laterizi|trattamento\s+ferro|ferri|primer|vernici[ae]|rasante|guaina|fissativ[oi]|collante|rete|cartongesso|piastrelle|acciaio)\b/i]].filter(x=>x[1].test(text));
 return rules.length===1?rules[0][0]:'';
}
function tkExtractExpense(doc,all=sites){
 const lines=doc.lines.map(tkExpenseClean).filter(Boolean),kind=tkExpenseKind(lines,doc.file),dt=tkExpenseDates(lines,doc.file),amount=tkExpenseAmount(lines),supplier=tkExpenseSupplier(lines,kind.kind),site=tkExpenseSite(lines,doc.file,all);
 const warnings=[...(doc.warnings||[])];if(kind.credit)warnings.push('Nota di credito: non importabile come costo positivo.');if(kind.conflict)warnings.push('Tipologia discordante tra nome e intestazione.');if(dt.conflict)warnings.push('La data nel file non coincide con quella nel documento.');if(amount.review)warnings.push(amount.source+'.');
 const meta={site:site.source,date:dt.source,supplier:supplier.source,amount:amount.source};
 const number=tkExpenseNumber(lines,kind.kind);
 const objectLine=lines.slice(0,60).map(x=>x.match(/^(?:oggetto|descrizione\s+(?:fornitura|lavori|intervento)|causale)\s*:\s*(.{5,200})$/i)).find(Boolean);
 const base=tkExpenseName(doc.file),generic=/^(?:fattura|ordine|preventivo|ddt|bolla|scontrino|documento|scan|scansione|img|pdf|ricevuta)(?:[\s._/-]*[\dA-Z]{0,20})?$/i.test(base);
 const description=objectLine?objectLine[1].trim():generic?[kind.kind,number,supplier.value].filter(Boolean).join(' · ')||base:base;
 return {file:doc.file,hash:doc.hash,description,supplier:supplier.value,number,kind:kind.kind,status:tkExpenseState(kind.kind),category:tkExpenseCategory(lines,doc.file),date:dt.value,siteId:site.id,amount:amount.amount,meta,warnings,credit:!!kind.credit,lines,method:doc.method||'Testo PDF'};
}

let tkOcrScript=null;
function tkExpenseTimeout(p,ms,message,onTimeout=()=>{}){let timer;return Promise.race([Promise.resolve(p),new Promise((_,reject)=>{timer=setTimeout(()=>{onTimeout();reject(Error(message))},ms)})]).finally(()=>clearTimeout(timer))}
async function tkExpenseOCRWorker(progress){
 if(!window.Tesseract){
  if(!tkOcrScript)tkOcrScript=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';s.async=true;s.onload=()=>resolve();s.onerror=()=>{s.remove();reject(Error('Motore OCR non scaricabile'))};document.head.append(s)}).catch(e=>{tkOcrScript=null;throw e});
  await tkExpenseTimeout(tkOcrScript,30000,'Caricamento OCR non riuscito');
 }
 let timedOut=false;const creating=window.Tesseract.createWorker('ita+eng',1,{workerPath:'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1',logger:m=>{if(m.status==='recognizing text')progress(Math.max(0,Math.min(1,m.progress||0)))}});
 creating.then(w=>{if(timedOut)void w.terminate()}).catch(()=>{});
 return tkExpenseTimeout(creating,90000,'Avvio OCR oltre il tempo massimo',()=>{timedOut=true});
}
function tkExpenseOcrContext(){
 let worker=null,report=()=>{};
 return {async read(canvas,onProgress){
  report=onProgress||(()=>{});
  if(!worker)worker=await tkExpenseOCRWorker(p=>report(p));
  const active=worker;
  try{const r=await tkExpenseTimeout(active.recognize(canvas),90000,'Lettura OCR oltre il tempo massimo');return {lines:String(r.data?.text||'').split(/\r?\n/),confidence:Number(r.data?.confidence||0)}}
  catch(e){worker=null;await Promise.resolve(active.terminate()).catch(()=>{});throw e}
 },async close(){if(worker){const w=worker;worker=null;await Promise.resolve(w.terminate()).catch(()=>{})}}};
}
async function tkExpenseDigest(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('')}
function tkExpenseFileAllowed(f){return /\.(pdf|xml|png|jpe?g|webp)$/i.test(f?.name||'')||['application/pdf','application/xml','text/xml','image/jpeg','image/png','image/webp'].includes(f?.type)}
async function tkExpenseImageCanvas(file){
 let image,objectUrl;
 try{
  if(typeof createImageBitmap==='function'){try{image=await createImageBitmap(file)}catch(e){}}
  if(!image){objectUrl=URL.createObjectURL(file);image=await new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Immagine non leggibile'));im.src=objectUrl})}
  const w=image.width||image.naturalWidth,h=image.height||image.naturalHeight,scale=Math.min(1,2400/Math.max(w,h));if(!w||!h)throw Error('Immagine non leggibile');
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);return canvas;
 }finally{if(image?.close)image.close();if(objectUrl)URL.revokeObjectURL(objectUrl)}
}
function tkExpenseXML(bytes,file,hash,all=sites){
 const xmlText=new TextDecoder().decode(bytes);if(/<!DOCTYPE|<!ENTITY/i.test(xmlText))throw Error('XML con dichiarazioni non supportate');
 const doc=new DOMParser().parseFromString(xmlText,'application/xml'),find=(root,name)=>Array.from(root?.getElementsByTagName('*')||[]).filter(el=>el.localName===name),first=(r,n)=>find(r,n)[0],value=(r,n)=>tkExpenseClean(first(r,n)?.textContent);
 if(find(doc,'parsererror').length)throw Error('XML non valido');
 const bodies=find(doc,'FatturaElettronicaBody');if(bodies.length!==1)throw Error('Il file XML deve contenere una sola fattura elettronica');
 const b=bodies[0],gen=first(b,'DatiGeneraliDocumento'),typ=value(gen,'TipoDocumento'),ced=first(doc,'CedentePrestatore'),anag=first(ced,'Anagrafica');
 const credit=typ==='TD04'||typ==='TD08';if(!typ||!gen||!ced)throw Error('Formato fattura elettronica non riconosciuto');
 const currency=value(gen,'Divisa');if(currency&&currency!=='EUR')throw Error('Fattura in valuta diversa dall’euro: acquisizione automatica non supportata');
 const supplier=value(anag,'Denominazione')||[value(anag,'Nome'),value(anag,'Cognome')].filter(Boolean).join(' ');
 const tax=find(b,'DatiRiepilogo').map(x=>value(x,'ImponibileImporto')),parsed=tax.map(x=>/^-?\d+(?:\.\d+)?$/.test(x)?Number(x):NaN),amount=parsed.length&&parsed.every(Number.isFinite)&&parsed.reduce((a,n)=>a+n,0)>=0?cr(parsed.reduce((a,n)=>a+n,0)):null;
 const outgoing=/\bTEKNO\s+CONSULTING\b/i.test(supplier);const contentLines=[...find(b,'Descrizione').map(x=>tkExpenseClean(x.textContent)),...find(b,'Causale').map(x=>tkExpenseClean(x.textContent)),...find(b,'CodiceCommessaConvenzione').map(x=>tkExpenseClean(x.textContent)),...find(b,'IndirizzoResa').map(x=>tkExpenseClean(x.textContent))].filter(Boolean);
 const site=tkExpenseSite(contentLines,file,all),d=value(gen,'Data'),number=value(gen,'Numero'),description=contentLines.slice(0,2).join(' · ')||tkExpenseName(file);
 return {file,hash,supplier,number,kind:credit?'':'Fattura',status:credit?'':'consuntivo',category:tkExpenseCategory(contentLines,file),date:dateIndex(d)!==null?d:'',description,siteId:site.id,amount,credit,blocked:outgoing,method:'Fattura elettronica XML',lines:contentLines,meta:{site:site.source,date:'Data fattura XML',supplier:'Cedente / prestatore XML',amount:'Somma imponibili riepilogo IVA XML'},warnings:credit?['Nota di credito: non importabile come costo positivo.']:outgoing?['Fattura emessa da TEKNO: non registrabile come costo fornitore.']:[]};
}
async function tkReadExpenseFile(file,ocr,progress,all=sites){
 if(!tkExpenseFileAllowed(file)||!file.size||file.size>20*1024*1024)throw Error('Formato non supportato oppure file vuoto / oltre 20 MB');
 const bytes=await file.arrayBuffer(),hash=await tkExpenseDigest(bytes),warnings=[];
 if(/\.xml$/i.test(file.name)||['application/xml','text/xml'].includes(file.type))return tkExpenseXML(bytes,file.name,hash,all);
 if(/\.(png|jpe?g|webp)$/i.test(file.name)||file.type.startsWith('image/')){
  progress(.05,'Preparazione immagine · OCR italiano');
  const canvas=await tkExpenseImageCanvas(file);try{const result=await ocr.read(canvas,p=>progress(.1+.85*p,'Riconoscimento testo della foto'));if(result.confidence<65)warnings.push('Qualità OCR bassa: controlla attentamente importi, date e numero.');return tkExtractExpense({file:file.name,hash,lines:result.lines,method:'OCR immagine',warnings},all)}finally{canvas.width=0;canvas.height=0}
 }
 if(!pdfLibrary)pdfLibrary=import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs').then(lib=>{lib.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';return lib}).catch(e=>{pdfLibrary=null;throw e});
 const lib=await pdfLibrary,pdf=await lib.getDocument({data:new Uint8Array(bytes),isEvalSupported:false}).promise;let lines=[],scans=0,textPages=0,scanned=new Set();
 try{
  if(pdf.numPages>40)throw Error('PDF oltre 40 pagine: suddividilo');
  for(let i=1;i<=pdf.numPages;i++){
   progress((i-1)/pdf.numPages,'Pagina '+i+' / '+pdf.numPages+' · lettura testo');
   const p=await pdf.getPage(i),vp=p.getViewport({scale:1}),tc=await p.getTextContent();
   const items=tc.items.filter(x=>typeof x.str==='string'&&x.str.trim()).map(x=>{const pt=vp.convertToViewportPoint(x.transform[4],x.transform[5]);return {x:pt[0],y:pt[1],str:x.str.trim()}});
   const pageLines=pdfRows({width:vp.width,items}).map(x=>x.text),text=pageLines.join(' ');
   if(text.replace(/\s/g,'').length>=130&&text.split(/\s+/).length>=23){lines.push(...pageLines);textPages++;continue}
   if(scans>=15){lines.push(...pageLines);warnings.push('Limite OCR di 15 pagine raggiunto: alcune pagine potrebbero non essere lette.');continue}
   scans++;scanned.add(i);const scale=Math.min(2.6,2300/Math.max(vp.width,vp.height)),view=p.getViewport({scale}),canvas=document.createElement('canvas');canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);
   try{
    await p.render({canvasContext:canvas.getContext('2d'),viewport:view}).promise;
    const r=await ocr.read(canvas,v=>progress((i-1+.95*v)/pdf.numPages,'Pagina '+i+' / '+pdf.numPages+' · OCR scansione'));
    if(r.confidence<65)warnings.push('Pagina '+i+': OCR poco nitido, verifica i dati.');
    const recognized=r.lines.join(' ').trim();lines.push(...(recognized.length>text.length||!pageLines.length?r.lines:pageLines));
   }catch(e){lines.push(...pageLines);warnings.push('Pagina '+i+': OCR non riuscito ('+e.message+').')}
   finally{canvas.width=0;canvas.height=0;p.cleanup()}
  }
  if(!lines.some(x=>x.trim()))warnings.push('Non è stato riconosciuto testo leggibile.');
  let data=tkExtractExpense({file:file.name,hash,lines,method:scans?(textPages?'PDF misto · testo e OCR':'OCR PDF'):'Testo PDF',warnings},all);
  // If key fields are missing, try OCR on the first and last text pages as a second reading.
  const missing=['supplier','date','kind','amount','number'].filter(k=>data[k]===null||data[k]==='').length;
  if(!data.credit&&missing>=2&&textPages&&scans<15){
   const extra=[];let qualityWarning=false;
   for(const i of [...new Set([1,pdf.numPages])].filter(i=>!scanned.has(i)).slice(0,2)){
    progress(.96,'Verifica mirata OCR · pagina '+i+' / '+pdf.numPages);
    const p=await pdf.getPage(i),vp=p.getViewport({scale:1}),view=p.getViewport({scale:Math.min(2.6,2300/Math.max(vp.width,vp.height))}),canvas=document.createElement('canvas');canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);
    try{await p.render({canvasContext:canvas.getContext('2d'),viewport:view}).promise;const r=await ocr.read(canvas,()=>{});extra.push(...r.lines);if(r.confidence<65)qualityWarning=true}
    catch(e){data.warnings.push('Verifica OCR mirata non riuscita: '+e.message)}
    finally{canvas.width=0;canvas.height=0;p.cleanup()}
   }
   if(extra.some(x=>x.trim())){
    const alternate=tkExtractExpense({file:file.name,hash,lines:extra,method:'OCR mirato',warnings:[]},all);
    if(alternate.credit){data.credit=true;data.warnings.push('OCR: rilevata una possibile nota di credito; non importabile come costo positivo.')}
    for(const k of ['supplier','date','kind','number','amount','siteId','category']){
     const primary=data[k],secondary=alternate[k];if(secondary===null||secondary==='')continue;
     if(primary===null||primary===''){data[k]=secondary;const mk=k==='siteId'?'site':k;if(alternate.meta?.[mk])data.meta[mk]='OCR mirato · '+alternate.meta[mk]}
     else if((k==='amount'&&Math.abs(Number(primary)-Number(secondary))>.01)||(['date','kind','number','siteId'].includes(k)&&ckey(primary)!==ckey(secondary))){data[k]=k==='amount'?null:'';data.warnings.push('Lettura testo e OCR discordanti per '+({amount:'imponibile',date:'data',kind:'tipologia',number:'numero documento',siteId:'cantiere'}[k]||k)+': verificare.')}
    }
    data.status=tkExpenseState(data.kind);data.method='Testo PDF + OCR mirato';data.lines=[...data.lines,'--- OCR di verifica ---',...extra];if(qualityWarning)data.warnings.push('OCR mirato poco nitido: controlla attentamente i valori.');
   }
  }
  return data;
 }finally{await pdf.destroy()}
}

let tkExpenseIntake={mode:'select',items:[],errors:[],percent:0,message:'',result:null,siteId:''};
function resetCostExpenseIntake(){tkExpenseIntake={mode:'select',items:[],errors:[],percent:0,message:'',result:null,siteId:''}}
function tkExpenseDuplicate(rows,e,d){
 for(const s of rows)for(const [date,dd] of Object.entries(costData(s).days))for(const old of dd.expenses||[]){
  if(e.hash&&e.hash===old.hash)return s.name+' · '+day(date)+' (stesso file)';
  if(e.number&&e.supplier&&old.number&&old.supplier&&e.kind===old.kind&&date.slice(0,4)===d.slice(0,4)&&ckey(e.supplier)===ckey(old.supplier)&&ckey(e.number)===ckey(old.number))return s.name+' · '+day(date)+' (stesso fornitore e numero)';
 }
 return '';
}
function tkExpenseApplyBatch(rows,plans,by){
 if(!Array.isArray(plans)||!plans.length||plans.length>12)throw Error('Acquisizione non valida: massimo 12 documenti');
 const changed=new Set();
 for(const p of plans){
  const s=rows.get(p.id),e=p.expense,d=cdate(p.day);if(!s||!e)throw Error('Cantiere o documento non disponibile');
  if(!TK_EXPENSE_KINDS.includes(e.kind)||!TK_EXPENSE_CATEGORIES.includes(e.category))throw Error('Tipologia o categoria non valida');
  if(e.kind!=='Spesa manuale'&&e.status!==tkExpenseState(e.kind))throw Error('Lo stato non corrisponde al tipo di documento');
  if(e.kind!=='Spesa manuale'&&!cstr(e.supplier))throw Error('Fornitore obbligatorio per '+e.description);
  if(e.kind==='Fattura'&&!cstr(e.number))throw Error('Numero fattura obbligatorio');
  const duplicate=tkExpenseDuplicate([...rows.values()],e,d);if(duplicate)throw Error('Documento già presente: '+e.description+' · '+duplicate);
  costApply(s,{type:'costExpense',day:d,expense:e},by);changed.add(p.id);
 }
 return [...changed].map(id=>rows.get(id));
}
function tkExpenseInput(i,field,label,type='text',extra=''){
 const a=tkExpenseIntake.items[i],empty=a[field]===null||a[field]===undefined||a[field]==='',missing=['date','description','siteId','supplier','number','kind','category','amount'].includes(field)&&empty;
 return '<div class="tk-expense-field'+(missing?' tk-expense-missing':'')+'"><label for="exp'+i+'-'+field+'">'+E(label)+(missing?' · da verificare':'')+'</label><input id="exp'+i+'-'+field+'" type="'+type+'" value="'+E(a[field]??'')+'" oninput="tkExpenseField('+i+',\''+field+'\',this.value)" '+extra+'></div>';
}
function tkExpenseSelect(i,field,label,options,required=true){
 const a=tkExpenseIntake.items[i],v=a[field]||'',missing=!v&&required;
 return '<div class="tk-expense-field'+(missing?' tk-expense-missing':'')+'"><label for="exp'+i+'-'+field+'">'+E(label)+(missing?' · da verificare':'')+'</label><select id="exp'+i+'-'+field+'" '+(required?'required ':'')+'onchange="tkExpenseField('+i+',\''+field+'\',this.value)"><option value="">'+(required?'Seleziona':'Nessuno')+'</option>'+options.map(([k,t])=>'<option value="'+E(k)+'" '+(k===v?'selected':'')+'>'+E(t)+'</option>').join('')+'</select></div>';
}
function tkExpenseField(i,field,value){
 if(costBusy||!tkExpenseIntake.items[i])return;const a=tkExpenseIntake.items[i];a[field]=value;
 if(field==='kind'){a.status=tkExpenseState(value);if(value!=='Bolla / DDT'&&a.zeroDDT){a.amount='';a.zeroDDT=false}renderCostExpenseHub()}
 else if(field==='siteId'){a.replaces='';renderCostExpenseHub()}
 else if(field==='amount')a.zeroDDT=false;
 if(field!=='kind'&&field!=='siteId'){const el=$('exp'+i+'-'+field);if(el){const f=el.closest('.tk-expense-field');if(f&&String(value).trim()){f.classList.remove('tk-expense-missing');const label=f.querySelector('label');if(label)label.textContent=label.textContent.replace(' · da verificare','')}}}
}
function tkExpenseToggle(i,enabled){const a=tkExpenseIntake.items[i];if(!a||costBusy||a.credit||a.blocked)return;a.selected=enabled;renderCostExpenseHub()}
function tkExpenseZero(i){const a=tkExpenseIntake.items[i];if(!a||a.kind!=='Bolla / DDT'||costBusy)return;a.amount=0;a.zeroDDT=true;renderCostExpenseHub()}
function tkExpenseManual(){
 if(costBusy)return;const p=tkExpenseIntake;if(p.items.length>=12)return toast('Massimo 12 documenti per acquisizione');
 p.mode='review';p.items.push({id:uid(),selected:true,manual:true,method:'Inserimento manuale',file:'',hash:'',siteId:p.siteId||'',kind:'Spesa manuale',status:'consuntivo',date:'',description:'',supplier:'',number:'',category:'',amount:'',replaces:'',warnings:[],meta:{},lines:[]});renderCostExpenseHub();
}
function tkExpenseRestart(){if(costBusy)return;resetCostExpenseIntake();renderCostExpenseHub()}
function openCostExpenseHub(){if(!requireEditor()||costBusy||costLookupBusy)return;resetCostExpenseIntake();active=null;currentView='costExpense';nav('');renderCostExpenseHub()}
function tkExpenseProgress(percent,message){
 const p=tkExpenseIntake;p.percent=Math.max(p.percent,Math.min(99,Math.round(percent)));p.message=message;
 if(currentView!=='costExpense')return;
 const pct=$('tkExpensePct'),bar=$('tkExpenseBar'),msg=$('tkExpenseMessage');if(pct)pct.textContent=p.percent+'%';if(bar){bar.style.width=p.percent+'%';bar.parentElement.setAttribute('aria-valuenow',p.percent)}if(msg)msg.textContent=message;
}
function tkExpenseProgressHTML(){
 const p=tkExpenseIntake,saving=p.mode==='saving';
 return '<section class="panel tk-intake-process" aria-busy="true"><div class="tk-intake-cinema" aria-hidden="true"><div class="tk-intake-halo"></div><div class="tk-intake-orbit tk-intake-orbit-a"></div><div class="tk-intake-orbit tk-intake-orbit-b"></div><div class="tk-intake-core"><span class="tk-intake-paper"></span><span class="tk-intake-scan"></span></div><i class="tk-intake-dot a"></i><i class="tk-intake-dot b"></i><i class="tk-intake-dot c"></i></div><div class="tk-intake-progress-content"><div class="tk-intake-status"><span>'+(saving?'Salvataggio':'Acquisizione automatica')+'</span><strong id="tkExpensePct">'+p.percent+'%</strong></div><h2>'+(saving?'Imputazione ai cantieri':'Lettura e riconoscimento documenti')+'</h2><p id="tkExpenseMessage" role="status" aria-live="polite">'+E(p.message)+'</p><div class="tk-intake-progressbar" role="progressbar" aria-label="Avanzamento documento" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+p.percent+'"><span id="tkExpenseBar" style="width:'+p.percent+'%"></span></div><div class="tk-intake-steps">'+[['Caricamento','PDF, XML e immagini'],['Riconoscimento','Testo e OCR, dati contabili e cantiere'],['Controllo','Verifica dei suggerimenti'],['Salvataggio','Registrazione nei centri costi']].map(([a,b],i)=>'<div data-state="'+(saving?(i===3?'active':'done'):(i===0?'done':i===1?'active':'waiting'))+'"><span class="tk-intake-step-icon">'+(saving?(i===3?'•':'✓'):i===0?'✓':i===1?'•':'·')+'</span><div><strong>'+a+'</strong><small>'+b+'</small></div></div>').join('')+'</div><p class="tk-intake-note">Mantieni aperta questa pagina.</p></div></section>';
}
function tkExpenseCard(a,i){
 const statusNames={consuntivo:'Costo effettivo',impegno:'Impegno / ordine',preventivo:'Preventivo'};
 const site=sites.find(s=>s.id===a.siteId),commitments=site?Object.entries(costData(site).days).flatMap(([d,dd])=>(dd.expenses||[]).filter(e=>e.status!=='consuntivo'&&e.id).map(e=>[e.id,day(d)+' · '+e.description+' · '+money(e.amount)])):[];
 const meta=[a.meta?.site,a.meta?.date,a.meta?.supplier,a.meta?.amount].filter(Boolean),missing=['siteId','date','description','kind','category','amount'].filter(k=>a[k]===null||a[k]===undefined||a[k]==='').length;
 const duplicate=tkExpenseDuplicate(sites,a,a.date||'');
 const messages=[...(a.warnings||[])];if(duplicate)messages.push('Possibile duplicato: '+duplicate);if(!a.number&&a.kind!=='Spesa manuale')messages.push('Numero documento non riconosciuto.');if(!a.supplier&&a.kind!=='Spesa manuale')messages.push('Fornitore non riconosciuto.');
 const header='<div class="tk-expense-card-head"><span class="tk-intake-file-badge">'+(a.manual?'＋':/\.xml$/i.test(a.file)?'XML':/\.(png|jpe?g|webp)$/i.test(a.file)?'IMG':'PDF')+'</span><div><h3>'+E(a.file||'Spesa manuale')+'</h3><p class="muted">'+E(a.method||'Dati manuali')+' · '+((a.credit||a.blocked)?'Non importabile':duplicate?'Possibile duplicato':missing?'Dati da completare':'Dati suggeriti da verificare')+'</p></div><label class="tk-expense-check"><input type="checkbox" '+(a.selected?'checked ':'')+((a.credit||a.blocked)?'disabled ':'')+'onchange="tkExpenseToggle('+i+',this.checked)"> Includi</label></div>';
 if(a.credit||a.blocked)return '<article class="panel tk-expense-card">'+header+costIntakeErrors(messages)+'</article>';
 if(!a.selected)return '<article class="panel tk-expense-card excluded">'+header+costIntakeErrors(messages)+'</article>';
 const kindOpts=TK_EXPENSE_KINDS.map(k=>[k,k]),statusOptions=[['consuntivo','Costo effettivo'],['impegno','Impegno / ordine'],['preventivo','Preventivo']];
 return '<article class="panel tk-expense-card">'+header+costIntakeErrors(messages)+'<div class="fields">'+tkExpenseSelect(i,'siteId','Cantiere',sites.map(s=>[s.id,s.name]))+tkExpenseInput(i,'date','Data documento','date','required')+tkExpenseSelect(i,'kind','Tipologia',kindOpts)+tkExpenseInput(i,'supplier','Fornitore','text',a.kind==='Spesa manuale'?'maxlength="150"':'required maxlength="150"')+tkExpenseInput(i,'number','Numero documento','text',a.kind==='Fattura'?'required maxlength="100"':'maxlength="100"')+tkExpenseSelect(i,'category','Categoria',TK_EXPENSE_CATEGORIES.map(k=>[k,k]))+tkExpenseInput(i,'description','Descrizione','text','required maxlength="500"')+tkExpenseInput(i,'amount','Imponibile IVA esclusa (€)','number','required min="0" max="100000000" step=".01"')+(a.kind==='Spesa manuale'?tkExpenseSelect(i,'status','Stato',statusOptions):'<div><label>Stato</label><div class="tk-expense-state">'+E(statusNames[a.status]||'Seleziona tipologia')+'</div></div>')+'</div>'+(a.kind==='Bolla / DDT'?'<div class="tk-expense-ddt"><span>Una bolla senza prezzi può essere registrata come documento non valorizzato (zero euro).</span><button type="button" class="small" onclick="tkExpenseZero('+i+')">DDT senza prezzi · 0 €</button>'+(a.zeroDDT?'<strong>Importo non valorizzato confermato</strong>':'')+'</div>':'')+(commitments.length?'<div class="tk-expense-link">'+tkExpenseSelect(i,'replaces','Sostituisci preventivo / impegno già registrato',commitments,false)+'<p class="muted">Collega solo se riguarda la stessa fornitura: il precedente impegno sarà sostituito.</p></div>':'')+(meta.length?'<p class="tk-expense-sources">'+E(meta.join(' · '))+'</p>':'')+(a.lines?.length?'<details class="tk-expense-text"><summary>Testo riconosciuto</summary><pre>'+E(a.lines.join('\n').slice(0,7000))+'</pre></details>':'')+'</article>';
}
function renderCostExpenseHub(){
 if(currentView!=='costExpense')return;const p=tkExpenseIntake,header=title('Documenti, materiali e spese','Acquisisci, controlla e imputa ai cantieri','<button onclick="openCostHub()" '+(costBusy?'disabled':'')+'>← Acquisizione</button>');
 if(p.mode==='reading'||p.mode==='saving'){app.innerHTML=header+tkExpenseProgressHTML();return}
 if(p.mode==='result'&&p.result){const r=p.result;app.innerHTML=header+'<section class="panel tk-intake-result"><div class="tk-intake-complete">✓</div><h2>Documenti acquisiti</h2><p>'+r.count+' documenti · '+r.sites+' cantieri · '+(costDemo?'Salvati in modalità prova':'Registrati in Firebase')+'</p><div class="tk-intake-stats"><div><small>Costi effettivi (IVA esclusa)</small><strong>'+money(r.consuntivo)+'</strong></div><div><small>Impegni / ordini</small><strong>'+money(r.impegno)+'</strong></div><div><small>Preventivi</small><strong>'+money(r.preventivo)+'</strong></div></div><p class="tk-intake-note">Sono stati salvati i dati verificati e il riferimento del file, non il documento originale.</p><div class="toolbar tk-intake-actions"><button class="primary" onclick="openCostHub()">Vai ai centri costi</button><button onclick="tkExpenseRestart()">Carica altri documenti</button></div></section>';return}
 if(p.mode==='review'){
  const count=p.items.filter(x=>x.selected&&!x.credit&&!x.blocked).length;
  app.innerHTML=header+'<section class="panel tk-intake-review"><h2>Controllo dei documenti</h2><p>Verifica i campi suggeriti e completa quelli mancanti. Puoi escludere un documento con la casella Includi. Nulla viene registrato prima della conferma.</p><div class="toolbar"><label class="tk-expense-add">＋ Aggiungi documenti<input type="file" accept=".pdf,.xml,.png,.jpg,.jpeg,.webp" multiple onchange="costLoadHubDoc(this.files)"></label><button type="button" onclick="tkExpenseManual()">Inserimento manuale</button></div>'+costIntakeErrors(p.errors)+'</section><form id="tkExpenseReviewForm" onsubmit="costCommitHubDoc(event)" novalidate>'+p.items.map(tkExpenseCard).join('')+'<section class="panel tk-expense-confirm"><div><strong>'+count+' documenti selezionati</strong><p class="muted">Fatture e scontrini nei costi effettivi; ordini e DDT negli impegni; preventivi separati.</p></div><button class="primary" type="submit" '+(!count?'disabled':'')+'>Conferma e salva '+count+' documenti</button></section></form>';return
 }
 app.innerHTML=header+'<section class="panel tk-intake-select"><div class="tk-intake-heading"><h2>Carica fatture, bolle, ordini e preventivi</h2><p>Leggiamo automaticamente i dati dei documenti e suggeriamo il cantiere. Sono supportati anche PDF scansionati, immagini e fatture elettroniche XML.</p></div>'+costDropHTML('document')+'<p class="muted">Fino a 12 file per acquisizione · massimo 20 MB ciascuno. I documenti e le scansioni sono elaborati nel browser; il file originale non viene archiviato.</p>'+costIntakeErrors(p.errors)+'<div class="toolbar"><button onclick="tkExpenseManual()">Inserimento manuale</button></div></section>';
}
async function costLoadHubDoc(input,siteId=''){
 if(!requireEditor()||costBusy||costLookupBusy||!input)return;
 const list=typeof input.length==='number'&&!('name' in input)?Array.from(input):[input];if(!list.length)return;
 const existing=currentView==='costExpense'&&tkExpenseIntake.mode==='review',origin=siteId||(currentView==='cost'?active?.id||'':'');
 if(!existing){resetCostExpenseIntake();tkExpenseIntake.siteId=origin}
 const p=tkExpenseIntake,g=cloudGeneration,simulation=costDemo,valid=()=>g===cloudGeneration&&simulation===costDemo&&p===tkExpenseIntake&&canEdit();
 if(p.items.length+list.length>12){p.errors=['Massimo 12 documenti per acquisizione. Seleziona un gruppo più piccolo.'];if(!existing)p.mode='select';active=null;currentView='costExpense';nav('');renderCostExpenseHub();return}
 active=null;currentView='costExpense';nav('');p.mode='reading';p.errors=[];p.percent=0;p.message='Preparazione documenti…';costBusy=true;renderCostExpenseHub();cloudStatus('Lettura documenti di spesa…');
 const ocr=tkExpenseOcrContext();
 try{
  for(let i=0;i<list.length;i++){
   if(!valid())return;const f=list[i],progress=(v,msg)=>{if(valid())tkExpenseProgress((i+Math.max(0,Math.min(1,v)))/list.length*95,(i+1)+' / '+list.length+' · '+f.name+' · '+msg)};
   progress(0,'Lettura in corso');
   if(!tkExpenseFileAllowed(f)||!f.size||f.size>20*1024*1024){p.errors.push(f.name+': formato non supportato oppure file vuoto / oltre 20 MB.');continue}
   let a;
   try{a=await tkReadExpenseFile(f,ocr,progress,sites)}catch(e){if(!valid())return;let hash='';try{hash=await tkExpenseDigest(await f.arrayBuffer())}catch{};a={file:f.name,hash,description:tkExpenseName(f.name),siteId:'',date:'',supplier:'',number:'',kind:'',status:'',category:'',amount:null,method:'Lettura non riuscita',meta:{},lines:[],blocked:/\.xml$/i.test(f.name),credit:tkExpenseKind([],f.name).credit,warnings:[e.message+' · '+(/\.xml$/i.test(f.name)?'Correggi il file XML o caricalo come PDF.':'Completa manualmente i dati oppure escludi il file.')]};p.errors.push(f.name+': '+e.message)}
   if(!valid())return;
   if(p.siteId){if(a.siteId&&a.siteId!==p.siteId){a.warnings.push('Il documento indica un altro cantiere rispetto a quello aperto: verifica la destinazione.');a.siteId=''}else if(!a.siteId&&!/Più cantieri/.test(a.meta?.site||'')){a.siteId=p.siteId;a.meta.site='Cantiere dal quale hai aperto l’acquisizione'}}
   const duplicate=tkExpenseDuplicate(sites,a,a.date||'')||p.items.some(x=>x.hash&&a.hash===x.hash);
   if(duplicate)a.warnings.push('File o documento già presente: non selezionato automaticamente.');
   p.items.push({...a,id:uid(),selected:!a.credit&&!a.blocked&&!duplicate,replaces:''});progress(1,'Lettura completata');
  }
 }finally{
  await ocr.close();
  if(valid()){p.mode=p.items.length?'review':'select';costBusy=false;p.percent=100;cloudStatus('Firebase · '+(cloudCached?'dati in cache':'connesso'));renderCostExpenseHub()}
 }
}
async function costCommitHubDoc(e){
 e.preventDefault();if(!requireEditor()||pendingWrites||costBusy||costLookupBusy)return;
 const p=tkExpenseIntake,g=cloudGeneration,simulation=costDemo,valid=()=>g===cloudGeneration&&simulation===costDemo&&p===tkExpenseIntake&&canEdit();
 const selected=p.items.filter(x=>x.selected&&!x.credit&&!x.blocked);if(!selected.length)return toast('Seleziona almeno un documento');
 let plans;try{plans=selected.map(a=>{
   const name=a.file||a.description||'Documento';if(!sites.some(s=>s.id===a.siteId))throw Error(name+': seleziona il cantiere');
   const d=cdate(a.date);if(!a.description?.trim()||!TK_EXPENSE_KINDS.includes(a.kind)||!TK_EXPENSE_CATEGORIES.includes(a.category)||!['consuntivo','impegno','preventivo'].includes(a.status))throw Error(name+': completa descrizione, tipologia, categoria e stato');
   if(a.kind!=='Spesa manuale'&&!String(a.supplier||'').trim())throw Error(name+': inserisci il fornitore');
   if(a.kind==='Fattura'&&!String(a.number||'').trim())throw Error(name+': inserisci il numero fattura');
   if(a.amount===null||a.amount===undefined||String(a.amount).trim()==='')throw Error(name+': inserisci l’imponibile IVA esclusa');
   const amount=Number(a.amount);cnum(amount);if(amount===0&&a.kind!=='Bolla / DDT'&&a.kind!=='Spesa manuale')throw Error(name+': verifica l’imponibile pari a zero');
   return {id:a.siteId,day:d,expense:{id:a.id,description:a.description,supplier:a.supplier||'',number:a.number||'',kind:a.kind,category:a.category,status:a.status,amount:cr(amount),file:a.file||'',hash:a.hash||'',replaces:a.replaces||''}};
  });
  // Run the same validation on copies before any write.
  tkExpenseApplyBatch(new Map(sites.map(s=>[s.id,normalizeSite(sanitize(s))])),plans,'VALIDAZIONE');
 }catch(err){p.errors=[err.message];renderCostExpenseHub();return toast(err.message)}
 p.mode='saving';p.percent=85;p.message='Controllo duplicati e salvataggio dei documenti…';costBusy=true;pendingWrites++;renderCostExpenseHub();cloudStatus('Registrazione documenti…');
 try{
  const updated=await window.TKCloud.importCostExpenses(plans,sites.map(s=>s.id));if(!valid())return;
  for(const s of updated){const i=cloudRows.findIndex(x=>x.id===s.id);if(i>=0)cloudRows[i]=normalizeSite(s);else cloudRows.push(normalizeSite(s))}
  sites=cloudRows.map(s=>normalizeSite(sanitize(s)));refreshNeeded=true;
  const r={count:plans.length,sites:new Set(plans.map(x=>x.id)).size,consuntivo:0,impegno:0,preventivo:0};for(const x of plans)r[x.expense.status]+=x.expense.amount;
  p.result=r;p.mode='result';p.percent=100;p.items=[];p.errors=[];toast('Documenti registrati correttamente');
 }catch(err){if(valid()){p.mode='review';p.errors=['Acquisizione non eseguita: '+err.message];toast('Nessun documento salvato')}}
 finally{if(valid()){costBusy=false;pendingWrites--;cloudStatus('Firebase · '+(cloudCached?'dati in cache':'connesso'));renderCostExpenseHub();refreshCloudView(true)}}
}
