/* TEKNO Smart Cantieri V3.0 - Centro costi e andamento. */
const TK_DEPOT='Strada Cassia Nord km 88.100, Viterbo, Italia';
let costDate='',costPrograms=[],costAliases={},costDoc=null,costBusy=false,pdfLibrary=null;
function resetCostSession(){costIntake=costNewIntake();costFuelRequests.clear();costDate='';costPrograms=[];costAliases={};costDoc=null;costBusy=false;costHubDoc=null;costConfirmPast=false;costLookupBusy=false;costFuelCache.clear();costRouteCache.clear();costGeoCache.clear();costFleet.clear();costFleetLoaded=false;costHubDocSite='';costSharedConfig=null;costRouteIssues.clear()}
function cstr(v,max=300){return String(v??'').trim().slice(0,max)}
function cnum(v,min=0,max=100000000){if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw Error('Valore numerico non valido');return v}
function cr(v){return Math.round((v+Number.EPSILON)*100)/100}
function cdate(d,actual=false){if(dateIndex(d)===null)throw Error('Data non valida');if(actual&&d>romeDate())throw Error('Una giornata futura può essere solo previsionale');return d}
function cplate(v){return (String(v||'').toUpperCase().match(/\b[A-Z]{2}\s*\d{3}\s*[A-Z]{2}\b/)||[''])[0].replace(/\s/g,'')}
function ckey(v){return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim()}
function costDataOriginal(s){
 const a=s.costLedger||{},v=a.settings||{},valid=(n,min,max,def)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max?n:def;
 return {settings:{address:cstr(v.address),km:valid(v.km,0,5000,null),rate:valid(v.rate,0,1000,30),price:valid(v.price,0,10,1.7),cons:valid(v.cons,0,100,10)},days:a.days&&typeof a.days==='object'&&!Array.isArray(a.days)?{...a.days}:{}}
}
function costDay(s,d){return costData(s).days[d]||{assignments:[],expenses:[]}}
function costFuelRowsOriginal(s,d){
 const v=costData(s).settings,rows=costDay(s,d).assignments||[],map=new Map();
 for(const x of rows){if(!x.plate)continue;const old=map.get(x.plate);map.set(x.plate,{plate:x.plate,vehicle:x.vehicle,review:!!x.review||!!old?.review,shareCount:Math.max(x.shareCount||0,old?.shareCount||0)||null,weekly:!!x.weekly||!!old?.weekly})}
 return [...map.values()].map(x=>({...x,km:x.review||v.km===null?null:v.km*(x.weekly?([1,5].includes(new Date(d+'T00:00:00Z').getUTCDay())?1:0):2),cons:v.cons,price:v.price}));
}
function costTotalsOriginal(s,d){
 const x=costDay(s,d),v=costData(s).settings,rows=x.assignments||[],expenses=x.expenses||[],hours=rows.reduce((z,a)=>z+a.hours,0),plannedLabor=cr(hours*v.rate);
 const labor=x.labor?cr((x.labor.hours.reduce((z,h)=>z+h,0)+x.labor.extraHours)*x.labor.rate):0;
 const fr=costFuelRows(s,d),plannedFuel=cr(fr.reduce((z,a)=>z+(a.km===null?0:a.km*a.cons*a.price/100),0)),model=x.fuel?cr(x.fuel.rows.reduce((z,a)=>z+a.km*a.cons*a.price/100,0)):0;
 const actualFuel=expenses.filter(e=>e.status==='consuntivo'&&e.category==='Carburante'),fuel=actualFuel.length?cr(actualFuel.reduce((z,e)=>z+e.amount,0)):model;
 const other=cr(expenses.filter(e=>e.status==='consuntivo'&&e.category!=='Carburante').reduce((z,e)=>z+e.amount,0)),committed=cr(expenses.filter(e=>e.status==='impegno').reduce((z,e)=>z+e.amount,0)),quotes=cr(expenses.filter(e=>e.status==='preventivo').reduce((z,e)=>z+e.amount,0));
 return {hours,people:rows.length,labor,fuel,other,model,total:cr(labor+fuel+other),committed,quotes,plannedLabor,plannedFuel,pendingLabor:x.labor?0:plannedLabor,pendingFuel:x.fuel||actualFuel.length?0:plannedFuel,unknown:fr.filter(a=>a.km===null).length,noPlate:rows.filter(a=>!a.plate).length};
}
function costBreakdownHTML(sum){
 const combined=sum.total+sum.pendingLabor+sum.pendingFuel;
 return '<div class="panel cost-split-panel"><div class="row"><div><h2>Ripartizione costi</h2><p class="muted">Registrati e importi da programma separati; totale indicativo '+money(combined)+'.</p></div></div><div class="cost-breakdown">'+[['Manodopera',sum.labor,sum.pendingLabor,'#2588d9'],['Carburante',sum.fuel,sum.pendingFuel,'#ed9a32'],['Altre spese effettive',sum.other,0,'#1c9a73']].map(([n,a,p,c])=>'<div class="cost-split-card"><div class="row"><strong>'+n+'</strong><b>'+money(a+p)+'</b></div><div class="cost-bar"><span style="display:inline-block;width:'+(combined?a/combined*100:0)+'%;background:'+c+'"></span><span style="display:inline-block;width:'+(combined?p/combined*100:0)+'%;background:repeating-linear-gradient(45deg,'+c+'66,'+c+'66 4px,'+c+'33 4px,'+c+'33 8px)"></span></div><small>'+money(a)+' registrati'+(p?' · '+money(p)+' da confermare':'')+'</small></div>').join('')+'</div></div>';
}
function costSummary(s){const out={labor:0,fuel:0,other:0,total:0,committed:0,quotes:0,pendingLabor:0,pendingFuel:0};for(const d of Object.keys(costData(s).days)){const t=costTotals(s,d);for(const k in out)out[k]+=t[k]}for(const k in out)out[k]=cr(out[k]);return out}
function costApplyOriginal(s,op,by){
 const data=costData(s),at=new Date().toISOString();
 if(op.type==='costSettings'){
  const v=op.value;data.settings={address:cstr(v.address),km:v.km===null?null:cnum(v.km,0,5000),rate:cnum(v.rate,0,1000),price:cnum(v.price,0,10),cons:cnum(v.cons,0,100)};
 }else{
  const d=cdate(op.day),old=data.days[d]||{assignments:[],expenses:[]},x={...old,assignments:old.assignments||[],expenses:old.expenses||[]};
  if(op.type==='costProgram'){
   if(x.program||x.labor||x.fuel)throw Error('Programma o consuntivo già presente: '+d+' / '+s.name);
   if(!Array.isArray(op.assignments)||!op.assignments.length||op.assignments.length>200)throw Error('Assegnazioni non valide');
   x.assignments=op.assignments.map(a=>({name:cstr(a.name,100),hours:cnum(a.hours,0,24),vehicle:cstr(a.vehicle,100),plate:cplate(a.plate),review:!!a.review,shareCount:Number.isInteger(a.shareCount)&&a.shareCount>=1&&a.shareCount<=400?a.shareCount:null,weekly:!!a.weekly,shared:!!a.shared,sourceSite:cstr(a.sourceSite,150)}));
   if(x.assignments.some(a=>!a.name))throw Error('Dipendente mancante');x.program={file:cstr(op.file,250),hash:cstr(op.hash,128),at,by};
  }else if(op.type==='costLabor'){
   cdate(d,true);if(!Array.isArray(op.hours)||op.hours.length!==x.assignments.length)throw Error('Il programma è cambiato: riapri la scheda');
   x.labor={hours:op.hours.map(h=>cnum(h,0,24)),extraHours:cnum(op.extraHours,0,2400),extraPeople:cnum(op.extraPeople,0,100),rate:cnum(op.rate,0,1000),at,by};
  }else if(op.type==='costFuel'){
   cdate(d,true);if(!Array.isArray(op.rows)||op.rows.length>100)throw Error('Elenco mezzi non valido');const seen=new Set();
   x.fuel={rows:op.rows.map(a=>{const plate=cplate(a.plate);if(!plate||seen.has(plate))throw Error('Targa non valida o duplicata');seen.add(plate);return {plate,vehicle:cstr(a.vehicle,100),km:cnum(a.km,0,10000),cons:cnum(a.cons,0,100),price:cnum(a.price,0,10)}}),at,by};
  }else if(op.type==='costExpense'){
   const e=op.expense;if(!['preventivo','impegno','consuntivo'].includes(e.status))throw Error('Stato non valido');if(e.status==='consuntivo')cdate(d,true);
   const v={id:cstr(e.id,100),description:cstr(e.description,500),supplier:cstr(e.supplier,150),number:cstr(e.number,100),kind:cstr(e.kind,60),category:cstr(e.category,80)||'Altro',status:e.status,amount:cr(cnum(e.amount)),file:cstr(e.file,250),hash:cstr(e.hash,128),at,by};
   if(!v.id||!v.description)throw Error('Descrizione obbligatoria');if(v.kind==='Preventivo'&&v.status==='consuntivo')throw Error('Un preventivo non è un costo effettivo');
   let replacement=false;
   for(const [date,dd] of Object.entries(data.days))for(const old of dd.expenses||[]){
    if(old.id===e.replaces){if(old.status==='consuntivo')throw Error('Non si può sostituire un consuntivo');replacement=true;continue}
    if(old.id===v.id||v.hash&&v.hash===old.hash||v.number&&v.supplier&&ckey(v.number)===ckey(old.number)&&ckey(v.supplier)===ckey(old.supplier)&&v.kind===old.kind)throw Error('Documento già registrato ('+date+')');
   }
   if(e.replaces){if(!replacement)throw Error('Documento da sostituire non trovato');for(const [date,dd] of Object.entries(data.days)){if(date===d)x.expenses=x.expenses.filter(a=>a.id!==e.replaces);else data.days[date]={...dd,expenses:(dd.expenses||[]).filter(a=>a.id!==e.replaces)}}}
   x.expenses=[...x.expenses,v];
  }else if(op.type==='costDeleteExpense'){if(!x.expenses.some(e=>e.id===op.id))throw Error('Spesa non più presente');x.expenses=x.expenses.filter(e=>e.id!==op.id)}
  else throw Error('Operazione centro costi non valida');data.days[d]=x;
 }
 s.costLedger=data;
 // Conservative guard for current per-site Firestore document; never silently truncate history.
 if(JSON.stringify(s).length*3>850000)throw Error('Archivio vicino al limite prudenziale: occorre una raccolta costi dedicata. Nessun dato eliminato.');
 return s;
}
async function costSave(op){if(!requireEditor()||!active||pendingWrites)return;const id=active.id;try{await queueCloud(id,op);if(active?.id===id&&currentView==='cost'){costDoc=null;refreshCloudView(true);openCost(id,costDate,true)}toast('Centro costi aggiornato')}catch(e){toast(e.message)}}
function cinput(id){return $(id)?.value??''}
function cval(id){const v=cinput(id);if(String(v).trim()==='')throw Error('Compila i valori numerici richiesti');return Number(v)}
function costChangeDate(d){if(dateIndex(d)===null||!active)return;costDoc=null;openCost(active.id,d,true)}
function costStep(n){costChangeDate(indexDate(dateIndex(costDate)+n))}
function costRouteUrl(s){return 'https://www.google.com/maps/dir/?api=1&origin='+encodeURIComponent(TK_DEPOT)+'&destination='+encodeURIComponent(costData(s).settings.address||s.name)+'&travelmode=driving'}
function costSaveSettings(e){e.preventDefault();try{costSave({type:'costSettings',value:{address:cinput('cAddress'),km:cinput('cKm')===''?null:cval('cKm'),rate:cval('cRate'),price:cval('cPrice'),cons:cval('cCons')}})}catch(e){toast(e.message)}}
function costSaveLabor(e){e.preventDefault();try{costSave({type:'costLabor',day:costDate,hours:(costDay(active,costDate).assignments||[]).map((a,i)=>cval('ch'+i)),extraHours:cval('cExtraHours'),extraPeople:cval('cExtraPeople'),rate:cval('cLaborRate')})}catch(e){toast(e.message)}}
function costFuelRow(x){return '<tr data-fuel="1"><td><input class="cf-plate" aria-label="Targa" required value="'+E(x.plate||'')+'"></td><td><input class="cf-vehicle" aria-label="Mezzo" value="'+E(x.vehicle||'')+'">'+(x.consSource?'<div class="muted">'+E(x.consSource)+'</div><button type="button" class="small" onclick="costSetVehicleProfile(\''+E(cplate(x.plate))+'\')">Profilo consumo</button>':'')+(x.shareCount>1?'<div class="muted">Quota automatica '+(100/x.shareCount).toLocaleString('it-IT',{maximumFractionDigits:2})+'% · '+x.shareCount+' cantieri</div>':x.review?'<div class="muted">Mezzo condiviso: quota da verificare</div>':x.weekly?'<div class="muted">Trasferta settimanale</div>':'')+'</td><td><input class="cf-km" aria-label="Km" type="number" min="0" max="10000" step=".1" required value="'+E(x.km??'')+'" placeholder="Da verificare"></td><td><input class="cf-cons" aria-label="Litri per 100 km" type="number" min="0" max="100" step=".1" required value="'+E(x.cons??'')+'">'+(Number.isFinite(x.km)&&Number.isFinite(x.cons)?'<div class="muted">'+timeNum(x.km*x.cons/100)+' litri stimati</div>':'')+'</td><td><input class="cf-price" aria-label="Euro per litro netto IVA" type="number" min="0" max="10" step=".001" required value="'+E(x.price??'')+'">'+(Number.isFinite(x.priceGross)?'<div class="muted">Alla pompa: '+x.priceGross.toFixed(3)+' €/l</div>':'')+(x.priceSource?'<div class="muted" title="'+E(x.priceSource)+'">Fonte: MIMIT'+(x.priceSource===FUEL_OFFICIAL_HISTORY?' · storico rete stradale':' · dati giornalieri')+(x.priceReferenceDay?' · '+E(day(x.priceReferenceDay)):'')+'</div>':'')+(Number.isFinite(x.km)&&Number.isFinite(x.cons)&&Number.isFinite(x.price)?'<div><strong>'+money(cr(x.km*x.cons*x.price/100))+'</strong> <small>stimati</small></div>':'')+'</td><td><button class="small danger" type="button" onclick="this.closest(\'tr\').remove()">Rimuovi</button></td></tr>'}
function costAddVehicle(){if(!canEdit()||!active)return;const v=costDay(active,costDate).autoFuel?.ref;$('cFuelBody').insertAdjacentHTML('beforeend',costFuelRow({cons:null,price:v?.net??null,km:null}))}
function costSaveFuel(e){e.preventDefault();try{const rows=[...$('cFuelBody').querySelectorAll('tr[data-fuel]')].map(tr=>({plate:tr.querySelector('.cf-plate').value,vehicle:tr.querySelector('.cf-vehicle').value,km:Number(tr.querySelector('.cf-km').value),cons:Number(tr.querySelector('.cf-cons').value),price:Number(tr.querySelector('.cf-price').value)}));costSave({type:'costFuel',day:costDate,rows})}catch(e){toast(e.message)}}
function costSaveExpense(e){e.preventDefault();try{const kind=cinput('ceKind'),status=cinput('ceStatus');if(kind==='Ordine'&&status==='consuntivo'&&!confirm('Confermi che il costo è effettivamente sostenuto?'))return;costSave({type:'costExpense',day:costDate,expense:{id:uid(),description:cinput('ceDesc'),supplier:cinput('ceSupplier'),number:cinput('ceNumber'),kind,category:cinput('ceCategory'),status,amount:cval('ceAmount'),replaces:cinput('ceReplace'),file:costDoc?.file||'',hash:costDoc?.hash||''}})}catch(e){toast(e.message)}}
function costDeleteExpense(id){if(confirm('Rimuovere la spesa?'))costSave({type:'costDeleteExpense',day:costDate,id})}
function cfield(label,id,value,type='text',extra=''){return '<div><label for="'+id+'">'+label+'</label><input id="'+id+'" type="'+type+'" value="'+E(value??'')+'" '+extra+'></div>'}
function costExpenseForm(s){
 const commitments=Object.entries(costData(s).days).flatMap(([d,x])=>(x.expenses||[]).filter(y=>y.status!=='consuntivo').map(y=>({d,...y})));
 return '<form class="cost-form no-print" onsubmit="costSaveExpense(event)"><div class="cost-upload"><label>Carica PDF di spesa (facoltativo)</label><input type="file" accept=".pdf,application/pdf" onchange="costReadExpense(this.files[0])"><p id="ceExtract" class="muted">Lettura locale del testo. Verifica i dati prima di salvare; il file originale non viene archiviato.</p></div><div class="fields">'+cfield('Descrizione','ceDesc','','text','required maxlength="500"')+cfield('Fornitore','ceSupplier','')+cfield('Numero documento','ceNumber','')+'<div><label>Tipo documento</label><select id="ceKind"><option>Spesa manuale</option><option>Fattura</option><option>Bolla / DDT</option><option>Ordine</option><option>Preventivo</option><option>Scontrino</option></select></div><div><label>Categoria</label><select id="ceCategory"><option>Materiali</option><option>Subappalti</option><option>Noleggi</option><option>Trasporti / pedaggi</option><option>Carburante</option><option>Altro</option></select></div><div><label>Stato</label><select id="ceStatus"><option value="consuntivo">Costo effettivo</option><option value="impegno">Impegno / ordine</option><option value="preventivo">Preventivo</option></select></div>'+cfield('Importo IVA esclusa (€)','ceAmount','','number','required min="0" step=".01"')+'<div><label>Sostituisci preventivo / impegno</label><select id="ceReplace"><option value="">Nessuno</option>'+commitments.map(x=>'<option value="'+E(x.id)+'">'+E(day(x.d)+' · '+x.description+' · '+money(x.amount))+'</option>').join('')+'</select></div></div><button class="primary" type="submit">Conferma e contabilizza</button></form>';
}
function openCostDetailed(id,d='',keep=false){
 if(!requireCloud())return;const s=sites.find(x=>x.id===id);if(!s)return home();costDoc=null;active=s;currentView='cost';costDate=dateIndex(d)!==null?d:romeDate();nav('');
 const editable=canEdit(),past=costDate<=romeDate(),data=costData(s),v=data.settings,x=costDay(s,costDate),sum=costSummary(s),t=costTotals(s,costDate),res=s.contractAmount==null?null:s.contractAmount-sum.total,rows=x.assignments||[],labor=x.labor,fr=x.fuel?.rows||costFuelRows(s,costDate);
 app.innerHTML=title('Centro costi · '+s.name,'Contabilità gestionale · importi IVA esclusa','<button onclick="openSite(\''+E(id)+'\')">← Scheda cantiere</button><button onclick="home()">Dashboard</button><button onclick="exportCostExcel()">Excel costi</button><button onclick="window.print()">Stampa PDF</button>')+
 '<div class="grid dashboard-grid">'+metric('Importo contrattuale',moneyOrDash(s.contractAmount),'IVA esclusa','gold')+metric('Costi registrati',money(sum.total),'Incl. diesel stimato su viaggi confermati','red')+metric('Residuo contrattuale',moneyOrDash(res),'Non è l’utile finale',res!==null&&res<0?'red':'green')+metric('Impegni aperti',money(sum.committed),'Separati dai costi','blue')+metric('Programmi da confermare',money(sum.pendingLabor+sum.pendingFuel),'Stima parziale','neutral')+metric('Preventivi',money(sum.quotes),'Non contabilizzati','neutral')+'</div>'+
 costBreakdownHTML(sum)+
 '<div class="panel"><details><summary><b>Parametri cantiere e trasporti</b> · '+(v.km===null?'Distanza da verificare':timeNum(v.km)+' km sola andata')+'</summary><p class="muted">Partenza: '+E(TK_DEPOT)+'. Prezzo giornaliero automatico. Consumo base indicativo, modificabile. I valori già confermati non cambiano.</p>'+
 (editable?'<form class="cost-form" onsubmit="costSaveSettings(event)"><div class="fields">'+cfield('Indirizzo esatto','cAddress',v.address||s.name)+cfield('Km stradali sola andata','cKm',v.km,'number','min="0" max="5000" step=".1"')+cfield('Manodopera €/ora','cRate',v.rate,'number','required min="0" step=".01"')+'<input type="hidden" id="cPrice" value="'+E(v.price)+'"><div><label>Prezzo gasolio</label><p class="muted">Automatico per data, da archivio MIMIT</p></div>'+cfield('Consumo medio l/100 km','cCons',v.cons,'number','required min="0" step=".1"')+'</div><div class="toolbar"><a target="_blank" rel="noopener noreferrer" href="'+E(costRouteUrl(s))+'">Verifica percorso stradale ↗</a><button type="submit" class="primary">Salva parametri</button></div><p class="muted">Puoi correggere qui i parametri. Per il calcolo automatico utilizza la scheda Trasporti.</p></form>':'<p>'+money(v.rate)+'/ora · prezzo gasolio giornaliero · '+timeNum(v.cons)+' l/100 km</p>')+'</details></div>'+
 '<div class="panel cost-day-nav"><div><div class="eyebrow">Scheda giornaliera</div><h2>'+day(costDate)+'</h2><p class="muted">'+(past?(x.program?'Programma acquisito':'Nessun programma acquisito'):'Giornata futura · solo previsioni')+'</p></div><div class="toolbar no-print"><button onclick="costStep(-1)">←</button><input aria-label="Seleziona giornata" type="date" value="'+costDate+'" onchange="costChangeDate(this.value)"><button onclick="costStep(1)">→</button><button onclick="costChangeDate(romeDate())">Oggi</button>'+(editable?'<button class="primary" onclick="openCostImport()">Importa programmi PDF</button>':'')+'</div><div><div class="eyebrow">Costi registrati del giorno</div><strong class="cost-hero">'+money(t.total)+'</strong></div></div>'+
 '<div class="panel"><div class="row"><div><div class="eyebrow">01 / Manodopera</div><h2>Operai e ore</h2></div><strong class="cost-hero">'+money(labor?t.labor:t.plannedLabor)+'</strong></div><p class="muted">'+rows.length+' assegnazioni · '+timeNum(t.hours)+' ore da programma · '+(labor?'Consuntivo confermato':'Costo previsto, da confermare')+(x.program?' · '+E(x.program.file):'')+'</p>'+
 (editable&&past?'<form class="cost-form" onsubmit="costSaveLabor(event)"><div class="tablewrap"><table><thead><tr><th>Dipendente</th><th>Mezzo</th><th>Ore da programma</th><th>Ore confermate</th></tr></thead><tbody>'+rows.map((a,i)=>'<tr><td>'+E(a.name)+(a.shared?'<div class="muted">Ore ripartite: '+E(a.sourceSite)+'</div>':'')+'</td><td>'+E(a.vehicle)+'</td><td>'+timeNum(a.hours)+'</td><td><input id="ch'+i+'" type="number" min="0" max="24" step=".01" required value="'+E(labor?.hours[i]??a.hours)+'"></td></tr>').join('')+'</tbody></table></div><div class="fields">'+cfield('Operai extra (numero)','cExtraPeople',labor?.extraPeople??0,'number','min="0" max="100" step="1" required')+cfield('Ore extra totali','cExtraHours',labor?.extraHours??0,'number','min="0" step=".25" required')+cfield('Costo orario €/h','cLaborRate',labor?.rate??v.rate,'number','min="0" step=".01" required')+'</div><button class="primary" type="submit">Conferma manodopera effettiva</button></form>':'<div class="tablewrap"><table><thead><tr><th>Dipendente</th><th>Mezzo</th><th>Ore '+(labor?'confermate':'previste')+'</th></tr></thead><tbody>'+rows.map((a,i)=>'<tr><td>'+E(a.name)+'</td><td>'+E(a.vehicle)+'</td><td>'+timeNum(labor?.hours[i]??a.hours)+'</td></tr>').join('')+'</tbody></table></div>'+(labor?'<p>Ore extra: '+timeNum(labor.extraHours)+' · '+labor.extraPeople+' operai extra</p>':''))+'</div>'+
 '<div class="panel"><div class="row"><div><div class="eyebrow">02 / Mezzi e carburante</div><h2>Distanze e diesel</h2></div><strong class="cost-hero">'+((!x.fuel&&t.unknown&&!t.fuel&&!t.plannedFuel)?'Da completare':money((x.expenses||[]).some(e=>e.status==='consuntivo'&&e.category==='Carburante')?t.fuel:x.fuel?t.model:t.plannedFuel))+'</strong></div><p class="muted">Una targa = un veicolo. Per mezzi condivisi, quota uguale della distanza teorica di ciascun cantiere; non è il percorso reale tra cantieri. Trasferte settimanali lunedì/venerdì. '+t.noPlate+' assegnazioni senza targa · '+t.unknown+' mezzi con distanza, consumo o prezzo da verificare.</p>'+
 (editable&&past?'<form class="cost-form" onsubmit="costSaveFuel(event)"><div class="tablewrap"><table><thead><tr><th>Targa</th><th>Mezzo</th><th>Km imputati</th><th>l/100 km</th><th>€/l netto IVA</th><th></th></tr></thead><tbody id="cFuelBody">'+fr.map(costFuelRow).join('')+'</tbody></table></div><div class="toolbar"><button type="button" onclick="costAddVehicle()">+ Aggiungi mezzo</button><button class="primary" type="submit">Conferma viaggi e stima diesel</button></div></form>':'<div class="tablewrap"><table><thead><tr><th>Targa</th><th>Mezzo</th><th>Km</th><th>Costo stimato</th></tr></thead><tbody>'+fr.map(a=>'<tr><td>'+E(a.plate)+'</td><td>'+E(a.vehicle)+'</td><td>'+timeNum(a.km)+'</td><td>'+(a.km===null||a.price===null||a.cons===null?'Da verificare':money(a.km*a.cons*a.price/100))+'</td></tr>').join('')+'</tbody></table></div>')+
 '<p class="muted">I viaggi confermati restano stime di consumo. Le spese effettive di categoria Carburante sostituiscono la stima del giorno nel totale, evitando il doppio conteggio.</p></div>'+
 '<div class="panel"><div class="row"><div><div class="eyebrow">03 / Documenti e altre spese</div><h2>Materiali, ordini e forniture</h2></div><strong class="cost-hero">'+money(t.other)+'</strong></div><div class="tablewrap"><table><thead><tr><th>Documento / descrizione</th><th>Categoria</th><th>Stato</th><th>Imponibile</th>'+(editable?'<th class="no-print"></th>':'')+'</tr></thead><tbody>'+(x.expenses||[]).map(a=>'<tr><td><strong>'+E(a.description)+'</strong><div class="muted">'+E([a.supplier,a.kind,a.number,a.file].filter(Boolean).join(' · '))+'</div></td><td>'+E(a.category)+'</td><td>'+E(a.status)+'</td><td>'+money(a.amount)+'</td>'+(editable?'<td class="no-print"><button class="small danger" onclick="costDeleteExpense(\''+E(a.id)+'\')">Rimuovi</button></td>':'')+'</tr>').join('')+'</tbody></table></div>'+(editable?costExpenseForm(s):'')+'</div>'+
 '<div class="panel"><h2>Storico giornaliero</h2><div class="tablewrap"><table><thead><tr><th>Giorno</th><th>Manodopera confermata</th><th>Carburante imputato</th><th>Altre spese</th><th>Totale costi</th><th>Impegni</th><th>Da confermare (stima)</th><th class="no-print"></th></tr></thead><tbody>'+Object.keys(data.days).sort().reverse().map(d=>{const a=costTotals(s,d);return '<tr><td>'+day(d)+'</td><td>'+money(a.labor)+'</td><td>'+money(a.fuel)+'</td><td>'+money(a.other)+'</td><td><strong>'+money(a.total)+'</strong></td><td>'+money(a.committed)+'</td><td>'+money(a.pendingLabor+a.pendingFuel)+'</td><td class="no-print"><button class="small" onclick="costChangeDate(\''+E(d)+'\')">Apri</button></td></tr>'}).join('')+'</tbody></table></div></div>';
}
function exportCostExcel(){if(costDemo)return toast('Esportazione Excel disabilitata in prova per non confondere i dati temporanei con quelli reali.');if(!requireCloud()||!active||!window.XLSX)return toast('Esportazione Excel non disponibile');const s=active,data=costData(s),sum=costSummary(s),days=[['Data','Manodopera confermata','Diesel imputato','Altre spese','Totale','Impegni','Preventivi','Manodopera da confermare','Diesel da confermare']],workers=[['Data','Operaio','Mezzo','Ore previste','Ore confermate','Fonte']],fuel=[['Data','Targa','Mezzo','Km','l/100 km','€/l netto IVA','€/l alla pompa (riferimento)','Costo stimato netto IVA','Stato','Data riferimento gasolio','Fonte prezzo']],expenses=[['Data','Descrizione','Fornitore','Numero','Tipo','Categoria','Stato','Imponibile','File']];
 for(const [d,x] of Object.entries(data.days).sort()){const t=costTotals(s,d);days.push([d,t.labor,t.fuel,t.other,t.total,t.committed,t.quotes,t.pendingLabor,t.pendingFuel]);(x.assignments||[]).forEach((a,i)=>workers.push([d,a.name,a.vehicle,a.hours,x.labor?.hours[i]??null,x.program?.file||'']));if(x.labor?.extraHours)workers.push([d,'Ore extra ('+x.labor.extraPeople+' operai)','',null,x.labor.extraHours,'Manuale']);(x.fuel?.rows||costFuelRows(s,d)).forEach(a=>fuel.push([d,a.plate,a.vehicle,a.km,a.cons,a.price,x.fuel?null:(a.priceGross??x.autoFuel?.ref?.gross??null),a.km===null||a.price===null||a.cons===null?null:cr(a.km*a.cons*a.price/100),x.fuel?'Confermato - stima':'Previsto',x.fuel?null:(a.priceReferenceDay||x.autoFuel?.ref?.referenceDay||x.autoFuel?.ref?.day||null),x.fuel?'':(a.priceSource||x.autoFuel?.ref?.source||'')]));(x.expenses||[]).forEach(a=>expenses.push([d,a.description,a.supplier,a.number,a.kind,a.category,a.status,a.amount,a.file]))}
 const wb=XLSX.utils.book_new();for(const [name,rows] of [['Sintesi',[['Cantiere',s.name],['Contratto IVA esclusa',s.contractAmount],['Costi registrati',sum.total],['Residuo',s.contractAmount==null?null:s.contractAmount-sum.total],['Impegni',sum.committed],['Preventivi',sum.quotes],['Nota','Diesel stimato; residuo non equivale all’utile.']]],['Giornate',days],['Operai',workers],['Mezzi',fuel],['Documenti',expenses]]){const ws=XLSX.utils.aoa_to_sheet(rows);ws['!cols']=Array.from({length:Math.max(...rows.map(x=>x.length))},()=>({wch:26}));XLSX.utils.book_append_sheet(wb,ws,name)}XLSX.writeFile(wb,'TEKNO_Centro_Costi_'+s.name.replace(/[^a-z0-9]+/gi,'_')+'.xlsx')
}
// Local PDF text extraction: no company files sent to an external analysis service.
async function costReadPDF(file,onPage=null){
 if(!file||file.size>20*1024*1024)throw Error('PDF mancante o oltre 20 MB');
 if(!pdfLibrary)pdfLibrary=import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs').then(lib=>{lib.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';return lib}).catch(e=>{pdfLibrary=null;throw e});
 const bytes=await file.arrayBuffer(),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join(''),lib=await pdfLibrary,pdf=await lib.getDocument({data:new Uint8Array(bytes),isEvalSupported:false}).promise;
 try{if(pdf.numPages>40)throw Error('PDF oltre 40 pagine: suddividilo');const pages=[];for(let i=1;i<=pdf.numPages;i++){const p=await pdf.getPage(i),vp=p.getViewport({scale:1}),tc=await p.getTextContent();pages.push({width:vp.width,items:tc.items.filter(x=>typeof x.str==='string'&&x.str.trim()).map(x=>{const pt=vp.convertToViewportPoint(x.transform[4],x.transform[5]);return {x:pt[0],y:pt[1],str:x.str.trim()}})});if(onPage)onPage(i,pdf.numPages)}return {pages,hash,file:file.name}}finally{await pdf.destroy()}
}
function pdfRows(p){const scale=595.32/p.width,rows=[];for(const x of [...p.items].sort((a,b)=>a.y-b.y)){const y=x.y*scale;if(!rows.length||Math.abs(rows[rows.length-1].y-y)>2)rows.push({y,items:[]});rows[rows.length-1].items.push({x:x.x*scale,str:x.str})}return rows.map(r=>({...r,items:r.items.sort((a,b)=>a.x-b.x),text:r.items.map(x=>x.str).join(' ')}))}
function parseCostProgram(doc){
 let date='',assignments=[],warnings=[];
 for(const p of doc.pages){const lines=pdfRows(p),m=lines.map(r=>r.text).join('\n').match(/PROGRAMMA\s+GIORNALIERO\s+(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/i);if(!m)throw Error('Titolo o data non riconosciuti');
  const d=m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');cdate(d);if(date&&date!==d)throw Error('Date diverse nello stesso PDF');date=d;
  const head=lines.find(r=>/DIPENDENTE/i.test(r.text)&&/CANTIERE/i.test(r.text)&&/MEZZO/i.test(r.text));if(!head)throw Error('Intestazione modello TEKNO non riconosciuta');
  let hours=8,assumed=true,weekly=false;
  for(const r of lines.filter(x=>x.y>head.y+2)){
   const cell=(a,b)=>r.items.filter(x=>x.x>=a&&x.x<b).map(x=>x.str).join(' ').trim(),name=cell(125,220),site=cell(220,415),vehicle=cell(415,520),note=cell(220,520);
   const hm=note.match(/ORE\s+EFFETTIVE.*?=\s*(\d+(?:[,.]\d+)?)\s*ORE/i);if(hm&&!name){hours=Number(hm[1].replace(',','.'));assumed=false;weekly=false;continue}
   if(!name&&/LUNEDI.*RITORNO.*VENERDI/i.test(note)){hours=8;assumed=true;weekly=true;continue}
   if(!name&&/PARTENZA\s+ORE/i.test(note)){hours=8;assumed=true;weekly=false;continue}
   if(!name||!site||!vehicle||/ORE EFFETTIVE|PARTENZA ORE/i.test(site))continue;
   cnum(hours,0,24);assignments.push({name,site,vehicle,plate:cplate(vehicle),hours,assumed,weekly})
  }
 }
 if(!assignments.length)throw Error('Nessuna assegnazione riconosciuta: verificare il formato PDF');
 if(assignments.some(a=>a.assumed))warnings.push('Per alcune righe senza ore esplicite sono state ipotizzate 8 ore, da confermare.');
 return {day:date,file:doc.file,hash:doc.hash,assignments,warnings};
}
function cparts(s){return String(s).split('/').map(x=>x.trim()).filter(Boolean)}
function costMatch(alias,all=sites){const key=ckey(alias);if(!key)return '';const exact=all.filter(s=>[s.name,s.code].some(x=>ckey(x)===key));if(exact.length===1)return exact[0].id;const hits=all.filter(s=>[s.name,s.code].some(x=>(' '+ckey(x)+' ').includes(' '+key+' ')));return hits.length===1?hits[0].id:''}
function costProgramPlan(programs,mapping,all=sites){
 const plans=[],excluded=[],dates=new Set();
 for(const p of programs){if(dates.has(p.day))throw Error('Due programmi per la stessa data');dates.add(p.day);const buckets=new Map(),plates=new Map(),used=new Set();
  for(const a of p.assignments){const key=ckey(a.name);if(used.has(key))throw Error('Nominativo ripetuto in '+p.day+': '+a.name+'. Verifica il programma.');used.add(key);if(a.plate){const set=plates.get(a.plate)||new Set();cparts(a.site).forEach(k=>set.add(mapping[ckey(k)]&&mapping[ckey(k)]!=='skip'?mapping[ckey(k)]:'alias:'+ckey(k)));plates.set(a.plate,set)}}
  for(const a of p.assignments){const parts=cparts(a.site);if(!parts.length){excluded.push({day:p.day,name:a.name,site:a.site,hours:a.hours,reason:'Non associato'});continue}
   const allocated=new Map();
   for(const alias of parts){const id=mapping[ckey(alias)]||'',key=id&&id!=='skip'?'site:'+id:'excluded:'+ckey(alias);const slot=allocated.get(key)||{id,alias,count:0};slot.count++;allocated.set(key,slot)}
   // Keep recognized shares, even when another assignment on the same row is unknown.
   // Allocate fractional hundredths across all shares including excluded ones.
   let allocatedHours=0;const pairs=[...allocated.values()];
   pairs.forEach(({id,alias,count},i)=>{const hours=i===pairs.length-1?cr(a.hours-allocatedHours):cr(a.hours*count/parts.length);allocatedHours+=hours;
    if(!id||id==='skip'){excluded.push({day:p.day,name:a.name,site:alias,hours,reason:id==='skip'?'Escluso':'Non associato'});return}if(!all.some(s=>s.id===id))throw Error('Cantiere non disponibile');
    const list=buckets.get(id)||[];list.push({name:a.name,hours,vehicle:a.vehicle,plate:a.plate,weekly:a.weekly,shared:parts.length>1,review:!!(a.plate&&plates.get(a.plate)?.size>1),shareCount:a.plate?plates.get(a.plate)?.size||1:1,sourceSite:a.site});buckets.set(id,list)
   })
  }
  for(const [id,assignments] of buckets)plans.push({id,day:p.day,file:p.file,hash:p.hash,assignments});
 }return {plans,excluded};
}
function openCostImport(){if(!requireEditor())return;active=null;currentView='costImport';nav('');renderCostImport()}
function renderCostImportOriginal(){
 if(currentView!=='costImport')return;const aliases=[...new Set(costPrograms.flatMap(p=>p.assignments.flatMap(a=>cparts(a.site))))].sort();let plan;try{plan=costProgramPlan(costPrograms,costAliases)}catch(e){plan={plans:[],excluded:[],error:e.message}}
 app.innerHTML=title('Importa programmi giornalieri','Acquisizione centralizzata · una volta per giornata','<button onclick="home()">← Dashboard</button>')+
 '<div class="panel"><h2>Carica i PDF del programma TEKNO</h2><p>Vengono lette le tre colonne operative dipendente, cantiere e mezzo. Se tutti i cantieri sono riconosciuti, l’importazione e il calcolo dei costi partono automaticamente; le ore da programma non sono presenze confermate. In caso di ambiguità viene richiesto solo l’abbinamento mancante. I PDF restano nel browser.</p><input type="file" multiple accept=".pdf,application/pdf" onchange="loadCostPrograms(this.files)" '+(costBusy?'disabled':'')+'><p class="muted">'+(costBusy?'Elaborazione in corso…':costPrograms.length+' programmi letti')+'</p>'+costPrograms.map(x=>'<div class="row"><strong>'+day(x.day)+' · '+E(x.file)+'</strong><span>'+x.assignments.length+' assegnazioni '+(x.day>romeDate()?'· futuro':'')+'</span></div>'+x.warnings.map(w=>'<p class="muted">'+E(w)+'</p>').join('')).join('')+'</div>'+
 (aliases.length?'<div class="panel"><h2>Associa i nomi dei cantieri</h2><p class="muted">Controlla le corrispondenze suggerite. Escludi i cantieri fuori perimetro. Le ore condivise saranno ripartite in parti uguali, modificabili al consuntivo; le quote di cantieri non associati rimangono escluse, anche sulle righe condivise.</p><div class="tablewrap"><table><thead><tr><th>Nome nel PDF</th><th>Cantiere nel portale</th></tr></thead><tbody>'+aliases.map((a,i)=>'<tr><td>'+E(a)+'</td><td><select onchange="setCostAlias('+i+',this.value)"><option value="">Non associato</option><option value="skip" '+(costAliases[ckey(a)]==='skip'?'selected':'')+'>Escludi (fuori perimetro)</option>'+sites.map(s=>'<option value="'+E(s.id)+'" '+(costAliases[ckey(a)]===s.id?'selected':'')+'>'+E(s.name)+'</option>').join('')+'</select></td></tr>').join('')+'</tbody></table></div></div>'+
 '<div class="panel"><h2>Anteprima imputazioni</h2>'+(plan.error?'<div class="notice">'+E(plan.error)+'</div>':'')+'<div class="tablewrap"><table><thead><tr><th>Data</th><th>Cantiere</th><th>Assegnazioni</th><th>Ore</th><th>Costo indicativo</th></tr></thead><tbody>'+plan.plans.map(a=>{const s=sites.find(z=>z.id===a.id),hrs=a.assignments.reduce((z,b)=>z+b.hours,0);return '<tr><td>'+day(a.day)+'</td><td>'+E(s.name)+'</td><td>'+a.assignments.length+'</td><td>'+timeNum(hrs)+'</td><td>'+money(hrs*costData(s).settings.rate)+'</td></tr>'}).join('')+'</tbody></table></div><p class="muted">'+plan.excluded.length+' righe / quote escluse. Le righe condivise, senza targa o di trasferta richiedono verifica dei viaggi.</p>'+
 (plan.excluded.length?'<details><summary>Visualizza esclusioni</summary>'+plan.excluded.map(a=>'<p>'+E(day(a.day)+' · '+a.name+' · '+a.site+' · '+a.hours+' ore · '+a.reason)+'</p>').join('')+'</details>':'')+'<button class="primary" onclick="commitCostPrograms()" '+(!plan.plans.length||plan.error||costBusy?'disabled':'')+'>Importa come programmi previsionali</button><p class="muted">Una data già importata non viene duplicata. Nessun costo effettivo viene registrato senza conferma.</p></div>':'');window._tkCostAliases=aliases;
}
function setCostAlias(i,v){const a=window._tkCostAliases?.[i];if(a)costAliases[ckey(a)]=v;renderCostImport()}

function loadCostPrograms(files){
 if(!requireEditor()||costBusy||costLookupBusy||pendingWrites||!files?.length)return;
 const list=[...files].filter(f=>/\.pdf$/i.test(f.name)||f.type==='application/pdf');
 if(!list.length)return toast('Seleziona almeno un PDF');
 if(currentView!=='costImport'){active=null;currentView='costImport';nav('')}
 if(costIntake.mode!=='select')costIntake=costNewIntake();
 const known=new Set(costIntake.files.map(f=>f.name+'|'+f.size+'|'+f.lastModified));
 for(const f of list){const k=f.name+'|'+f.size+'|'+f.lastModified;if(!known.has(k)){costIntake.files.push(f);known.add(k)}}
 costPrograms=[];costAliases={};renderCostImport();
}
async function commitCostProgramsOriginal(){if(!requireEditor()||costBusy||pendingWrites)return;let p;try{p=costProgramPlan(costPrograms,costAliases);if(!p.plans.length||!confirm('Importare '+p.plans.length+' schede? '+p.excluded.length+' righe/quote escluse. Ore condivise ripartite in parti uguali, da confermare.'))return}catch(e){return toast(e.message)}
 const g=cloudGeneration;costBusy=true;pendingWrites++;cloudStatus('Importazione programmi…');renderCostImport();
 try{const updated=await window.TKCloud.importCostPrograms(p.plans,sites.map(s=>s.id));if(g!==cloudGeneration)return;for(const s of updated){const i=cloudRows.findIndex(x=>x.id===s.id);if(i>=0)cloudRows[i]=normalizeSite(s);else cloudRows.push(normalizeSite(s))}sites=cloudRows.map(s=>normalizeSite(sanitize(s)));costPrograms=[];costAliases={};refreshNeeded=true;toast('Programmi importati. Verifica i consuntivi.');home()}catch(e){if(g===cloudGeneration)toast('Importazione non eseguita: '+e.message)}finally{if(g===cloudGeneration){costBusy=false;pendingWrites--;cloudStatus('Firebase · '+(cloudCached?'dati in cache':'connesso'));renderCostImport();refreshCloudView(true)}}}
function costItalianAmount(v){const x=String(v).replace(/\s/g,'').replace(/€/g,''),n=x.includes(',')?Number(x.replace(/\./g,'').replace(',','.')):Number(x);return Number.isFinite(n)&&n>=0?n:null}
function extractCostExpenseOriginal(doc){const lines=doc.pages.flatMap(pdfRows).map(x=>x.text),values=[];for(const line of lines){if(!/\b(?:totale\s+imponibile|imponibile\s+totale|totale\s+(?:netto|esclusa\s+iva)|imponibile)\b/i.test(line))continue;const nums=[...line.matchAll(/(?:\d{1,3}(?:\.\d{3})+|\d+)[,.]\d{2}\b/g)].map(m=>costItalianAmount(m[0])).filter(n=>n!==null);if(nums.length===1)values.push(nums[0])}
 const unique=[...new Set(values)],txt=lines.join('\n'),kind=/\bpreventivo\b/i.test(txt)?'Preventivo':/\b(?:fattura|invoice)\b/i.test(txt)?'Fattura':/\b(?:ddt|documento di trasporto|bolla)\b/i.test(txt)?'Bolla / DDT':/\bordine\b/i.test(txt)?'Ordine':'Spesa manuale',num=(txt.match(/(?:fattura|preventivo|ordine|ddt|bolla)\s*(?:n[.°º]?\s*|nr[.]?\s*)?([A-Z0-9][A-Z0-9\/-]{0,30})\b/i)||[])[1]||'';
 return {file:doc.file,hash:doc.hash,amount:unique.length===1?unique[0]:null,kind,number:/\d/.test(num)?num:''};
}
async function costReadExpense(file){if(!requireEditor()||!file)return;const id=active?.id,d=costDate,g=cloudGeneration;costDoc=null;try{$('ceExtract').textContent='Lettura PDF in corso…';const a=extractCostExpense(await costReadPDF(file));if(g!==cloudGeneration||currentView!=='cost'||active?.id!==id||costDate!==d)return;costDoc=a;$('ceDesc').value=file.name.replace(/\.pdf$/i,'');$('ceKind').value=a.kind;$('ceNumber').value=a.number;$('ceStatus').value=a.kind==='Preventivo'?'preventivo':a.kind==='Ordine'||a.kind==='Bolla / DDT'?'impegno':'consuntivo';$('ceAmount').value=a.amount??'';$('ceExtract').textContent=a.amount===null?'Imponibile non riconosciuto univocamente: inseriscilo manualmente. Verifica fornitore, tipo e numero.':'Imponibile suggerito: '+money(a.amount)+'. Verifica il documento, fornitore e importo prima di confermare.'}catch(e){if(g===cloudGeneration&&$('ceExtract'))$('ceExtract').textContent='Lettura non riuscita: '+e.message+'. Inserisci la spesa manualmente.'}}
function progressChartData(s){
 const start=dateIndex(s.start),end=dateIndex(s.end),today=dateIndex(romeDate()),t=timePlan(s);if(start===null||end===null||end<start)return null;const budget=workdays(start-1,end);if(!budget)return null;
 const history=new Map();for(const x of s.history||[]){const dt=new Date(x.date);if(Number.isFinite(dt.getTime())&&typeof x.p==='number'&&x.p>=0&&x.p<=100)history.set(romeDate(dt),{day:romeDate(dt),p:x.p})}
 for(const x of normalizeForecastHistory(s.forecastHistory))history.set(x.day,x);
 const observed=[...history.values()].map(x=>({...x,n:dateIndex(x.day)})).filter(x=>x.n!==null&&x.n>=start&&x.n<=today).sort((a,b)=>a.n-b.n),matching=t.complete?observed.filter(x=>x.plan===t.signature&&Number.isFinite(x.earned)):[],temporal=matching.length>0,maximum=temporal?t.total:100;
 const actual=(temporal?matching:observed).map(x=>({n:x.n,v:temporal?Math.max(0,Math.min(maximum,x.earned)):x.p}));
 const last=Math.max(end,actual[actual.length-1]?.n??start),plan=[{n:start-1,v:0},...actual.map(x=>({n:x.n,v:maximum*Math.min(1,workdays(start-1,x.n)/budget)})),{n:end,v:maximum}];
 if(last>end)plan.push({n:last,v:maximum});plan.sort((a,b)=>a.n-b.n);return {start:start-1,last,maximum,actual,plan,temporal,excluded:temporal?observed.length-matching.length:0}
}
function renderProgressChart(){const el=$('siteChart');if(!el||!active)return;const g=progressChartData(active);if(!g){el.innerHTML='<p class="muted">Inserisci date valide di inizio e fine.</p>';return}
 const W=900,H=320,L=60,R=26,T=20,B=55,span=Math.max(1,g.last-g.start),upper=Math.max(1,g.maximum),x=n=>L+(n-g.start)/span*(W-L-R),y=v=>T+(1-v/upper)*(H-T-B),path=pts=>pts.map((p,i)=>(i?'L':'M')+x(p.n).toFixed(2)+' '+y(p.v).toFixed(2)).join(' '),val=v=>g.temporal?timeNum(v)+' gg':pct(v);
 const ticks=[...new Set(Array.from({length:Math.min(7,span+1)},(_,i)=>Math.round(g.start+span*i/Math.max(1,Math.min(7,span+1)-1))))];let svg='<svg class="tk-progress-svg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Andamento pianificato e effettivo">';
 for(let i=0;i<=4;i++){const v=upper*i/4,yy=y(v);svg+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+yy+'" y2="'+yy+'" stroke="#e8eaf0" stroke-dasharray="4 5"/><text x="'+(L-12)+'" y="'+(yy+4)+'" text-anchor="end" fill="#64748b" font-size="12">'+E(timeNum(v))+(g.temporal?'':'%')+'</text>'}
 svg+='<path d="'+path(g.plan)+'" fill="none" stroke="#a78bfa" stroke-width="2.6" stroke-linejoin="round"/>';for(const p of g.plan)svg+='<circle cx="'+x(p.n)+'" cy="'+y(p.v)+'" r="3.5" fill="#a78bfa" stroke="#fff"><title>'+E(day(indexDate(p.n))+' · '+val(p.v))+'</title></circle>';
 if(g.actual.length>1)svg+='<path d="'+path(g.actual)+'" fill="none" stroke="#f472b6" stroke-width="2.6" stroke-linejoin="round"/>';for(const p of g.actual)svg+='<circle cx="'+x(p.n)+'" cy="'+y(p.v)+'" r="5" fill="#f472b6" stroke="#fff" stroke-width="2"><title>'+E(day(indexDate(p.n))+' · '+val(p.v))+'</title></circle>';
 for(const n of ticks)svg+='<text x="'+x(n)+'" y="'+(H-B+23)+'" text-anchor="middle" fill="#64748b" font-size="12">'+E(n===g.start?'Inizio':day(indexDate(n)))+'</text>';svg+='</svg>';
 el.innerHTML='<div class="row"><div><div class="eyebrow">'+(g.temporal?'Giornate equivalenti di lavoro':'Avanzamento economico (%)')+'</div><p class="muted">Riferimento lineare dalle date e dati realmente salvati.</p></div><span class="pill">'+g.actual.length+' rilevazioni</span></div>'+svg+'<div class="chart-legend"><span><i style="background:#a78bfa"></i>Andamento pianificato</span><span><i style="background:#f472b6"></i>Andamento effettivo</span></div><p class="muted">'+(!g.actual.length?'Nessuna rilevazione: è visibile soltanto il riferimento pianificato.':g.temporal?(g.excluded?g.excluded+' rilevazioni precedenti al piano corrente non sono confrontabili.':'I punti rappresentano le rilevazioni salvate; la linea collega solo questi punti.'):'Vista economica provvisoria: salva rilevazioni con il piano tempi corrente per attivare il grafico temporale.')+'</p>';
}


// V3.3 — simplified intake, auditable day-specific fuel references, route suggestions.
let costIntake=costNewIntake();
let costHubDocSite='',costHubDoc=null,costConfirmPast=false,costLookupBusy=false,costFuelCache=new Map(),costRouteCache=new Map(),costGeoCache=new Map();
const FUEL_ARCHIVE='https://raw.githubusercontent.com/LucaDDDD/benzina-data/main/data/';
const FUEL_SOURCE='Media nazionale gasolio self, calcolo TEKNO su archivio giornaliero MIMIT (benzina-data)';
const FUEL_DIRECT_SOURCE='Media nazionale gasolio self, calcolo TEKNO su CSV giornaliero MIMIT';
const FUEL_OFFICIAL_HISTORY='MIMIT – media nazionale gasolio self rete stradale, storico il.report';
const FUEL_MAX_BACK_DAYS=7;
const costFuelRequests=new Map();
const FUEL_VERIFIED_HISTORY=Object.freeze({
'2026-11-21':2.198,'2026-11-22':2.197,'2026-11-23':2.197,'2026-11-24':2.196,'2026-11-25':2.194,'2026-11-26':2.192,'2026-11-27':2.190,'2026-11-28':2.187,'2026-11-29':2.186,'2026-11-30':2.185,
'2026-12-01':2.182,'2026-12-02':2.179,'2026-12-03':2.178,'2026-12-04':2.177,'2026-12-05':2.174,'2026-12-06':2.173,'2026-12-07':2.171,'2026-12-08':2.169,'2026-12-09':2.168,'2026-12-10':2.165
});
function costVerifiedPrice(d){const gross=FUEL_VERIFIED_HISTORY[d];return Number.isFinite(gross)?{day:d,gross,net:Math.round(gross/1.22*1000)/1000,stations:null,source:FUEL_OFFICIAL_HISTORY,vat:22,at:'2026-12-11',sourceUrl:'https://il.report/prezzo-gasolio-oggi'}:null}
function costStorageKey(k){return 'tk.cost.v33.'+(cloudUser?.uid||'unknown')+'.'+k}
function costLocal(k){if(k==='routeKey'){try{const saved=localStorage.getItem(costStorageKey(k));if(saved)return saved;const legacy=costDemo?.preferences?.[k];if(legacy){localStorage.setItem(costStorageKey(k),legacy);return legacy}}catch(e){}return ''}if(costDemo&&Object.hasOwn(costDemo.preferences,k))return costDemo.preferences[k];try{return localStorage.getItem(costStorageKey(k))||''}catch(e){return ''}}
function costLocalSet(k,v){if(k==='routeKey'){localStorage.setItem(costStorageKey(k),v);if(costDemo?.preferences)delete costDemo.preferences[k];return}if(costDemo){costDemo.preferences[k]=v;return}try{localStorage.setItem(costStorageKey(k),v)}catch(e){}}
function costSavedAlias(k){try{const id=JSON.parse(costLocal('aliases')||'{}')[ckey(k)];return id==='skip'||sites.some(s=>s.id===id)?id:''}catch(e){return ''}}
function costSaveAliases(){const old=JSON.parse(costLocal('aliases')||'{}');for(const [k,id] of Object.entries(costAliases))if(id==='skip'||sites.some(s=>s.id===id))old[k]=id;costLocalSet('aliases',JSON.stringify(old))}
function costData(s){const d=costDataOriginal(s),r=s.costLedger?.settings?.route;if(r&&typeof r==='object')d.settings.route=r;return d}
function costValidRoute(r){if(!r||typeof r!=='object')throw Error('Percorso mancante');return {km:cnum(r.km,0,5000),returnKm:cnum(r.returnKm,0,5000),address:cstr(r.address),origin:cstr(r.origin),destination:cstr(r.destination),source:'Geoapify / OpenStreetMap',at:cstr(r.at,60)}}

function costValidRef(r,d){
 if(!r||r.day!==d)return null;
 const referenceDay=r.referenceDay||d,delta=dateIndex(d)-dateIndex(referenceDay);
 if(dateIndex(d)===null||dateIndex(referenceDay)===null||delta<0||delta>FUEL_MAX_BACK_DAYS)return null;
 try{
  let exact;
  if(r.source===FUEL_OFFICIAL_HISTORY)exact=costVerifiedPrice(referenceDay);
  else if([FUEL_SOURCE,FUEL_DIRECT_SOURCE].includes(r.source))exact={gross:cnum(r.gross,.1,10),net:Math.round(cnum(r.gross,.1,10)/1.22*1000)/1000,source:r.source,stations:cnum(r.stations,1,100000),at:cstr(r.at,60),vat:22};
  if(!exact)return null;
  return {...exact,day:d,referenceDay,fallback:delta>0};
 }catch(e){return null}
}
function costFuelRefLabel(ref){
 if(!ref)return 'Prezzo storico non acquisito';
 const refDay=ref.referenceDay||ref.day;
 return 'Gasolio self '+ref.gross.toFixed(3)+' €/l alla pompa · '+ref.net.toFixed(3)+' €/l netto IVA · '+(refDay!==ref.day?'riferimento precedente '+day(refDay):day(refDay));
}
function costFuelRows(s,d){
 const a=costDay(s,d);
 if(a.fuel)return a.fuel.rows;
 const rows=Array.isArray(a.autoFuel?.rows)?a.autoFuel.rows:a.program?costAutoRows(s,d,null,null):[];
 if(!a.labor)return rows;const used=new Set((a.assignments||[]).filter((x,i)=>a.labor.hours[i]>0).map(x=>x.plate));return rows.filter(x=>used.has(x.plate));
}
let costFleet=new Map(),costFleetLoaded=false;
async function costLoadFleet(){
 if(costFleetLoaded)return;
 const g=cloudGeneration,simulation=costDemo,rows=await window.TKCloud.readFleet();if(g!==cloudGeneration||simulation!==costDemo||!canEdit())throw Error('Sessione cambiata');costFleet=new Map();
 for(const x of rows){const plate=cplate(x.plate);if(!plate)continue;if(costFleet.has(plate)){costFleet.set(plate,null);continue}costFleet.set(plate,x)}
 costFleetLoaded=true;
}
function costVehicleProfile(a,v){
 const f=costFleet.get(cplate(a.plate)),stored=costLocal('consumption:'+cplate(a.plate));let own=null;try{own=JSON.parse(stored||'null')}catch(e){}
 const valid=x=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<=100;
 const rawFuel=String(f?.fuel||'').trim().toLowerCase(),fuel=/^(gasolio|diesel)(\s|$)/.test(rawFuel)?'diesel':rawFuel,model=[f?.make,f?.model,f?.yearReg].filter(Boolean).join(' ');
 if(fuel&&fuel!=='diesel')return {vehicle:model||a.vehicle,fuel,cons:null,consSource:'Non diesel · da gestire separatamente',nonDiesel:true};
 const measured=Number(f?.consumptionL100km),source=String(f?.consumptionSource||'').trim();
 if(valid(measured)&&source&&fuel==='diesel'&&!(costDemo&&own&&valid(own.cons)&&own.source))return {vehicle:model||a.vehicle,fuel,cons:measured,consSource:source};
 if(own&&valid(own.cons)&&own.source)return {vehicle:model||a.vehicle,fuel:fuel||'diesel dichiarato',cons:own.cons,consSource:'Profilo locale · '+own.source};
 if(fuel==='diesel')return {vehicle:model||a.vehicle,fuel,cons:v.cons,consSource:'Stima generica del cantiere · non verificata per modello'};
 return {vehicle:model||a.vehicle,fuel:fuel||'non verificato',cons:null,consSource:f?'Alimentazione non indicata':'Targa non riconosciuta nel portale TK'};
}
async function costSetVehicleProfile(plate){
 if(!requireEditor()||costLookupBusy||costBusy)return;
 const generation=cloudGeneration,simulation=costDemo;try{costFleetLoaded=false;await costLoadFleet()}catch(e){return toast('Anagrafica TK non disponibile: '+e.message)}
 if(generation!==cloudGeneration||simulation!==costDemo||!canEdit())return;
 const row=costFleet.get(cplate(plate)),fuel=String(row?.fuel||'').trim().toLowerCase();
 if(fuel&&!/^(diesel|gasolio)(\s|$)/.test(fuel))return toast('Mezzo non diesel: non applicare il prezzo del gasolio.');
 if(!row&&!costDemo)return toast('Targa assente o duplicata in Gestione Mezzi TK.');
 const val=prompt('Consumo diesel in L/100 km per '+plate+' (stima gestionale o rifornimenti misurati)',row?.consumptionL100km??'');
 if(val===null)return;const cons=Number(val.replace(',','.'));if(!Number.isFinite(cons)||cons<=0||cons>100)return toast('Consumo non valido');
 const source=prompt('Fonte del dato (stima gestionale, scheda tecnica o rifornimenti misurati).',row?.consumptionSource||'');if(!source?.trim())return toast('Serve indicare la fonte');
 if(costDemo){costLocalSet('consumption:'+cplate(plate),JSON.stringify({cons,source:source.trim().slice(0,180)}));return toast('Profilo memorizzato nella simulazione. Ricalcola i trasporti.')}
 costLookupBusy=true;
 try{await window.TKCloud.setFleetConsumption(plate,cons,source);costFleetLoaded=false;toast('Profilo condiviso aggiornato in Gestione Mezzi TK. Ricalcola i trasporti per applicarlo alle giornate già acquisite.')}
 catch(e){toast('Profilo non salvato: '+e.message)}finally{costLookupBusy=false}
}
function costAutoRows(s,d,ref,profiles,legacyShares={}){
 const v=costData(s).settings,rows=costFuelRowsOriginal(s,d),dow=new Date(d+'T00:00:00Z').getUTCDay(),route=v.route;
 return rows.map(a=>{const p=profiles?.[a.plate]||{vehicle:a.vehicle,cons:null,consSource:'Profilo mezzo non acquisito',fuel:'non verificato'};
 const count=a.shareCount||legacyShares[a.plate]||(a.review?null:1);const full=v.km===null?null:a.weekly?(dow===1?v.km:dow===5?(route?.returnKm??v.km):0):v.km+(route?.returnKm??v.km);return {...a,shareCount:count,vehicle:cstr(p.vehicle||a.vehicle,100),fuel:cstr(p.fuel,60),cons:typeof p.cons==='number'&&Number.isFinite(p.cons)&&p.cons>0&&p.cons<=100?p.cons:null,consSource:cstr(p.consSource,250),nonDiesel:p.nonDiesel===true,km:full===null||!count?null:cr(full/count),price:p.nonDiesel?null:ref?.net??null,priceGross:p.nonDiesel?null:ref?.gross??null,priceSource:p.nonDiesel?'':ref?.source||'',priceReferenceDay:p.nonDiesel?null:ref?.referenceDay||ref?.day||null};
 });
}
function costLegacyShares(d,assignments){const out={};for(const a of assignments||[]){if(!a.plate||!a.review||a.shareCount)continue;const count=sites.filter(s=>(costDay(s,d).assignments||[]).some(x=>x.plate===a.plate)).length;if(count>1)out[a.plate]=count}return out}
function costProfiles(s,assignments){const v=costData(s).settings,out={};for(const a of assignments||[]){const plate=cplate(a.plate);if(plate)out[plate]=costVehicleProfile(a,v)}return out}
function costTotals(s,d){
 const t=costTotalsOriginal(s,d),a=costDay(s,d),rows=a.program&&!a.fuel?costFuelRows(s,d):null;
 if(Array.isArray(rows)){
  t.unknown=rows.filter(x=>x.km===null||x.price===null||x.cons===null).length;
  const hasActual=(a.expenses||[]).some(x=>x.status==='consuntivo'&&x.category==='Carburante');
  if(!a.fuel&&!hasActual){
   const estimate=cr(rows.reduce((z,x)=>z+(x.km!==null&&x.price!==null&&x.cons!==null?x.km*x.cons*x.price/100:0),0));
   t.plannedFuel=estimate;
   if(a.labor&&d<=romeDate()){t.fuel=estimate;t.total=cr(t.labor+t.other+t.fuel);t.pendingFuel=0}
   else t.pendingFuel=estimate;
  }
 }
 return t;
}
function costApply(s,op,by){
 if(op.type==='costRoute'||op.type==='costEnrich'){
  const ledger=costData(s);if(op.route&&ledger.settings.km===null){const route=costValidRoute(op.route);ledger.settings={...ledger.settings,km:route.km,address:route.address,route}}
  s.costLedger=ledger;
  if(op.type==='costEnrich'){
   const d=cdate(op.day),a=costDay(s,d);if(!a.program)throw Error('Nessun programma acquisito per questa data');
   if(a.fuel)throw Error('Viaggi già confermati manualmente: nessun valore sovrascritto');
   const ref=costValidRef(op.fuelRef,d)||costValidRef(a.autoFuel?.ref,d)||null;
   ledger.days[d]={...a,autoFuel:{ref,rows:costAutoRows(s,d,ref,op.profiles||Object.fromEntries((a.autoFuel?.rows||[]).map(x=>[x.plate,x])),op.legacyShares),at:new Date().toISOString()}};
  }
  if(JSON.stringify(s).length*3>850000)throw Error('Archivio vicino al limite prudenziale');
  return s;
 }
 const previousRoute=costData(s).settings.route;
 costApplyOriginal(s,op,by);
 if(previousRoute&&op.type!=='costSettings')s.costLedger.settings.route=previousRoute;
 if(previousRoute&&op.type==='costSettings'&&op.value.address===previousRoute.address&&op.value.km===previousRoute.km)s.costLedger.settings.route=previousRoute;
 if(op.type==='costProgram'){
  const d=op.day,a=costDay(s,d),ledger=s.costLedger;
  if(op.route&&ledger.settings.km===null){const route=costValidRoute(op.route);ledger.settings={...ledger.settings,km:route.km,address:route.address,route}}
  const ref=costValidRef(op.fuelRef,d);
  a.autoFuel={ref,rows:costAutoRows(s,d,ref,op.profiles),at:new Date().toISOString()};
  if(op.confirmPast===true&&d<=romeDate())a.labor={hours:a.assignments.map(x=>x.hours),extraHours:0,extraPeople:0,rate:ledger.settings.rate,at:new Date().toISOString(),by,source:'Conferma cumulativa programma'};
  ledger.days[d]=a;
  if(JSON.stringify(s).length*3>850000)throw Error('Archivio vicino al limite prudenziale');
 }
 return s;
}
// Geoapify: retry only transient errors and retain the validated geocode in this session.
async function costFetchJSON(url){
 const attempts=2;
 for(let attempt=0;attempt<attempts;attempt++){
  let retry=false,delay=900,err;
  try{
   const res=await fetch(url,{signal:AbortSignal.timeout(attempt===0?18000:25000),credentials:'omit'});
   if(res.ok)return await res.json();
   if(res.status===401||res.status===403)throw Error('Geoapify: chiave o dominio non autorizzato ('+res.status+')');
   err=Error(res.status===429?'Geoapify: limite richieste raggiunto':'Geoapify: servizio non disponibile ('+res.status+')');
   retry=res.status===408||res.status===429||res.status>=500;
   if(res.status===429){
    const header=res.headers.get('Retry-After');
    if(header){const seconds=Number(header),ms=Number.isFinite(seconds)?seconds*1000:Date.parse(header)-Date.now();if(Number.isFinite(ms)&&ms>5000)retry=false;else if(Number.isFinite(ms))delay=Math.max(delay,ms)}
   }
  }catch(e){
   if(e?.name==='TimeoutError'||e?.name==='AbortError'){err=Error('Geoapify: tempo di risposta superato');retry=true}
   else if(e instanceof TypeError){err=Error('Geoapify: connessione al servizio non riuscita');retry=true}
   else{err=e;retry=false}
  }
  if(!retry||attempt===attempts-1)throw err;
  await new Promise(resolve=>setTimeout(resolve,delay));
 }
}
async function costResolveGeocode(address,key){
 const url='https://api.geoapify.com/v1/geocode/search?'+new URLSearchParams({text:address,filter:'countrycode:it',limit:'3',format:'geojson',apiKey:key});
 const data=await costFetchJSON(url),p=data.features?.[0]?.properties;
 if(!p||!Number.isFinite(p.lat)||!Number.isFinite(p.lon)||!['building','street','amenity'].includes(p.result_type)||Number(p.rank?.confidence||0)<.6)throw Error('Indirizzo non riconosciuto con sufficiente precisione: specifica via e civico');
 const ambiguous=(data.features||[]).slice(1).some(f=>{const a=f.properties;if(!a||!Number.isFinite(a.lat)||!Number.isFinite(a.lon)||!['building','street','amenity'].includes(a.result_type))return false;return Number(a.rank?.confidence||0)>=Math.max(.6,Number(p.rank.confidence)-.04)&&Math.hypot((a.lat-p.lat)*111,(a.lon-p.lon)*85)>5});if(ambiguous)throw Error('Indirizzo ambiguo: completa via, civico e comune nei parametri del cantiere');
 return p;
}
function costGeocode(address,key){
 const cacheKey=address.trim().toLowerCase().replace(/\s+/g,' ');
 if(costGeoCache.has(cacheKey))return costGeoCache.get(cacheKey);
 const pending=costResolveGeocode(address,key).catch(e=>{if(costGeoCache.get(cacheKey)===pending)costGeoCache.delete(cacheKey);throw e});
 costGeoCache.set(cacheKey,pending);return pending;
}
async function costLookupRoute(address){
 const generation=cloudGeneration,simulation=costDemo;
 const checkSession=()=>{if(generation!==cloudGeneration||simulation!==costDemo||!canEdit())throw Error('Sessione cambiata')};
 const key=await costSharedKey();checkSession();
 const cacheKey=address.trim().toLowerCase();if(costRouteCache.has(cacheKey))return costRouteCache.get(cacheKey);
 let depot,dest;try{depot=await costGeocode(TK_DEPOT,key)}catch(e){throw Error('Capannone Viterbo: '+e.message)}try{dest=await costGeocode(address,key)}catch(e){throw Error('Destinazione '+address+': '+e.message)}
 const leg=async(a,b)=>{const u='https://api.geoapify.com/v1/routing?'+new URLSearchParams({waypoints:a.lat+','+a.lon+'|'+b.lat+','+b.lon,mode:'drive',units:'metric',apiKey:key});const x=await costFetchJSON(u),p=x.features?.[0]?.properties;if(!p||!Number.isFinite(p.distance)||p.distance<0)throw Error('Percorso non disponibile');return cr(p.distance/1000)};
 checkSession();const km=await leg(depot,dest);checkSession();const returnKm=await leg(dest,depot);checkSession();
 const route={km,returnKm,address,origin:depot.formatted,destination:dest.formatted,source:'Geoapify / OpenStreetMap',at:new Date().toISOString()};
 // Validated geocoding results are applied automatically.
 costRouteCache.set(cacheKey,route);return route;
}
let costSharedConfig=null;const costRouteIssues=new Map();
async function costSharedKey(){
 const g=cloudGeneration;if(costSharedConfig?.generation===g)return costSharedConfig.key;
 const key=await window.TKCloud.readRoutingKey();
 if(g!==cloudGeneration||!canEdit())throw Error('Sessione cambiata');
 if(typeof key!=='string'||!/^[a-zA-Z0-9_-]{10,100}$/.test(key))throw Error('Configurazione Geoapify mancante in Firebase (smart_cantieri_config / routing)');
 costSharedConfig={generation:g,key};return key;
}
function costConfigureRoute(){toast('Geoapify è configurato centralmente dal responsabile del portale. Non occorre inserire chiavi.')}

function costParseFuel(text,d){
 const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/),stamp=lines[0]||'',iso=d,italian=d.split('-').reverse().join('/');
 if(!stamp.includes(iso)&&!stamp.includes(italian)&&!stamp.includes(d.split('-').reverse().join('-')))throw Error('Data del file carburanti non verificabile');
 const head=lines.findIndex(x=>/idImpianto/i.test(x)&&/descCarburante/i.test(x)&&/isSelf/i.test(x));if(head<0)throw Error('Formato carburanti non riconosciuto');const separator=lines[head].includes('|')?'|':';',cols=lines[head].split(separator).map(x=>x.trim().toLowerCase()),id=cols.indexOf('idimpianto'),fuel=cols.indexOf('desccarburante'),price=cols.indexOf('prezzo'),self=cols.indexOf('isself');if([id,fuel,price,self].some(i=>i<0))throw Error('Colonne carburanti non riconosciute');
 const map=new Map();
 for(const l of lines.slice(head+1)){const a=l.split(separator);if(a.length<=Math.max(id,fuel,price,self)||a[fuel].trim().toLowerCase()!=='gasolio'||a[self].trim()!=='1')continue;const n=Number(a[price].replace(',','.'));if(Number.isFinite(n)&&n>=.1&&n<=10)map.set(a[id],n)}
 if(map.size<100)throw Error('Campione nazionale insufficiente');
 const gross=Math.round([...map.values()].reduce((z,n)=>z+n,0)/map.size*1000)/1000;
 return {day:d,gross,net:Math.round(gross/1.22*1000)/1000,stations:map.size,source:FUEL_SOURCE,vat:22,at:new Date().toISOString()};
}

function costStoredExactPrice(d){
 // Saved references are usable only when the actual reference date matches.
 for(const s of sites)for(const [date,a] of Object.entries(costData(s).days)){
  const r=costValidRef(a.autoFuel?.ref,date);
  if(r&&(r.referenceDay||r.day)===d)return {...r,day:d,referenceDay:d,fallback:false}
 }
 return null;
}
async function costExactDailyPrice(d){
 if(costFuelCache.has(d))return costFuelCache.get(d);
 const verified=costVerifiedPrice(d)||costStoredExactPrice(d);
 if(verified){costFuelCache.set(d,verified);return verified}
 const now=Date.now(),existing=costFuelRequests.get(d);
 if(existing&&now-existing.at<90000)return existing.promise;
 const [y,m,dd]=d.split('-'),url=FUEL_ARCHIVE+y+'/'+m+'/prezzo_alle_8-'+y+m+dd+'.csv.gz',g=cloudGeneration;
 const archive=async()=>{
  const res=await fetch(url,{signal:AbortSignal.timeout(12000),credentials:'omit'});
  if(!res.ok)throw Error('Archivio HTTP '+res.status);
  const bytes=await res.arrayBuffer();if(bytes.byteLength>15000000)throw Error('Archivio carburanti troppo grande');
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return costParseFuel(await new Response(stream).text(),d)
 };
 const direct=async()=>{
  const res=await fetch('https://www.mimit.gov.it/images/exportCSV/prezzo_alle_8.csv',{signal:AbortSignal.timeout(10000),credentials:'omit',cache:'no-store'});
  if(!res.ok)throw Error('HTTP '+res.status);
  return {...costParseFuel(await res.text(),d),source:FUEL_DIRECT_SOURCE}
 };
 const promise=(async()=>{
  // The official direct CSV contains only the latest publication, so only query
  // it for recent days. Older exact dates use the dated daily archive.
  let ref;
  if(dateIndex(romeDate())-dateIndex(d)<=2)ref=await Promise.any([direct(),archive()]);
  else ref=await archive();
  if(g!==cloudGeneration)throw Error('Sessione cambiata');
  const valid=costValidRef({...ref,referenceDay:d},d);
  if(!valid)throw Error('Prezzo non verificabile');
  costFuelCache.set(d,valid);return valid;
 })();
 costFuelRequests.set(d,{at:now,promise});
 return promise;
}
async function costDailyPrice(d,onFallback=null){
 cdate(d);if(d>romeDate())throw Error('Prezzo non disponibile per date future');
 try{return await costExactDailyPrice(d)}catch(e){}
 // Try the previous calendar day first, then the most recent prior available date.
 // No fallback is cached under the requested date, so the exact price can be retried.
 if(onFallback)onFallback(indexDate(dateIndex(d)-1));
 try{const prior=indexDate(dateIndex(d)-1),r=await costExactDailyPrice(prior);return {...r,day:d,referenceDay:prior,fallback:true}}catch(e){}
 for(let offset=2;offset<=FUEL_MAX_BACK_DAYS;offset+=3){
  const dates=Array.from({length:Math.min(3,FUEL_MAX_BACK_DAYS-offset+1)},(_,i)=>indexDate(dateIndex(d)-offset-i));
  const results=await Promise.allSettled(dates.map(costExactDailyPrice));
  const winner=results.findIndex(r=>r.status==='fulfilled');
  if(winner>=0)return {...results[winner].value,day:d,referenceDay:dates[winner],fallback:true};
 }
 throw Error('Prezzo MIMIT del '+day(d)+' e dei '+FUEL_MAX_BACK_DAYS+' giorni precedenti non disponibile');
}
function costDropHTML(kind){
 const program=kind==='program',id=program?'tkProgramDrop':'tkDocDrop',handler=program?'loadCostPrograms(this.files)':'costLoadHubDoc(this.files[0])';
 return '<label class="tk-drop" id="'+id+'" ondragover="event.preventDefault();this.classList.add(\'dragging\')" ondragleave="this.classList.remove(\'dragging\')" ondrop="costDrop(event,\''+kind+'\')"><span class="tk-drop-icon">'+(program?'↑':'＋')+'</span><strong>'+(program?'Trascina qui i programmi giornalieri':'Trascina qui fattura, ordine o bolla')+'</strong><span>oppure clicca per selezionare '+(program?'più PDF':'un PDF')+'</span><input type="file" accept=".pdf,application/pdf" '+(program?'multiple ':'')+'onchange="'+handler+'" '+(costBusy?'disabled':'')+'></label>';
}
function costDrop(e,kind){e.preventDefault();e.currentTarget.classList.remove('dragging');if(!canEdit()||costBusy)return;const files=[...e.dataTransfer.files].filter(x=>/\.pdf$/i.test(x.name)||x.type==='application/pdf');if(!files.length)return toast('Seleziona un PDF');if(kind==='program')loadCostPrograms(files);else costLoadHubDoc(files[0],currentView==='cost'?active?.id||'':'')}

function costHubCards(){
 return '<div class="tk-workflow tk-intake-hub"><div class="tk-flow-card labor tk-program-direct"><strong>Programmi giornalieri e costi automatici</strong><small>Un solo caricamento: manodopera, viaggi e gasolio per tutti i cantieri.</small>'+costDropHTML('program')+'<button class="primary" onclick="openCostImport()">Apri acquisizione programmi →</button></div><button class="tk-flow-card travel" onclick="openCostRoutes()"><strong>Trasporti e carburante</strong><small>Verifica i percorsi o aggiorna i prezzi delle giornate già acquisite.</small><span class="tk-flow-link">Apri trasporti →</span></button><div class="tk-flow-card docs tk-doc-direct"><strong>Documenti, materiali e spese</strong><small>Fatture, ordini e bolle</small>'+costDropHTML('document')+'<button onclick="openCostExpenseHub()">Inserimento manuale →</button></div></div>'
}
function openCostHub(){if(!requireEditor())return;active=null;currentView='costHub';nav('');app.innerHTML=title('Centro costi · Acquisizione','Carica i documenti una sola volta, distribuisci i dati ai cantieri','<button onclick="home()">← Dashboard</button>')+costHubCards()+costResetPanel()+'<div class="panel"><div class="row"><div><h2>Centri costi dei cantieri</h2><p class="muted">I programmi confermati vengono elaborati automaticamente. Il pulsante serve solo per aggiornare le giornate già acquisite.</p></div><button class="primary" onclick="costRefreshAllTravel()">Calcola distanza e diesel</button></div><div class="tk-site-grid">'+sites.map(s=>'<button class="tk-site-card" onclick="openCost(\''+E(s.id)+'\')"><strong>'+E(s.name)+'</strong><span>'+money(costSummary(s).total)+' · registrati</span><small>Apri centro costi →</small></button>').join('')+'</div></div>'}
function openCost(id,d='',keep=false){
 openCostDetailed(id,d,keep);if(currentView!=='cost'||!active)return;
 const s=active,x=costDay(s,costDate),t=costTotals(s,costDate),v=costData(s).settings,ref=x.autoFuel?.ref;
 const fuelRows=x.fuel?.rows||costFuelRows(s,costDate),km=fuelRows.reduce((z,a)=>z+(a.km??0),0),liters=fuelRows.reduce((z,a)=>z+(a.km===null?0:a.km*a.cons/100),0);
 const totalHours=x.labor?x.labor.hours.reduce((z,h)=>z+h,0)+x.labor.extraHours:t.hours;
 const cards='<div class="tk-workflow tk-day-cards"><button class="tk-flow-card labor" onclick="costReveal(\'labor\')"><span class="tk-flow-icon">01</span><strong>Manodopera</strong><span class="tk-big">'+money(x.labor?t.labor:t.plannedLabor)+'</span><small>'+t.people+' assegnazioni · '+timeNum(totalHours)+' ore · '+(x.labor?'Confermato':x.program?'Da confermare':'Nessun programma')+'</small><span class="tk-flow-link">Dettaglio ore →</span></button><button class="tk-flow-card travel" onclick="costReveal(\'travel\')"><span class="tk-flow-icon">02</span><strong>Trasporti e diesel</strong><span class="tk-big">'+((v.km===null||t.unknown||x.autoFuel&&!ref)&&!x.fuel&&!t.fuel?'Da completare':money(t.fuel||t.plannedFuel))+'</span><small>'+ (v.km===null?'Distanza non disponibile':timeNum(v.km)+' km andata')+' · '+timeNum(km)+' km attribuiti · '+timeNum(liters)+' l stimati</small><small>'+ costFuelRefLabel(ref)+(t.unknown?' · dati parziali':'')+'</small><span class="tk-flow-link">Calcola / dettaglio →</span></button><button class="tk-flow-card docs" onclick="costReveal(\'docs\')"><span class="tk-flow-icon">03</span><strong>Documenti e spese</strong><span class="tk-big">'+money(t.other)+'</span><small>'+(x.expenses||[]).length+' documenti · '+money(t.committed)+' impegni</small><span class="tk-flow-link">Apri documenti →</span></button></div>';
 const host=document.createElement('div');host.innerHTML=cards+(canEdit()?'<div class="panel tk-doc-wide no-print"><h2>Documenti, materiali e spese</h2><p class="muted">Carica direttamente qui il PDF: dati e cantiere suggeriti, con conferma finale.</p>'+costDropHTML('document')+'</div>':'');
 const navEl=app.querySelector('.cost-day-nav');if(navEl)navEl.after(host);
 const panels=[...app.querySelectorAll('.panel')];
 for(const p of panels){const k=p.querySelector('.eyebrow')?.textContent||'',type=k.startsWith('01 /')?'labor':k.startsWith('02 /')?'travel':k.startsWith('03 /')?'docs':'';if(!type)continue;
  const details=document.createElement('details');details.className='tk-detail panel';details.id='tkDetail'+type;const label=document.createElement('summary');label.textContent=type==='labor'?'Dettaglio manodopera':type==='travel'?'Dettaglio trasporti e carburante':'Dettaglio documenti di spesa';details.append(label);p.before(details);details.append(p);
  if(type==='travel'&&canEdit()){const tools=document.createElement('div');tools.className='toolbar no-print';tools.innerHTML='<button id="tkEnrichButton" class="primary" onclick="costRefreshAllTravel(active.id)">Calcola distanza e diesel</button><small>Geoapify / © OpenStreetMap contributors</small>'+ (v.route?'<div class="muted" style="flex-basis:100%">Percorso automatico: '+E(v.route.origin)+' → '+E(v.route.destination)+' · '+timeNum(v.route.km)+' km andata / '+timeNum(v.route.returnKm)+' km ritorno</div>':'')+'';if(v.km===null){const notice=document.createElement('div');notice.className='cost-route-notice';notice.style.flexBasis='100%';notice.innerHTML='<strong>Percorso da completare</strong><p>'+E(costRouteIssues.get(s.id)||'Premi Calcola distanza e diesel per verificare la configurazione aziendale e gli indirizzi.')+'</p>';tools.append(notice)}p.prepend(tools)}
 }
}
function costReveal(k){const e=$('tkDetail'+k);if(e){e.open=true;e.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'})}}
async function costEnrichCurrent(){
 if(!requireEditor()||!active||pendingWrites||costBusy||costLookupBusy)return;const id=active.id,d=costDate,g=cloudGeneration,s=active,v=costData(s).settings,a=costDay(s,d);let route=null,ref=a.autoFuel?.ref||null,errors=[];
 if(a.fuel)return toast('Viaggi già confermati manualmente: nessun valore sovrascritto');
 costLookupBusy=true;const btn=$('tkEnrichButton');if(btn){btn.disabled=true;btn.textContent='Elaborazione in corso…'}
 costFleetLoaded=false;try{await costLoadFleet()}catch(e){errors.push('Anagrafica TK: '+e.message)}
 try{if(v.km===null)route=await costLookupRoute(v.address||s.name)}catch(e){errors.push(e.message)}
 if(a.program&&!ref&&d<=romeDate())try{ref=await costDailyPrice(d)}catch(e){errors.push(e.message)}
 if(g!==cloudGeneration||!canEdit()){costLookupBusy=false;return}
 try{if(a.program)await queueCloud(id,{type:'costEnrich',day:d,route,fuelRef:ref,profiles:costProfiles(s,a.assignments)});else if(route)await queueCloud(id,{type:'costRoute',route});else errors.push('Nessun programma acquisito per la giornata');if(currentView==='cost'&&active?.id===id){openCost(id,d,true);costReveal('travel')}toast(errors.length?'Dati parziali: '+errors.join(' · '):'Dati di viaggio aggiornati')}catch(e){toast(e.message)}finally{costLookupBusy=false;const btn=$('tkEnrichButton');if(btn){btn.disabled=false;btn.textContent='Calcola distanza e diesel del giorno'}}
}
function openCostRoutes(){if(!requireEditor())return;active=null;currentView='costRoutes';nav('');app.innerHTML=title('Trasporti e carburante','Calcola il percorso una sola volta per cantiere','<button onclick="openCostHub()">← Acquisizione</button><button class="primary" onclick="costRefreshAllTravel()">Calcola distanza e diesel</button>')+'<div class="panel"><p>Origine: '+E(TK_DEPOT)+'. Il percorso viene calcolato automaticamente quando si importano i programmi. Il gasolio è ricercato per data del programma, oppure per l’ultima data precedente disponibile; il costo resta una stima.</p><div class="tk-site-grid">'+sites.map(s=>{const v=costData(s).settings;return '<button class="tk-site-card" onclick="openCost(\''+E(s.id)+'\');costReveal(\'travel\')"><strong>'+E(s.name)+'</strong><span>'+(v.km===null?'Percorso da calcolare':timeNum(v.km)+' km andata')+'</span><small>Apri trasporti →</small></button>'}).join('')+'</div><p class="muted">Routing: Geoapify / © OpenStreetMap contributors. <a href="https://www.geoapify.com/" target="_blank" rel="noopener">Geoapify</a></p></div>'}
/* V4.9 — single-confirmation, animated document intake. */
const COST_INTAKE_STAGES=[
 ['pdf','Lettura dei PDF','Date, dipendenti, cantieri e mezzi'],
 ['labor','Manodopera','Ore e costo orario di produzione'],
 ['routes','Percorsi e consumi','Distanze reali e profili dei mezzi'],
 ['fuel','Prezzo del gasolio','MIMIT per data, con riferimento precedente'],
 ['save','Salvataggio','Imputazione alle schede dei cantieri']
];
function costNewIntake(){
 return {mode:'select',files:[],errors:[],warnings:[],stage:0,percent:0,detail:'',result:null};
}
function costIntakeProgress(stage,percent,detail){
 costIntake.stage=stage;costIntake.percent=Math.max(costIntake.percent,Math.min(99,Math.round(percent)));costIntake.detail=detail;
 if(currentView!=='costImport')return;
 const view=$('tkIntakeProgress');
 if(!view){renderCostImport();return}
 const bar=$('tkIntakeBar');if(bar){bar.style.width=costIntake.percent+'%';bar.parentElement.setAttribute('aria-valuenow',String(costIntake.percent))}
 const pct=$('tkIntakePct');if(pct)pct.textContent=costIntake.percent+'%';
 const title=$('tkIntakePhase');if(title)title.textContent=COST_INTAKE_STAGES[stage][1];
 const msg=$('tkIntakeMessage');if(msg)msg.textContent=detail;
 view.querySelectorAll('[data-intake-step]').forEach((el,i)=>{el.dataset.state=i<stage?'done':i===stage?'active':'waiting';el.querySelector('.tk-intake-step-icon').textContent=i<stage?'✓':i===stage?'•':'·'});
}
function costIntakeProgressHTML(){
 const p=costIntake;
 return '<section class="panel tk-intake-process" id="tkIntakeProgress" aria-busy="true"><div class="tk-intake-cinema" aria-hidden="true"><div class="tk-intake-halo"></div><div class="tk-intake-orbit tk-intake-orbit-a"></div><div class="tk-intake-orbit tk-intake-orbit-b"></div><div class="tk-intake-core"><span class="tk-intake-paper"></span><span class="tk-intake-scan"></span></div><i class="tk-intake-dot a"></i><i class="tk-intake-dot b"></i><i class="tk-intake-dot c"></i></div><div class="tk-intake-progress-content"><div class="tk-intake-status"><span>Elaborazione automatica</span><strong id="tkIntakePct">'+p.percent+'%</strong></div><h2 id="tkIntakePhase">'+COST_INTAKE_STAGES[p.stage][1]+'</h2><p id="tkIntakeMessage" role="status" aria-live="polite">'+E(p.detail||'Preparazione…')+'</p><div class="tk-intake-progressbar" role="progressbar" aria-label="Avanzamento acquisizione" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+p.percent+'"><span id="tkIntakeBar" style="width:'+p.percent+'%"></span></div><div class="tk-intake-steps">'+COST_INTAKE_STAGES.map((x,i)=>'<div data-intake-step="'+i+'" data-state="'+(i<p.stage?'done':i===p.stage?'active':'waiting')+'"><span class="tk-intake-step-icon">'+(i<p.stage?'✓':i===p.stage?'•':'·')+'</span><div><strong>'+x[1]+'</strong><small>'+x[2]+'</small></div></div>').join('')+'</div><p class="tk-intake-note">Mantieni aperta questa pagina fino alla conferma del salvataggio.</p></div></section>';
}
function costRemoveStaged(i){if(costBusy)return;costIntake.files.splice(i,1);renderCostImport()}
function costRestartIntake(){if(costBusy)return;costIntake=costNewIntake();costPrograms=[];costAliases={};costConfirmPast=false;renderCostImport()}
function costIntakeErrors(errors){
 return errors.length?'<div class="tk-intake-notice"><strong>Da verificare</strong><ul>'+[...new Set(errors)].map(x=>'<li>'+E(x)+'</li>').join('')+'</ul></div>':'';
}
function costIntakeResultHTML(){
 const r=costIntake.result,partial=r.issues.length>0;
 return '<section class="panel tk-intake-result"><div class="tk-intake-complete'+(partial?' partial':'')+'">'+(partial?'!':'✓')+'</div><h2>'+(partial?'Programmi salvati con segnalazioni':'Acquisizione completata')+'</h2><p>'+r.days+' giornate · '+r.sites+' cantieri · '+r.sheets+' schede giornaliere salvate'+(costDemo?' in modalità prova':' in Firebase')+'.</p><div class="tk-intake-stats"><div><small>Ore da programma</small><strong>'+timeNum(r.hours)+' h</strong></div><div><small>Manodopera confermata</small><strong>'+money(r.labor)+'</strong></div><div><small>Diesel stimato imputato'+(partial?' (dati disponibili)':'')+'</small><strong>'+money(r.fuel)+'</strong></div><div><small>Costi previsionali futuri</small><strong>'+money(r.forecast)+'</strong></div></div><p class="tk-intake-note">I costi del carburante sono stime nette IVA. Le spese effettive sostituiscono la stima.</p>'+(r.fallbacks.length?'<div class="tk-intake-fallback"><strong>Prezzi di riferimento precedenti utilizzati</strong>'+r.fallbacks.map(x=>'<div>'+E(day(x.day))+' → '+E(day(x.referenceDay))+' · '+x.gross.toFixed(3)+' €/l lordo</div>').join('')+'</div>':'')+costIntakeErrors(r.issues)+'<div class="toolbar tk-intake-actions"><button class="primary" onclick="openCostHub()">Vai ai centri costi</button><button onclick="costRestartIntake()">Carica altri programmi</button></div></section>';
}
function renderCostImport(){
 if(currentView!=='costImport')return;
 const p=costIntake,header=title('Programmi giornalieri','Acquisizione automatica dei costi di produzione','<button onclick="openCostHub()">← Acquisizione</button>');
 if(p.mode==='running'){app.innerHTML=header+costIntakeProgressHTML();return}
 if(p.mode==='result'&&p.result){app.innerHTML=header+costIntakeResultHTML();return}
 if(p.mode==='review'){
  const aliases=[...new Set(costPrograms.flatMap(x=>x.assignments.flatMap(a=>cparts(a.site))))].sort();window._tkCostAliases=aliases;
  const unresolved=aliases.filter(a=>!costAliases[ckey(a)]),invalid=aliases.filter(a=>costAliases[ckey(a)]&&costAliases[ckey(a)]!=='skip'&&!sites.some(s=>s.id===costAliases[ckey(a)]));
  let plan;try{plan=costProgramPlan(costPrograms,costAliases)}catch(e){plan={plans:[],excluded:[],error:e.message}}
  const reviewErrors=[...p.errors,...(plan.error?[plan.error]:[]),...(!plan.plans.length&&!plan.error?['Nessun cantiere importabile: associa almeno un nome del programma a un cantiere.']:[])];
  app.innerHTML=header+'<section class="panel tk-intake-review"><h2>Controllo dei programmi</h2><p>Controlla le corrispondenze suggerite. Puoi proseguire anche lasciando nomi non associati: le relative quote non saranno imputate a nessun cantiere.</p>'+costIntakeErrors(reviewErrors)+(unresolved.length?'<div class="notice"><strong>'+unresolved.length+' nomi non associati:</strong> '+E(unresolved.join(', '))+'. Verranno saltati solo per questa acquisizione, a meno che tu non scelga un cantiere. Le quote dei cantieri riconosciuti saranno comunque salvate.</div>':'')+(aliases.length?'<div class="tablewrap"><table><thead><tr><th>Nome nel PDF</th><th>Cantiere nel portale</th></tr></thead><tbody>'+aliases.map((a,i)=>'<tr><td>'+E(a)+'</td><td><select aria-label="Associazione '+E(a)+'" onchange="setCostAlias('+i+',this.value)"><option value="">Non associato</option><option value="skip" '+(costAliases[ckey(a)]==='skip'?'selected':'')+'>Escludi (fuori perimetro)</option>'+sites.map(s=>'<option value="'+E(s.id)+'" '+(costAliases[ckey(a)]===s.id?'selected':'')+'>'+E(s.name)+'</option>').join('')+'</select></td></tr>').join('')+'</tbody></table></div>':'')+ (p.warnings.length?'<details><summary>Avvertenze di lettura ('+p.warnings.length+')</summary><ul>'+p.warnings.map(x=>'<li>'+E(x)+'</li>').join('')+'</ul></details>':'')+'<p>'+costPrograms.length+' PDF letti · '+plan.plans.length+' schede da acquisire · '+plan.excluded.length+' righe/quote non attribuite ('+timeNum(cr(plan.excluded.reduce((n,a)=>n+a.hours,0)))+' h).</p><div class="toolbar"><button class="primary" '+(!plan.plans.length||plan.error||invalid.length?'disabled':'')+' onclick="commitCostPrograms()">Conferma e continua</button><button onclick="costRestartIntake()">Seleziona altri PDF</button></div></section>';return
 }
 const list=p.files;
 app.innerHTML=header+'<section class="panel tk-intake-select"><div class="tk-intake-heading"><h2>Carica il programma giornaliero</h2><p>Seleziona uno o più PDF. Alla conferma, il sistema legge le ore, calcola il costo del personale e dei viaggi e salva automaticamente le schede.</p></div>'+costDropHTML('program')+(list.length?'<div class="tk-intake-files">'+list.map((f,i)=>'<div class="tk-intake-file"><span class="tk-intake-file-badge">PDF</span><div><strong>'+E(f.name)+'</strong><small>'+Math.max(1,Math.round(f.size/1024))+' KB</small></div><button class="small" type="button" aria-label="Rimuovi '+E(f.name)+'" onclick="costRemoveStaged('+i+')">Rimuovi</button></div>').join('')+'</div>':'')+costIntakeErrors(p.errors)+'<div class="tk-intake-confirm"><p>Con la conferma, le ore indicate nei programmi di oggi e delle date passate vengono registrate come confermate (8 ore se il PDF non le specifica, con segnalazione). Le date future restano previsionali. Il diesel rimane una stima.</p><button class="primary" '+(!list.length||costBusy?'disabled':'')+' onclick="costStartIntake()">Conferma e acquisisci'+(list.length?' · '+list.length+' PDF':'')+' →</button></div></section>';
}
async function costStartIntake(){
 if(!requireEditor()||costBusy||pendingWrites||costLookupBusy||!costIntake.files.length)return;
 const p=costIntake,g=cloudGeneration,simulation=costDemo,valid=()=>p===costIntake&&g===cloudGeneration&&simulation===costDemo&&canEdit();
 p.mode='running';p.errors=[];p.warnings=[];p.percent=0;p.stage=0;p.detail='Preparazione dei documenti…';costBusy=true;costPrograms=[];costAliases={};costConfirmPast=true;renderCostImport();
 cloudStatus('Lettura programmi in corso…');
 try{
  await new Promise(r=>setTimeout(r,25));
  for(let i=0;i<p.files.length;i++){
   if(!valid())return;const file=p.files[i];
   costIntakeProgress(0,Math.floor(i/p.files.length*25),'PDF '+(i+1)+' di '+p.files.length+' · '+file.name);
   try{
    const doc=await costReadPDF(file,(page,total)=>{if(valid())costIntakeProgress(0,Math.floor((i+page/total)/p.files.length*25),'PDF '+(i+1)+' di '+p.files.length+' · pagina '+page+' / '+total)});
    if(!valid())return;const program=parseCostProgram(doc);
    costPrograms.push(program);p.warnings.push(...program.warnings.map(x=>day(program.day)+': '+x));
   }catch(e){if(valid())p.errors.push(file.name+': '+e.message)}
  }
  if(!valid())return;
  for(const program of costPrograms)for(const a of program.assignments)for(const alias of cparts(a.site))costAliases[ckey(alias)]=costSavedAlias(alias)||costMatch(alias);
  p.percent=25;
  let plan;try{plan=costProgramPlan(costPrograms,costAliases)}catch(e){p.errors.push(e.message)}
  if(!costPrograms.length||p.errors.length||!plan?.plans.length||Object.values(costAliases).some(id=>!id)){p.mode='review';return}
 }finally{
  if(valid()){costBusy=false;if(p.mode!=='running'){cloudStatus('Firebase · '+(cloudCached?'dati in cache':'connesso'));renderCostImport()}}
 }
 if(valid()&&p.mode==='running')await commitCostPrograms();
}
async function costLimitedMap(list,limit,worker){
 let next=0;await Promise.all(Array.from({length:Math.min(limit,list.length)},async()=>{while(next<list.length){const i=next++;await worker(list[i],i)}}))
}
async function costReadWithTimeout(fn,ms=12000){
 let timer;try{return await Promise.race([Promise.resolve().then(fn),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Tempo di attesa superato')),ms)})])}finally{clearTimeout(timer)}
}
async function commitCostPrograms(){
 if(!requireEditor()||costBusy||pendingWrites||costLookupBusy)return;
 const p=costIntake,g=cloudGeneration,simulation=costDemo,valid=()=>p===costIntake&&g===cloudGeneration&&simulation===costDemo&&canEdit();
 if(!['running','review'].includes(p.mode))return;
 let plan;
 try{
  plan=costProgramPlan(costPrograms,costAliases);
  if(!plan.plans.length)throw Error('Nessuna scheda da acquisire');
  if(plan.plans.length>400||sites.length>200)throw Error('Importazione troppo estesa: suddividi i PDF');
 }catch(e){p.mode='review';p.errors.push(e.message);renderCostImport();return}
 costFuelRequests.clear();
 const errors=[...p.errors.filter(x=>!x.startsWith('Importazione non eseguita:')),...p.warnings],routes=new Map(),refs=new Map();
 if(plan.excluded.length){
  const groups=new Map();
  for(const a of plan.excluded){const k=a.site+' · '+a.reason;const x=groups.get(k)||{count:0,hours:0};x.count++;x.hours+=a.hours;groups.set(k,x)}
  errors.push('Quote non imputate: '+plan.excluded.length+' · '+timeNum(cr(plan.excluded.reduce((n,a)=>n+a.hours,0)))+' h. '+[...groups].map(([k,x])=>k+' ('+x.count+' quote, '+timeNum(cr(x.hours))+' h)').join('; ')+'.');
 }
 const ids=[...new Set(plan.plans.map(x=>x.id))],dates=[...new Set(plan.plans.map(x=>x.day))],allIds=sites.map(s=>s.id);
 p.mode='running';p.stage=1;p.percent=Math.max(26,p.percent);p.detail='Calcolo delle ore e dei costi per '+plan.plans.length+' schede…';costBusy=true;pendingWrites++;renderCostImport();cloudStatus('Elaborazione programmi in corso…');
 try{
  await new Promise(r=>setTimeout(r,25));
  if(!valid())return;
  costIntakeProgress(1,32,'Ore ripartite per cantiere; costo orario applicato');
  // Fleet lookup failure must not discard labor costs.
  costFleetLoaded=false;try{await costReadWithTimeout(costLoadFleet)}catch(e){if(valid())errors.push('Anagrafica TK non disponibile: '+e.message)}
  if(!valid())return;
  costIntakeProgress(2,36,'Controllo percorsi già memorizzati e distanze stradali');
  let routingReady=true;
  const missing=ids.filter(id=>costData(sites.find(s=>s.id===id)).settings.km===null);
  if(missing.length)try{await costReadWithTimeout(costSharedKey)}catch(e){routingReady=false;if(valid()){errors.push(e.message);for(const id of missing)costRouteIssues.set(id,e.message)}}
  if(!valid())return;
  let routeDone=0;
  await costLimitedMap(ids,3,async id=>{
   if(!valid())return;
   const s=sites.find(x=>x.id===id),v=costData(s).settings;
   if(v.km===null&&routingReady)try{const route=await costLookupRoute(v.address||s.name);if(!valid())return;routes.set(id,route);costRouteIssues.delete(id)}catch(e){if(valid()){costRouteIssues.set(id,e.message);errors.push(s.name+': '+e.message)}}
   if(valid()){routeDone++;costIntakeProgress(2,36+28*routeDone/ids.length,'Percorsi verificati '+routeDone+' / '+ids.length+' · '+s.name)}
  });
  if(!valid())return;
  costIntakeProgress(3,65,'Ricerca del prezzo del gasolio per ogni data');
  let fuelDone=0;
  // Sequential by date to reuse exact and prior-day fetches across all PDFs.
  for(const d of dates.sort()){
   if(!valid())return;
   if(d<=romeDate())try{
    costIntakeProgress(3,65+22*fuelDone/dates.length,'Ricerca MIMIT · '+day(d));
    const ref=await costDailyPrice(d,prior=>{if(valid())costIntakeProgress(3,65+22*fuelDone/dates.length,'Prezzo del '+day(d)+' non disponibile; ricerca dal '+day(prior))});
    if(!valid())return;refs.set(d,ref);
   }catch(e){if(valid())errors.push(day(d)+': '+e.message)}
   if(valid()){fuelDone++;costIntakeProgress(3,65+22*fuelDone/dates.length,'Date verificate '+fuelDone+' / '+dates.length)}
  }
  if(!valid())return;
  const plans=plan.plans.map(a=>({...a,route:routes.get(a.id)||null,fuelRef:refs.get(a.day)||null,profiles:costProfiles(sites.find(s=>s.id===a.id),a.assignments),confirmPast:true}));
  costIntakeProgress(4,91,'Salvataggio delle '+plans.length+' schede nell’archivio…');
  const updated=await window.TKCloud.importCostPrograms(plans,allIds);
  if(!valid())return;
  for(const s of updated){const i=cloudRows.findIndex(x=>x.id===s.id);if(i>=0)cloudRows[i]=normalizeSite(s);else cloudRows.push(normalizeSite(s))}
  sites=cloudRows.map(s=>normalizeSite(sanitize(s)));
  const result={days:dates.length,sites:ids.length,sheets:plans.length,hours:0,labor:0,fuel:0,forecast:0,issues:errors,fallbacks:[...refs.values()].filter(r=>r.fallback)};
  for(const a of plans){
   const s=sites.find(z=>z.id===a.id),t=costTotals(s,a.day);
   result.hours+=t.hours;result.labor+=t.labor;result.fuel+=t.fuel;result.forecast+=t.pendingLabor+t.pendingFuel;
   if(t.noPlate)result.issues.push(s.name+' · '+day(a.day)+': '+t.noPlate+' assegnazioni senza targa.');
   if(t.unknown&&a.day<=romeDate())result.issues.push(s.name+' · '+day(a.day)+': '+t.unknown+' mezzi con distanza, consumo o prezzo da verificare.');
  }
  try{costSaveAliases()}catch(e){}
  costPrograms=[];costAliases={};costConfirmPast=false;refreshNeeded=true;p.result=result;p.mode='result';p.percent=100;p.files=[];
  toast(result.issues.length?'Programmi salvati con segnalazioni':'Programmi e costi acquisiti');
 }catch(e){
  if(valid()){p.mode='review';p.errors.push('Importazione non eseguita: '+e.message);p.percent=25;toast('Importazione non eseguita')}
 }finally{
  if(valid()){costBusy=false;pendingWrites--;cloudStatus('Firebase · '+(cloudCached?'dati in cache':'connesso'));renderCostImport();refreshCloudView(true)}
 }
}

function extractCostExpense(doc){
 const a=extractCostExpenseOriginal(doc),lines=doc.pages.flatMap(pdfRows).map(x=>x.text),txt=lines.join('\n');
 const supplier=(lines.find(x=>/^\s*(?:fornitore|cedente|prestatore|ragione sociale)\s*:/i.test(x))||'').replace(/^\s*[^:]+:\s*/,'').trim();
 const dateHits=[...txt.matchAll(/(?:data\s+(?:documento|fattura|ordine|preventivo)|data)\s*:?\s*(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/gi)].map(m=>m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0')).filter(d=>dateIndex(d)!==null);
 const dates=[...new Set(dateHits)],key=' '+ckey(txt)+' ';
 const hits=sites.filter(s=>[s.code,costData(s).settings.address,s.name,...[s.name,costData(s).settings.address].map(v=>String(v||'').split(',')[0])].some(v=>ckey(v).length>=5&&key.includes(' '+ckey(v)+' ')));
 const categories=[['Carburante',/\b(?:gasolio|diesel|carburante)\b/i],['Noleggi',/\b(?:noleggio|locazione)\b/i],['Subappalti',/\b(?:subappalto|subappaltatore)\b/i],['Trasporti / pedaggi',/\b(?:pedaggio|trasporto merci)\b/i],['Materiali',/\b(?:materiali edili|cemento|malta|intonaco|calcestruzzo|laterizi)\b/i]].filter(x=>x[1].test(txt));
 return {...a,supplier,date:dates.length===1?dates[0]:'',siteId:hits.length===1?hits[0].id:'',category:categories.length===1?categories[0][0]:'Altro',description:doc.file.replace(/\.pdf$/i,'')};
}
function openCostExpenseHub(){if(!requireEditor()||costBusy)return;costHubDocSite='';active=null;currentView='costExpense';nav('');costHubDoc=null;renderCostExpenseHub()}
function renderCostExpenseHub(){
 if(currentView!=='costExpense')return;const a=costHubDoc;
 app.innerHTML=title('Acquisisci documento di spesa','Un documento, un cantiere, una registrazione verificata','<button onclick="openCostHub()">← Acquisizione</button>')+'<div class="panel">'+costDropHTML('document')+'<p class="muted">PDF con testo selezionabile. Le scansioni e le fotografie richiedono ancora OCR. Il documento originale non viene archiviato.</p><p id="tkDocStatus" aria-live="polite">'+(costBusy?'Lettura in corso…':a?'Documento elaborato: verifica i campi suggeriti.':'')+'</p></div>'+
 '<div class="panel"><h2>Imputazione al cantiere</h2><form onsubmit="costCommitHubDoc(event)"><div class="fields"><div><label>Cantiere</label><select required id="tkDocSite"><option value="">Seleziona cantiere</option>'+sites.map(s=>'<option value="'+E(s.id)+'" '+((a?.siteId||costHubDocSite)===s.id?'selected':'')+'>'+E(s.name)+'</option>').join('')+'</select></div>'+cfield('Data del documento / spesa','tkDocDate',a?.date||'','date','required')+cfield('Descrizione','tkDocDesc',a?.description||'','text','required')+cfield('Fornitore','tkDocSupplier',a?.supplier||'')+cfield('Numero documento','tkDocNumber',a?.number||'')+'<div><label>Tipologia</label><select id="tkDocKind">'+['Spesa manuale','Fattura','Bolla / DDT','Ordine','Preventivo','Scontrino'].map(k=>'<option '+(a?.kind===k?'selected':'')+'>'+k+'</option>').join('')+'</select></div><div><label>Stato</label><select id="tkDocState"><option value="consuntivo">Costo effettivo</option><option value="impegno" '+(['Ordine','Bolla / DDT'].includes(a?.kind)?'selected':'')+'>Impegno</option><option value="preventivo" '+(a?.kind==='Preventivo'?'selected':'')+'>Preventivo</option></select></div><div><label>Categoria</label><select id="tkDocCategory">'+['Altro','Materiali','Subappalti','Noleggi','Trasporti / pedaggi','Carburante'].map(k=>'<option '+(a?.category===k?'selected':'')+'>'+k+'</option>').join('')+'</select></div>'+cfield('Imponibile IVA esclusa (€)','tkDocAmount',a?.amount??'','number','required min="0" step=".01"')+'</div><p class="muted">I campi non riconosciuti rimangono vuoti. Per collegare una fattura a un impegno già registrato usa il dettaglio del cantiere.</p><button class="primary" type="submit" '+(costBusy?'disabled':'')+'>Conferma e salva sul cantiere</button></form></div>';
}
async function costLoadHubDoc(file,siteId=''){if(!requireEditor()||costBusy||!file)return;const g=cloudGeneration;costHubDocSite=siteId||(currentView==='cost'?active?.id||'':'');active=null;currentView='costExpense';nav('');costBusy=true;costHubDoc=null;renderCostExpenseHub();try{const a=extractCostExpense(await costReadPDF(file));if(g===cloudGeneration&&currentView==='costExpense'){if(a.siteId&&costHubDocSite&&a.siteId!==costHubDocSite)toast('Il documento indica un altro cantiere: verifica la destinazione.');costHubDoc=a}}catch(e){if(g===cloudGeneration)toast('Lettura non riuscita: '+e.message)}finally{if(g===cloudGeneration){costBusy=false;renderCostExpenseHub()}}}
async function costCommitHubDoc(e){
 e.preventDefault();if(!requireEditor()||pendingWrites||costBusy)return;
 try{const id=cinput('tkDocSite'),d=cdate(cinput('tkDocDate')),kind=cinput('tkDocKind'),status=cinput('tkDocState');if(!sites.some(s=>s.id===id))throw Error('Seleziona il cantiere');if(status==='consuntivo')cdate(d,true);if(kind==='Ordine'&&status==='consuntivo'&&!confirm('Confermi che il costo è effettivamente sostenuto?'))return;
 const expense={id:uid(),description:cinput('tkDocDesc'),supplier:cinput('tkDocSupplier'),number:cinput('tkDocNumber'),kind,category:cinput('tkDocCategory'),status,amount:cval('tkDocAmount'),file:costHubDoc?.file||'',hash:costHubDoc?.hash||''};
 if(expense.hash&&sites.some(s=>Object.values(costData(s).days).some(a=>(a.expenses||[]).some(x=>x.hash===expense.hash))))throw Error('PDF già presente in un centro costi');
 await queueCloud(id,{type:'costExpense',day:d,expense});sites=cloudRows.map(s=>normalizeSite(sanitize(s)));costHubDoc=null;openCost(id,d);toast('Documento contabilizzato nel cantiere selezionato')
 }catch(e){toast(e.message)}
}

async function costNewRoute(id){
 const g=cloudGeneration,s=sites.find(x=>x.id===id);if(!s||!canEdit()||costData(s).settings.km!==null)return;
 try{const route=await costLookupRoute(costData(s).settings.address||s.name);if(g===cloudGeneration&&canEdit()&&!costDemo)await queueCloud(id,{type:'costRoute',route})}catch(e){if(g===cloudGeneration)toast('Cantiere registrato. Percorso da verificare nel centro costi.')}
}

async function costRefreshAllTravel(siteId=''){
 if(!requireEditor()||pendingWrites||costBusy||costLookupBusy)return;
 const generation=cloudGeneration,simulation=costDemo,ids=sites.filter(s=>!siteId||s.id===siteId).map(s=>s.id),errors=[],refs=new Map();let changed=0;
 costLookupBusy=true;costFuelRequests.clear();cloudStatus('Aggiornamento trasporti in corso…');
 const valid=()=>generation===cloudGeneration&&simulation===costDemo&&cloudReady&&canEdit();
 try{
  costFleetLoaded=false;try{await costLoadFleet()}catch(e){errors.push('Anagrafica TK: '+e.message)}
  let routingReady=true;if(ids.some(id=>{const s=sites.find(x=>x.id===id);return s&&costData(s).settings.km===null}))try{await costSharedKey()}catch(e){routingReady=false;errors.push(e.message);for(const id of ids)costRouteIssues.set(id,e.message)}
  for(const id of ids){
   if(!valid())return;const s=sites.find(x=>x.id===id);if(!s)continue;
   const days=Object.entries(costData(s).days).filter(([d,a])=>a.program&&!a.fuel);
   if(!days.length)continue;
   const v=costData(s).settings;let route=null;
   if(v.km===null&&routingReady)try{route=await costLookupRoute(v.address||s.name);costRouteIssues.delete(id)}catch(e){costRouteIssues.set(id,e.message);errors.push(s.name+': '+e.message)}
   for(const [d,a] of days){
    if(!valid())return;let ref=costValidRef(a.autoFuel?.ref,d);
    if(d<=romeDate()){
     if(!refs.has(d)){try{refs.set(d,await costDailyPrice(d))}catch(e){refs.set(d,null);errors.push(day(d)+': '+e.message)}}
     ref=refs.get(d)||ref;
    }
    if(!valid())return;
    try{await queueCloud(id,{type:'costEnrich',day:d,route,fuelRef:ref,profiles:costProfiles(s,a.assignments),legacyShares:costLegacyShares(d,a.assignments)});changed++}catch(e){errors.push(s.name+' · '+day(d)+': '+e.message)}
   }
  }
  if(valid()){if(currentView==='costRoutes')openCostRoutes();else if(currentView==='costHub')openCostHub();else if(currentView==='cost'&&active){openCost(active.id,costDate,true);costReveal('travel')}toast(changed+' schede trasporti aggiornate');if(errors.length)alert('Schede aggiornate: '+changed+'\nDati da completare:\n'+[...new Set(errors)].join('\n'))}
 }finally{if(generation===cloudGeneration){costLookupBusy=false;cloudStatus(cloudCached?'Offline · dati in cache':'Firebase connesso')}}
}

function costProgramOwned(a,user){
 const identities=[user?.uid,user?.email].filter(Boolean).map(x=>String(x).toLowerCase());
 const own=x=>x&&identities.includes(String(x.by||'').toLowerCase());
 return !!a?.program&&own(a.program)&&(!a.labor||own(a.labor))&&(!a.fuel||own(a.fuel));
}
function costProgramFingerprint(a){const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;return JSON.stringify(canonical([a.program||null,a.assignments||[],a.labor||null,a.fuel||null,a.autoFuel||null]))}
function costResetCandidates(rows,user){
 return rows.flatMap(s=>Object.entries(costData(s).days).filter(([d,a])=>costProgramOwned(a,user)).map(([d,a])=>({id:s.id,name:s.name,day:d,file:a.program.file||'PDF',expected:costProgramFingerprint(a),backup:{program:a.program,assignments:a.assignments||[],labor:a.labor||null,fuel:a.fuel||null,autoFuel:a.autoFuel||null}}))).sort((a,b)=>a.day.localeCompare(b.day)||a.name.localeCompare(b.name));
}
function costRemoveImported(s,entry,user){
 const ledger=costData(s),d=cdate(entry.day),a=ledger.days[d];
 if(!costProgramOwned(a,user)||costProgramFingerprint(a)!==entry.expected)throw Error('Programma modificato o non appartenente al tuo account: '+s.name+' · '+d);
 const next={...a,assignments:[]};for(const k of ['program','labor','fuel','autoFuel'])delete next[k];
 if(Object.keys(next).every(k=>k==='assignments'||k==='expenses')&&!(next.expenses||[]).length)delete ledger.days[d];else ledger.days[d]=next;
 s.costLedger=ledger;return s;
}
let costResetList=[];
function costResetPanel(){
 if(costDemo||!canEdit())return '';
 costResetList=costResetCandidates(sites,cloudUser);
 const others=sites.reduce((n,s)=>n+Object.values(costData(s).days).filter(a=>a.program&&!costProgramOwned(a,cloudUser)).length,0);
 return '<details class="panel no-print"><summary><b>Gestione importazioni · annulla programmi caricati per errore</b></summary><p class="muted">Rimuove solo i programmi del tuo account selezionati, ore e trasporti associati. Mantiene spese, cantieri, avanzamenti, configurazione e percorsi già acquisiti. '+others+' schede di altri utenti o con conferme di altri utenti escluse.</p>'+(costResetList.length?'<div class="tablewrap"><table><thead><tr><th>Rimuovi</th><th>Data</th><th>Cantiere</th><th>File</th></tr></thead><tbody>'+costResetList.map((x,i)=>'<tr><td><input type="checkbox" class="tk-reset-program" data-index="'+i+'" aria-label="Seleziona programma"></td><td>'+day(x.day)+'</td><td>'+E(x.name)+'</td><td>'+E(x.file)+'</td></tr>').join('')+'</tbody></table></div><div class="toolbar"><button onclick="costResetSelect(false)">Deseleziona tutti</button><button onclick="costResetSelect(true)">Seleziona tutti</button><button class="danger" onclick="costResetImported()">Rimuovi programmi selezionati</button></div>':'<p>Nessun programma rimovibile del tuo account.</p>')+'</details>';
}
function costResetSelect(v){for(const x of document.querySelectorAll('.tk-reset-program'))x.checked=v}
async function costResetImported(){
 if(!requireEditor()||costDemo||costBusy||pendingWrites||costLookupBusy)return;
 const entries=[...document.querySelectorAll('.tk-reset-program:checked')].map(x=>costResetList[Number(x.dataset.index)]).filter(Boolean);
 if(!entries.length)return toast('Seleziona almeno un programma.');
 if(!confirm('Eliminare '+entries.length+' schede giornaliere REALI del tuo account? Saranno rimossi i programmi, le ore e i viaggi associati. Le spese indipendenti e gli avanzamenti restano. Verrà scaricato un backup JSON prima della rimozione.'))return;
 const g=cloudGeneration;
 try{download('TEKNO-backup-programmi-'+romeDate()+'.json',JSON.stringify({type:'cost-program-reset-backup',at:new Date().toISOString(),entries},null,2),'application/json')}catch(e){return toast('Backup non generato: nessuna rimozione eseguita')}
 costBusy=true;pendingWrites++;cloudStatus('Rimozione programmi selezionati…');
 try{
  const result=await window.TKCloud.resetImportedPrograms(entries.map(({id,day,expected})=>({id,day,expected})));
  if(g!==cloudGeneration)return;for(const s of result){const i=cloudRows.findIndex(x=>x.id===s.id);if(i>=0)cloudRows[i]=normalizeSite(s)}
  sites=cloudRows.map(s=>normalizeSite(sanitize(s)));openCostHub();toast(entries.length+' schede rimosse. Spese e avanzamenti conservati.');
 }catch(e){if(g===cloudGeneration)toast('Nessuna rimozione eseguita: '+e.message)}
 finally{if(g===cloudGeneration){costBusy=false;pendingWrites--;cloudStatus(cloudCached?'Offline · dati in cache':'Firebase connesso');refreshCloudView()}}
}
