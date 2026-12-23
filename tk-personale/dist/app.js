import {firebaseConfig,expectedPersonnelProjectId} from "./config.js";
import {TYPES,STATUS,validate,period,formatDate,today,csvCell,activeOn,normalizeProfile,canSubmit,canDecide,loginEmail} from "./domain.mjs?v=20261223-2";
import {makeSignaturePad,rasterizeSignature,signatureValid,hasEmployeeSignature,hasDecisionSignature,signatureLabel} from "./signature-v1.mjs?v=2";
import {renderDocument} from "./document-v1.mjs?v=3";
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const root=$("root"),logout=$("logout"),dialog=$("decision-dialog");
const users={worker:{uid:"demo-operaio",name:"Mario Rossi",role:"employee",active:true,code:"TK-DEMO"},admin:{uid:"demo-admin",name:"Amministratore",role:"admin",active:true}};
const offset=(d,n)=>{let x=new Date(d+"T12:00:00Z");x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const start=today();
const sample=(id,uid,name,type,a,b,status,extras={})=>({...{id,employeeId:uid,employeeName:name,type,startDate:a,endDate:b,startTime:"",endTime:"",note:"",status,createdAt:new Date(),decisionAt:status==="pending"?null:new Date(),decisionBy:status==="pending"?null:"demo-admin",decisionName:status==="pending"?null:"Amministratore",reason:""},...extras});
let demoRecords=[
sample("demo-1","demo-operaio","Mario Rossi","ferie",offset(start,5),offset(start,6),"pending"),
sample("demo-2","demo-operaio","Mario Rossi","orario",offset(start,-2),offset(start,-2),"approved",{startTime:"14:00",endTime:"16:00"}),
sample("demo-3","demo-2-user","Luca Bianchi","giornaliero",offset(start,3),offset(start,3),"pending"),
sample("demo-4","demo-3-user","Paolo Verdi","ferie",offset(start,1),offset(start,4),"approved"),
sample("demo-5","demo-2-user","Luca Bianchi","orario",offset(start,-1),offset(start,-1),"rejected",{startTime:"08:00",endTime:"10:00",reason:"Richiesta da riprogrammare."})
];
let current=null,requests=[],unsubscribe=null,authStop=null,profileStop=null,lib=null,auth=null,db=null,decision=null,toaster,viewToken=0;
let filters={status:"all",type:"all",text:""};
let signatureEnabled=false,workflowReady=false,signTask=null,signPad=null,signBusy=false,documentURL=null,docSequence=0,passwordBusy=false,stampBusy=false,stampDraft=null,stampSequence=0,adminLoading=false;
let month=start.slice(0,7),selectedDay=null;
const initials=name=>String(name||"").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase();
const icon=(name)=>`<span class="ui-icon ico-${name}" aria-hidden="true"></span>`;
const longDate=()=>new Intl.DateTimeFormat("it-IT",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"Europe/Rome"}).format(new Date());
const demoMode=firebaseConfig===null&&expectedPersonnelProjectId==="";
const blocked=["banca-dati-2bd62"];
const configured=!!(firebaseConfig&&typeof expectedPersonnelProjectId==="string"&&expectedPersonnelProjectId&&firebaseConfig.projectId===expectedPersonnelProjectId&&!blocked.includes(expectedPersonnelProjectId)&&firebaseConfig.apiKey&&firebaseConfig.appId&&firebaseConfig.authDomain);
$("mode-tag").hidden=!demoMode;
function stamp(x){const d=x?.toDate?x.toDate():new Date(x);return x&&!isNaN(d)?new Intl.DateTimeFormat("it-IT",{dateStyle:"short",timeStyle:"short",timeZone:"Europe/Rome"}).format(d):"—"}
function notice(s){clearTimeout(toaster);$("toast").textContent=s;$("toast").hidden=false;toaster=setTimeout(()=>$("toast").hidden=true,3600)}
const failure=s=>{document.body.dataset.view="login";root.innerHTML='<div class="card"><h2>Accesso non disponibile</h2><p class="notice">'+esc(s)+'</p><button class="button secondary" id="retry">Ricarica</button></div>';$("retry").onclick=()=>location.reload()};
function loginScreen(msg=""){
 document.body.dataset.view="login";logout.hidden=true;root.innerHTML=`<section class="login-shell"><div class="login-copy"><div class="login-brand"><span class="login-mark">TK<span>.</span></span><span>TEKNO<br>CONSULTING</span></div><div class="login-headline"><div class="eyebrow">Area riservata del personale</div><h1>Il tuo tempo,<br> in un unico posto.</h1><p>Gestisci ferie e permessi direttamente dal telefono o dal computer.</p></div><div class="visual-calendar" aria-hidden="true"><div class="visual-calendar-top"><span class="visual-icon ico-calendar"></span><div><strong>Le mie richieste</strong><small>Il tuo tempo, organizzato.</small></div></div><div class="visual-days">${["L","M","M","G","V","S","D"].map(x=>'<span>'+x+'</span>').join("")}${[21,22,23,24,25,26,27].map((x,i)=>'<b class="'+(i===2||i===3?'v-selected':'')+'">'+x+'</b>').join("")}</div><div class="visual-result"><span class="visual-check">✓</span><div><strong>Ferie approvate</strong><small>Richiesta aggiornata</small></div><span class="visual-pill">Approvata</span></div></div><div class="login-foot">Ferie · Permessi giornalieri · Permessi orari</div></div><div class="auth-card"><div class="auth-brand"><span class="mini-mark">TK<span>.</span></span> <span>Personale</span></div><h2>${demoMode?"Benvenuto.":"Bentornato."}</h2><p class="muted">${demoMode?"Scegli come accedere all’anteprima.":"Accedi con le credenziali fornite dall’amministrazione."}</p>${msg?'<p class="error">'+esc(msg)+'</p>':""}${demoMode?`<div class="demo-buttons"><button class="role-button" id="demo-worker">${icon("user")}<span><strong>Area dipendente</strong><small>Nuove richieste e storico personale</small></span></button><button class="role-button" id="demo-admin">${icon("shield")}<span><strong>Area amministratore</strong><small>Gestione richieste e calendario</small></span></button></div><div class="notice">${icon("info")}<span>Anteprima con dati fittizi. Non inserire dati personali reali; le modifiche rimangono nella sessione di prova.</span></div>`:`<form id="login"><div class="field"><label for="email">Email o codice dipendente</label><input id="email" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="Email o TK001" required></div><div class="field"><label for="password">Password</label><input id="password" type="password" autocomplete="current-password" required></div><p id="login-error" class="error" hidden></p><button class="button block" id="login-btn" type="submit">Accedi</button></form>`}<div class="auth-footer">${icon("lock")} Accesso riservato al personale di Tekno Consulting</div></div></section>`;
 if(demoMode){$("demo-worker").onclick=()=>enter(users.worker);$("demo-admin").onclick=()=>enter(users.admin)}
 else $("login").onsubmit=async e=>{e.preventDefault();const btn=$("login-btn");btn.disabled=true;btn.textContent="Accesso…";try{const identity=loginEmail($("email").value);if(!identity){$("login-error").textContent="Inserisci l’email o un codice dipendente valido (es. TK001).";$("login-error").hidden=false;btn.disabled=false;btn.textContent="Accedi";return}await lib.signInWithEmailAndPassword(auth,identity,$("password").value)}catch(error){if($("login-error")){const code=error?.code;$("login-error").textContent=code==="auth/network-request-failed"?"Connessione non riuscita. Controlla Internet e riprova.":code==="auth/too-many-requests"?"Troppi tentativi. Attendi prima di riprovare.":"Accesso non riuscito. Controlla email o codice dipendente e password.";$("login-error").hidden=false;btn.disabled=false;btn.textContent="Accedi"}}}
}
function closeSubscription(){if(unsubscribe){unsubscribe();unsubscribe=null}}
function closeProfile(){if(profileStop){profileStop();profileStop=null}}
async function signOut(){viewToken++;closeSubscription();closeProfile();if(dialog.open)dialog.close();closeDocumentTools();decision=null;current=null;signatureEnabled=false;workflowReady=false;requests=[];logout.hidden=true;if(!demoMode){root.innerHTML='<div class="card loading">Disconnessione…</div>';try{await lib.signOut(auth)}catch{failure("Disconnessione non riuscita. Riprova.")}}else loginScreen()}
logout.onclick=signOut;
function enter(person){viewToken++;closeSubscription();if(dialog.open)dialog.close();closeDocumentTools();decision=null;current=person;signatureEnabled=demoMode;workflowReady=demoMode;logout.hidden=false;filters={status:"all",type:"all",text:""};month=today().slice(0,7);selectedDay=null;requests=[];renderPage();if(handset())window.scrollTo({top:0,behavior:"auto"});if(demoMode){refreshDemo();syncWorkflowUI()}else{startSubscription();loadWorkflow()}}
function refreshDemo(){requests=demoRecords.filter(r=>current.role==="admin"||r.employeeId===current.uid).sort(sortByNewest);refreshContent()}
function sortByNewest(a,b){const t=v=>v?.toMillis?v.toMillis():new Date(v||0).getTime();return t(b.createdAt)-t(a.createdAt)}
function startSubscription(){closeSubscription();const c=lib.collection(db,"requests"),q=current.role==="admin"?c:lib.query(c,lib.where("employeeId","==",current.uid));const token=viewToken;unsubscribe=lib.onSnapshot(q,snapshot=>{if(token!==viewToken||!current)return;requests=snapshot.docs.map(d=>({...d.data(),id:d.id})).sort(sortByNewest);refreshContent()},()=>{if(token!==viewToken||!current)return;requests=[];refreshContent();notice("Impossibile leggere le richieste. Contatta l’amministrazione.")})}
// Small screens show exactly one section, while desktop keeps the full workspace.
const handset=()=>matchMedia("(max-width:760px)").matches;
function mobileDock(isAdmin){
 const options=isAdmin?[["requests","list","Richieste"],["calendar","calendar","Calendario"],["archive","download","Archivio"]]:[["request","plus","Nuova richiesta"],["history","list","Le mie richieste"]];
 return `<nav class="mobile-dock" aria-label="${isAdmin?"Navigazione amministrazione":"Navigazione personale"}">${options.map(([id,glyph,label])=>`<button class="dock-link" type="button" data-mobile-tab="${id}" aria-current="false"><span class="dock-icon">${icon(glyph)}${id==="requests"||id==="history"?'<span class="dock-count" id="dock-count" hidden></span>':""}</span><span>${label}</span></button>`).join("")}</nav>`;
}
function setMobileTab(id,scroll=true){
 if(!current)return;
 const allowed=current.role==="admin"?["requests","calendar","archive"]:["request","history"];
 if(!allowed.includes(id))return;
 root.dataset.mobileTab=id;
 root.querySelectorAll("[data-mobile-tab]").forEach(b=>{const selected=b.dataset.mobileTab===id;b.classList.toggle("active",selected);b.setAttribute("aria-current",selected?"page":"false")});
 if(scroll&&handset())window.scrollTo({top:0,behavior:"auto"});
}
function renderPage(){
 const isAdmin=current.role==="admin";document.body.dataset.view=isAdmin?"admin":"employee";
 const head=`<div class="page-head" id="overview"><div><div class="eyebrow">${isAdmin?"Amministrazione":"Area dipendente"}</div><h1>${isAdmin?"Ferie e permessi":"Ciao, "+esc(current.name.split(" ")[0])+"!"}</h1><p>${isAdmin?"Organizza le assenze e gestisci le richieste del personale.":"Invia e consulta le tue richieste."}</p></div><div class="header-person"><div class="today-label">${esc(longDate())}</div><div class="user-chip"><span class="avatar">${esc(initials(current.name))}</span><div><strong>${esc(current.name)}</strong><small>${isAdmin?"Amministratore":"Dipendente"}</small></div></div></div></div>`;
 const content=`${head}<div class="account-tools"><span id="workflow-status" class="workflow-status" role="status"></span><div class="account-actions">${isAdmin&&!demoMode?'<button type="button" class="text-button password-link" id="account-stamp">'+icon("shield")+' Firma amministratore</button>':""}${demoMode?"":'<button type="button" class="text-button password-link" id="account-password">'+icon("lock")+' Cambia password</button>'}</div></div><section id="stats" class="stats" aria-label="Riepilogo richieste"></section>${isAdmin?adminLayout():employeeLayout()}`;
 root.innerHTML=isAdmin?`<div class="admin-frame"><aside class="nav-rail" aria-label="Navigazione amministrazione"><div class="rail-label">PERSONALE</div><button class="rail-link selected" data-section="overview">${icon("grid")}Panoramica</button><button class="rail-link" data-section="request-list">${icon("list")}Richieste<span class="nav-count" id="nav-count" hidden></span></button><button class="rail-link" data-section="absence-calendar">${icon("calendar")}Calendario</button><button class="rail-link" data-section="document-archive">${icon("download")}Archivio PDF</button><div class="rail-bottom">${icon("shield")}<div><strong>Area riservata</strong><small>Amministrazione</small></div></div></aside><div class="workspace">${content}</div></div>`:`<div class="employee-frame">${content}</div>`;
 root.insertAdjacentHTML("beforeend",mobileDock(isAdmin));
 root.querySelectorAll("[data-mobile-tab]").forEach(b=>b.onclick=()=>setMobileTab(b.dataset.mobileTab));
 setMobileTab(isAdmin?"requests":"request",false);
 initializeFilters();
 if($("account-password"))$("account-password").onclick=openPasswordChange;
 if($("account-stamp"))$("account-stamp").onclick=openStampSettings;
 if(isAdmin){$("export").onclick=exportCSV;$("prev-month").onclick=()=>shiftMonth(-1);$("next-month").onclick=()=>shiftMonth(1);root.querySelectorAll("[data-section]").forEach(b=>b.onclick=()=>{root.querySelectorAll("[data-section]").forEach(x=>x.classList.toggle("selected",x===b));$(b.dataset.section)?.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"start"});});$("calendar-clear").onclick=()=>{selectedDay=null;renderCalendar()};["archive-search","archive-status","archive-month"].forEach(id=>$(id).oninput=renderArchive)}
 else initializeRequestForm();
 refreshContent();syncWorkflowUI();
}
function stats(){let counts={pending:0,approved:0,rejected:0};requests.forEach(x=>{if(Object.hasOwn(counts,x.status))counts[x.status]++});const labels={pending:"In attesa",approved:"Approvate",rejected:"Respinte"};$("stats").innerHTML=Object.entries(counts).map(([k,v])=>`<button type="button" class="stat ${k} ${filters.status===k?"stat-selected":""}" data-stat="${k}" aria-pressed="${filters.status===k}"><div class="stat-heading"><span class="name">${labels[k]}</span><div class="symbol">${icon(k==="pending"?"clock":k==="approved"?"check":"x")}</div></div><div class="value">${v}</div><div class="stat-bottom"><span>Visualizza richieste</span></div></button>`).join("");$("stats").querySelectorAll("[data-stat]").forEach(b=>b.onclick=()=>{filters.status=filters.status===b.dataset.stat?"all":b.dataset.stat;$("status-filter").value=filters.status;stats();renderEntries();if(handset()){setMobileTab(current.role==="admin"?"requests":"history");return}$("request-list")?.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"start"})});if($("nav-count")){$("nav-count").textContent=counts.pending;$("nav-count").hidden=counts.pending===0}if($("dock-count")){$("dock-count").textContent=counts.pending>99?"99+":counts.pending;$("dock-count").hidden=counts.pending===0}}
function filterMarkup(admin){return `<div class="filters">${admin?'<input id="search" class="search" type="search" placeholder="Cerca dipendente" aria-label="Cerca dipendente">':""}<select id="status-filter" aria-label="Filtra stato"><option value="all">Tutti gli stati</option>${Object.entries(STATUS).map(([v,n])=>`<option value="${v}">${n}</option>`).join("")}</select><select id="type-filter" class="type-filter" aria-label="Filtra tipologia"><option value="all">Tutti i tipi</option>${Object.entries(TYPES).map(([v,n])=>`<option value="${v}">${n}</option>`).join("")}</select></div>`}
function employeeLayout(){return `<div class="employee-layout"><section class="card request-card"><div class="section-title"><div class="section-label"><span class="section-icon">${icon("plus")}</span><div><h2>Nuova richiesta</h2><p class="muted">Compila e invia all’amministrazione.</p></div></div></div><form id="request-form"><fieldset class="choices"><legend>Tipologia</legend>${Object.entries(TYPES).map(([v,n],i)=>`<label class="choice"><input type="radio" name="type" value="${v}" ${i===0?"checked":""}>${icon(v==="orario"?"clock":v==="ferie"?"calendar":"sun")}<span>${n}</span><span class="choice-tick" aria-hidden="true">✓</span></label>`).join("")}</fieldset><div class="form-grid"><div class="field" id="start-field"><label id="start-label" for="start-date">Data inizio</label><input type="date" id="start-date" name="startDate" value="${today()}" required></div><div class="field" id="end-field"><label for="end-date">Data fine</label><input type="date" id="end-date" name="endDate" value="${today()}" min="${today()}" required></div><div class="field" id="start-time-field" hidden><label for="start-time">Dalle ore</label><input type="time" id="start-time" name="startTime" value="08:00" disabled></div><div class="field" id="end-time-field" hidden><label for="end-time">Alle ore</label><input type="time" id="end-time" name="endTime" value="10:00" disabled></div><div class="field wide note-field" id="note-field" data-expanded="false"><button class="note-toggle" id="note-toggle" type="button" aria-expanded="false" aria-controls="note"><span>Note (facoltative)</span><span id="note-action">Aggiungi</span></button><label class="note-label" for="note">Note (facoltative)</label><textarea id="note" name="note" aria-label="Note facoltative" maxlength="400" placeholder="Informazioni utili alla richiesta. Evita dettagli sanitari."></textarea></div></div><div class="duration-box" id="duration-box" hidden>${icon("clock")}<span id="duration-text"></span></div><p id="form-error" class="error" hidden></p><button class="button block" id="submit-request" type="submit">Invia richiesta</button></form></section><section class="card" id="request-list"><div class="section-title"><div class="section-label"><span class="section-icon soft">${icon("list")}</span><div><h2>Le mie richieste</h2><p class="muted">Stato ed esito delle tue richieste.</p></div></div><span class="result-count" id="result-count"></span></div>${filterMarkup(false)}<div id="entries" class="entries"></div></section></div>`}
function adminLayout(){return `<div class="admin-layout"><section class="card request-list-card" id="request-list"><div class="section-title"><div class="section-label"><span class="section-icon soft">${icon("list")}</span><div><h2>Richieste del personale</h2><p class="muted" id="result-count">Consulta e approva le richieste.</p></div></div><button id="export" class="button secondary small">${icon("download")}<span>Esporta CSV</span></button></div>${filterMarkup(true)}<div class="entries" id="entries"></div></section><aside class="card calendar-card" id="absence-calendar"><div class="section-title"><div class="section-label"><span class="section-icon soft">${icon("calendar")}</span><div><h2>Calendario</h2><p class="muted">Assenze approvate</p></div></div></div><div class="calendar-heading"><button id="prev-month" class="icon-btn" aria-label="Mese precedente">‹</button><strong id="month-label"></strong><button id="next-month" class="icon-btn" aria-label="Mese successivo">›</button></div><div id="calendar" class="calendar-grid"></div><div class="calendar-legend"><span class="legend-dot"></span> Assenze approvate</div><div class="calendar-list-head"><strong id="calendar-list-label">Assenze del mese</strong><button class="text-button" id="calendar-clear" hidden>Mostra mese</button></div><div id="calendar-ppl" class="calendar-ppl entries"></div></aside><section class="card archive-card" id="document-archive"><div class="section-title"><div class="section-label"><span class="section-icon soft">${icon("download")}</span><div><h2>Archivio documenti</h2><p class="muted" id="archive-count">Moduli PDF delle richieste.</p></div></div></div><div class="archive-filters"><input id="archive-search" type="search" placeholder="Cerca dipendente o codice" aria-label="Cerca nell’archivio"><select id="archive-status" aria-label="Filtra archivio"><option value="all">Tutti i documenti</option><option value="complete">Conclusi</option><option value="pending">In attesa</option><option value="legacy">Precedenti alla firma</option></select><select id="archive-month" aria-label="Mese di inizio"><option value="all">Tutti i periodi</option></select></div><div id="archive-entries" class="archive-entries"></div></section></div>`}
function initializeFilters(){["status","type"].forEach(k=>{$(k+"-filter").onchange=e=>{filters[k]=e.target.value;stats();renderEntries()}});if($("search"))$("search").oninput=e=>{filters.text=e.target.value;renderEntries()}}
function filtered(){return requests.filter(r=>(filters.status==="all"||r.status===filters.status)&&(filters.type==="all"||r.type===filters.type)&&(!filters.text||r.employeeName.toLowerCase().includes(filters.text.toLowerCase().trim())))}
function renderEntries(){if(!$("entries"))return;let rows=filtered();const isAdmin=current.role==="admin";if($("result-count"))$("result-count").textContent=rows.length+" "+(rows.length===1?"richiesta":"richieste");
 $("entries").innerHTML=rows.length?rows.map(r=>`<article class="entry request-entry ${esc(r.status)}"><div class="entry-top"><div class="entry-identity"><span class="entry-icon ${esc(r.type)}">${isAdmin?esc(initials(r.employeeName)):icon(r.type==="orario"?"clock":r.type==="ferie"?"calendar":"sun")}</span><div><div class="entry-title">${isAdmin?esc(r.employeeName):esc(TYPES[r.type]||r.type)}</div>${isAdmin?`<div class="entry-kind">${esc(TYPES[r.type]||r.type)}</div>`:""}</div></div><span class="badge ${esc(r.status)}">${esc(STATUS[r.status]||r.status)}</span></div><div class="entry-date">${icon("calendar")}${esc(period(r))}</div>${r.note?'<div class="entry-note">'+esc(r.note)+'</div>':""}<div class="entry-meta">Inviata il ${esc(stamp(r.createdAt))}</div>${r.status!=="pending"?`<div class="decision-box"><span class="decision-icon">${icon(r.status==="approved"?"check":"x")}</span><div><strong>${esc(STATUS[r.status])}</strong> · ${esc(stamp(r.decisionAt))}${r.decisionName?" · "+esc(r.decisionName):""}${r.reason?"<div class='decision-reason'>"+esc(r.reason)+"</div>":""}</div></div>`:isAdmin&&canDecide(current,r)?`<div class="action-row"><button type="button" class="button secondary small" data-deny="${esc(r.id)}">${icon("x")}Respingi</button><button type="button" class="button success small" data-approve="${esc(r.id)}">${icon("check")}Approva</button></div>`:""}<div class="document-action"><span class="document-state">${icon(hasEmployeeSignature(r)?"check":"lock")}${esc(signatureLabel(r))}</span><button type="button" class="button secondary small pdf-button" data-pdf="${esc(r.id)}" ${!r.createdAt?"disabled":""}>${icon("download")}PDF</button></div></article>`).join(""):`<div class="empty">${icon("list")}<strong>Nessuna richiesta</strong><p>Non ci sono richieste con questi filtri.</p></div>`;$("entries").querySelectorAll("[data-pdf]").forEach(b=>b.onclick=()=>openDocument(b.dataset.pdf));if(isAdmin){$("entries").querySelectorAll("[data-approve]").forEach(b=>b.onclick=()=>openDecision(b.dataset.approve,"approved"));$("entries").querySelectorAll("[data-deny]").forEach(b=>b.onclick=()=>openDecision(b.dataset.deny,"rejected"))}}
function refreshContent(){if(!current||!$("stats"))return;stats();renderEntries();if(current.role==="admin"){renderCalendar();renderArchive()}}
function initializeRequestForm(){
 const form=$("request-form");
 const toggleNote=(expanded)=>{$("note-field").dataset.expanded=String(expanded);$("note-toggle").setAttribute("aria-expanded",String(expanded));$("note-action").textContent=expanded?"Chiudi":$("note").value.trim()?"Modifica":"Aggiungi"};
 $("note-toggle").onclick=()=>toggleNote($("note-field").dataset.expanded!=="true");
 const duration=()=>{const type=form.elements.type.value,a=$("start-date").value,b=type==="orario"?a:$("end-date").value;let label="";if(type==="orario"){let from=$("start-time").value,to=$("end-time").value;const mins=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));let n=mins(to)-mins(from);if(from&&to&&n>0)label="Durata: "+Math.floor(n/60)+" h"+(n%60?" "+n%60+" min":"")}else if(a&&b&&b>=a){const n=Math.round((new Date(b+"T00:00:00Z")-new Date(a+"T00:00:00Z"))/86400000)+1;if(n>0)label="Intervallo: "+n+" "+(n===1?"giorno di calendario":"giorni di calendario")}$("duration-box").hidden=!label;$("duration-text").textContent=label};
 const sync=()=>{let isHours=form.elements.type.value==="orario";$("start-label").textContent=isHours?"Giorno":"Data inizio";$("start-field").classList.toggle("wide",isHours);$("end-field").hidden=isHours;$("end-date").disabled=isHours;$("end-date").required=!isHours;["start","end"].forEach(k=>{$(k+"-time-field").hidden=!isHours;$(k+"-time").disabled=!isHours;$(k+"-time").required=isHours});$("end-date").min=$("start-date").value;if($("end-date").value<$("start-date").value)$("end-date").value=$("start-date").value;duration()};
 form.querySelectorAll("input[name=type]").forEach(el=>el.onchange=sync);$("start-date").onchange=sync;["end-date","start-time","end-time"].forEach(id=>$(id).oninput=duration);sync();
 form.onsubmit=async e=>{e.preventDefault();if(!canSubmit(current)||!workflowReady)return;const type=form.elements.type.value,a=$("start-date").value;const r={employeeId:current.uid,employeeName:current.name,type,startDate:a,endDate:type==="orario"?a:$("end-date").value,startTime:type==="orario"?$("start-time").value:"",endTime:type==="orario"?$("end-time").value:"",note:$("note").value.trim(),status:"pending",decisionAt:null,decisionBy:null,decisionName:null,reason:""};const error=validate(r);$("form-error").hidden=!error;$("form-error").textContent=error;if(error)return;if(signatureEnabled){openEmployeeSigning(r,form,toggleNote,sync);return}let b=$("submit-request"),token=viewToken;b.disabled=true;b.textContent="Invio…";try{if(demoMode){demoRecords.unshift({...r,id:crypto.randomUUID(),createdAt:new Date()});refreshDemo()}else await lib.addDoc(lib.collection(db,"requests"),{...r,createdAt:lib.serverTimestamp()});if(token!==viewToken||!current)return;form.reset();toggleNote(false);sync();if(handset()){filters={status:"all",type:"all",text:""};$("status-filter").value="all";$("type-filter").value="all";stats();renderEntries();setMobileTab("history")};showRequestSent(r)}catch{if(token===viewToken&&$("form-error")){$("form-error").textContent="Invio non riuscito. Riprova.";$("form-error").hidden=false}}finally{if(token===viewToken&&b.isConnected){syncWorkflowUI()}}}
}
function openDecision(id,status){if(!current||current.role!=="admin")return;let r=requests.find(x=>x.id===id&&x.status==="pending");if(!canDecide(current,r))return;if(!workflowReady){notice("Attendi la verifica delle impostazioni.");return}if(signatureEnabled||[1,2].includes(r.documentVersion)){openAdminSigning(r,status);return}decision={id,status};$("decision-title").textContent=status==="approved"?"Approva richiesta":"Respingi richiesta";$("decision-details").textContent=r.employeeName+" · "+TYPES[r.type]+" · "+period(r);$("reason").value="";$("decision-error").hidden=true;$("confirm-decision").textContent=status==="approved"?"Approva":"Respingi";$("confirm-decision").className="button "+(status==="approved"?"success":"danger");dialog.showModal()}
$("close-dialog").onclick=$("cancel-dialog").onclick=()=>dialog.close();
$("decision-form").onsubmit=async e=>{e.preventDefault();if(!decision||!canDecide(current,requests.find(r=>r.id===decision.id)))return;const {id,status}=decision;let b=$("confirm-decision"),token=viewToken;b.disabled=true;const updates={status,reason:$("reason").value.trim(),decisionBy:current.uid,decisionName:current.name};try{if(demoMode){let r=demoRecords.find(x=>x.id===id);if(!canDecide(current,r))throw Error("stale");Object.assign(r,updates,{decisionAt:new Date()});refreshDemo()}else{const ref=lib.doc(db,"requests",id);await lib.runTransaction(db,async transaction=>{const snap=await transaction.get(ref);if(!snap.exists()||!canDecide(current,snap.data()))throw Error("stale");transaction.update(ref,{...updates,decisionAt:lib.serverTimestamp()})})}if(token===viewToken){dialog.close();notice(status==="approved"?"Richiesta approvata.":"Richiesta respinta.")}}catch{if(token===viewToken){$("decision-error").textContent="Impossibile registrare l’esito. La richiesta potrebbe essere già stata esaminata.";$("decision-error").hidden=false}}finally{b.disabled=false}}
function shiftMonth(n){let d=new Date(month+"-01T12:00:00Z");d.setUTCMonth(d.getUTCMonth()+n);month=d.toISOString().slice(0,7);selectedDay=null;renderCalendar()}
function renderCalendar(){if(!$("calendar"))return;const first=new Date(month+"-01T12:00:00Z");const weekday=(first.getUTCDay()+6)%7;const last=new Date(first.getUTCFullYear(),first.getUTCMonth()+1,0).getDate();$("month-label").textContent=new Intl.DateTimeFormat("it-IT",{month:"long",year:"numeric",timeZone:"UTC"}).format(first);let cells=["L","M","M","G","V","S","D"].map(x=>'<div class="weekday">'+x+'</div>');for(let i=0;i<weekday;i++)cells.push('<div class="calendar-cell blank"></div>');for(let i=1;i<=last;i++){let day=month+"-"+String(i).padStart(2,"0"),n=requests.filter(r=>activeOn(r,day)).length;cells.push(`<button type="button" class="calendar-cell ${n?"active":""} ${day===today()?"today":""} ${day===selectedDay?"day-selected":""}" data-day="${day}" aria-pressed="${day===selectedDay}" aria-label="${esc(formatDate(day))}: ${n} ${n===1?"assenza approvata":"assenze approvate"}">${i}${n?'<span class="calendar-dot"></span>':""}</button>`)}$("calendar").innerHTML=cells.join("");$("calendar").querySelectorAll("[data-day]").forEach(el=>el.onclick=()=>{selectedDay=selectedDay===el.dataset.day?null:el.dataset.day;renderCalendar()});$("calendar-list-label").textContent=selectedDay?formatDate(selectedDay):"Assenze del mese";$("calendar-clear").hidden=!selectedDay;let approved=requests.filter(r=>r.status==="approved"&&(selectedDay?activeOn(r,selectedDay):r.startDate<=month+"-"+String(last).padStart(2,"0")&&r.endDate>=month+"-01")).sort((a,b)=>a.startDate.localeCompare(b.startDate));$("calendar-ppl").innerHTML=approved.length?approved.map(r=>`<div class="absence-person"><span class="absence-avatar">${esc(initials(r.employeeName))}</span><div><strong>${esc(r.employeeName)}</strong><span class="tiny">${esc(period(r))}</span></div></div>`).join(""):'<p class="tiny">Nessuna assenza approvata in questo periodo.</p>'}
function exportCSV(){if(current.role!=="admin")return;const data=[["Dipendente","Tipologia","Data inizio","Data fine","Dalle","Alle","Stato","Esito registrato da","Data esito","Motivazione"],...filtered().map(r=>[r.employeeName,TYPES[r.type],r.startDate,r.endDate,r.startTime,r.endTime,STATUS[r.status],r.decisionName,stamp(r.decisionAt),r.reason])];let blob=new Blob(["\ufeff"+data.map(row=>row.map(csvCell).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"});let url=URL.createObjectURL(blob);let a=document.createElement("a");a.href=url;a.download="TK-personale-richieste.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function syncWorkflowUI(){
 if(!current)return;
 const status=$("workflow-status");
 if(status){status.textContent=!workflowReady?"Verifica del servizio documentale…":signatureEnabled?"Sottoscrizione elettronica attiva":"Procedura firma non ancora attiva";status.classList.toggle("enabled",workflowReady&&signatureEnabled)}
 const b=$("submit-request");if(b){b.disabled=!workflowReady;b.textContent=!workflowReady?"Verifica impostazioni…":signatureEnabled?"Anteprima e firma":"Invia richiesta"}
}
async function loadWorkflow(){
 const token=viewToken;
 try{const snap=await lib.getDocFromServer(lib.doc(db,"settings","documentWorkflow"));if(token!==viewToken||!current)return;signatureEnabled=snap.exists()&&snap.data().enabled===true;workflowReady=true}
 catch(error){if(token!==viewToken||!current)return;if(error?.code==="permission-denied"){signatureEnabled=false;workflowReady=true}else{signatureEnabled=false;workflowReady=false;notice("Servizio documentale non verificabile. Ricarica la pagina.")}}
 syncWorkflowUI();
}
function renderArchive(){
 if(!current||current.role!=="admin"||!$("archive-entries"))return;
 const monthSelect=$("archive-month"),prev=monthSelect.value;
 const months=[...new Set(requests.flatMap(r=>typeof r.startDate==="string"?[r.startDate.slice(0,7)]:[]))].filter(m=>/^\d{4}-\d{2}$/.test(m)).sort().reverse();
 const opts='<option value="all">Tutti i periodi</option>'+months.map(m=>'<option value="'+esc(m)+'">'+esc(m.slice(5)+"/"+m.slice(0,4))+'</option>').join("");
 if(monthSelect.innerHTML!==opts){monthSelect.innerHTML=opts;monthSelect.value=months.includes(prev)?prev:"all"}
 const query=$("archive-search").value.toLowerCase().trim(),state=$("archive-status").value,monthValue=monthSelect.value;
 const rows=requests.filter(r=>{
  const text=(r.employeeName+" "+(r.employeeCode||"")+" TKP-"+r.id).toLowerCase();
  return (!query||text.includes(query))&&(monthValue==="all"||r.startDate?.slice(0,7)===monthValue)&&(state==="all"||state==="complete"&&r.status!=="pending"||state==="pending"&&r.status==="pending"||state==="legacy"&&!hasEmployeeSignature(r))
 });
 $("archive-count").textContent=rows.length+" "+(rows.length===1?"documento":"documenti");
 $("archive-entries").innerHTML=rows.length?rows.map(r=>`<article class="archive-entry"><span class="entry-icon">${icon("download")}</span><div class="archive-info"><strong>${esc(r.employeeName)}${r.employeeCode?" · "+esc(r.employeeCode):""}</strong><span>${esc(TYPES[r.type]||r.type)} · ${esc(period(r))}</span><span class="archive-sub">${esc(signatureLabel(r))}</span></div><div class="archive-controls"><span class="badge ${esc(r.status)}">${esc(STATUS[r.status]||r.status)}</span><button class="button secondary small" data-archive-pdf="${esc(r.id)}" ${!r.createdAt?"disabled":""}>${icon("download")}PDF</button></div></article>`).join(""):'<div class="empty">Nessun documento con questi filtri.</div>';
 $("archive-entries").querySelectorAll("[data-archive-pdf]").forEach(b=>b.onclick=()=>openDocument(b.dataset.archivePdf));
}
const signDialog=$("sign-dialog"),documentDialog=$("document-dialog"),passwordDialog=$("password-dialog"),stampDialog=$("stamp-dialog"),sentDialog=$("request-sent-dialog");
function showRequestSent(r){
 if(!current||!canSubmit(current))return;
 $("request-sent-recap").textContent=(TYPES[r.type]||r.type)+" · "+period(r);
 try{if(!sentDialog.open)sentDialog.showModal()}catch{notice("Richiesta inoltrata all’ufficio competente. In attesa di approvazione.")}
}
$("request-sent-done").onclick=()=>{
 if(sentDialog.open)sentDialog.close();
 if(!current||!canSubmit(current))return;
 filters={status:"all",type:"all",text:""};
 $("status-filter").value="all";$("type-filter").value="all";stats();renderEntries();
 if(handset())setMobileTab("history");
 else $("request-list")?.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"start"});
};
function closeDocumentTools(){
 if(sentDialog.open)sentDialog.close();if(signDialog.open)signDialog.close();if(documentDialog.open)documentDialog.close();if(passwordDialog.open)passwordDialog.close();if(stampDialog.open)stampDialog.close();clearStampSettings();adminLoading=false;
 signTask=null;signBusy=false;docSequence++;if(documentURL){URL.revokeObjectURL(documentURL);documentURL=null}
 $("sign-stamp-image").removeAttribute("src");
 if(passwordDialog.open===false)$("password-form").reset();
}
function openEmployeeSigning(r,form,toggleNote,sync){
 const id=demoMode?crypto.randomUUID():lib.doc(lib.collection(db,"requests")).id;
 signTask={kind:"employee",record:{...r,id,employeeCode:current.code||"",documentVersion:2},form,toggleNote,sync,token:viewToken};
 prepareSigning();
}
async function getAdministratorStamp(uid){
 if(demoMode){
  const c=document.createElement("canvas");c.width=400;c.height=120;const g=c.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,400,120);g.fillStyle="#173353";g.font="bold 24px sans-serif";g.textAlign="center";g.fillText("FIRMA DEMO",200,48);g.font="16px sans-serif";g.fillText("Esempio non operativo",200,78);return c.toDataURL("image/png");
 }
 const doc=await lib.getDocFromServer(lib.doc(db,"settings","administratorSignature"));
 const data=doc.exists()?doc.data():null;
 return data?.ownerUid===uid&&signatureValid(data.signature)?data.signature:null;
}
async function openAdminSigning(r,status){
 if(adminLoading||signDialog.open||stampDialog.open)return;
 const token=viewToken,uid=current.uid;adminLoading=true;
 try{
  const stamp=await getAdministratorStamp(uid);
  if(token!==viewToken||current?.uid!==uid||!canDecide(current,requests.find(x=>x.id===r.id)))return;
  if(!stamp&&!demoMode){notice("Configura prima la firma amministratore.");openStampSettings();return;}
  signTask={kind:"admin",record:r,status,token,stamp};prepareSigning();
 }catch{if(token===viewToken)notice("Firma amministratore non accessibile. Verifica le regole aggiornate e riprova.")}
 finally{if(token===viewToken)adminLoading=false}
}
function prepareSigning(){
 const t=signTask,r=t.record,isAdmin=t.kind==="admin";
 $("sign-form").reset();$("sign-error").hidden=true;$("sign-error").textContent="";$("sign-preview").hidden=true;$("sign-preview-image").removeAttribute("src");$("sign-preview-button").textContent="Mostra anteprima PDF";
 $("sign-title").textContent=isAdmin?(t.status==="approved"?"Approva e sottoscrivi":"Respingi e sottoscrivi"):"Rileggi e sottoscrivi";
 $("sign-person").textContent=r.employeeName+(r.employeeCode?" · "+r.employeeCode:"");
 $("sign-period").textContent=(TYPES[r.type]||r.type)+" · "+period(r);
 $("sign-note").textContent=r.note||"Nessuna nota.";$("sign-doc-id").textContent="TKP-"+r.id;
 $("sign-legacy").hidden=!isAdmin||hasEmployeeSignature(r);
 $("sign-reason-field").hidden=!isAdmin;$("sign-reason").disabled=!isAdmin;
 const automated=isAdmin;
 $("sign-handwritten").hidden=automated;
 $("sign-stamp").hidden=!automated;
 if(automated)$("sign-stamp-image").src=t.stamp;else $("sign-stamp-image").removeAttribute("src");
 $("sign-consent-field").hidden=automated;$("sign-consent").required=!automated;$("sign-consent").disabled=automated;
 $("sign-declaration").textContent=isAdmin?`Confermo di voler ${t.status==="approved"?"approvare":"respingere"} questa richiesta e sottoscrivere la decisione.`:"Confermo i dati della richiesta e dichiaro di volerla sottoscrivere e inviare.";
 $("signer-label").textContent="Firmatario: "+current.name;
 $("sign-confirm").textContent=isAdmin?(t.status==="approved"?"Conferma approvazione":"Conferma rifiuto"):"Firma e invia";
 $("sign-confirm").className="button "+(isAdmin?(t.status==="approved"?"success":"danger"):"");
 $("sign-reason").oninput=()=>{$("sign-consent").checked=false};
 signPad=automated?null:makeSignaturePad($("sign-canvas"),$("sign-clear"),hasInk=>{$("sign-pad-state").textContent=hasInk?"Firma acquisita":"Firma nello spazio bianco";$("sign-consent").checked=false;});
 signBusy=false;setSigningBusy(false);signDialog.showModal();
}
function setSigningBusy(busy){
 signBusy=busy;["sign-confirm","sign-cancel","sign-close","sign-clear","sign-preview-button","sign-consent"].forEach(id=>$(id).disabled=busy);
 $("sign-consent").disabled=busy||(signTask?.kind==="admin");$("sign-reason").disabled=busy||signTask?.kind!=="admin";$("sign-canvas").style.pointerEvents=busy?"none":"";
}
function signError(msg){$("sign-error").textContent=msg;$("sign-error").hidden=false}
$("sign-close").onclick=$("sign-cancel").onclick=()=>{if(!signBusy)signDialog.close()};
signDialog.oncancel=e=>{if(signBusy)e.preventDefault()};
signDialog.onclose=()=>{signTask=null;signBusy=false;$("sign-stamp-image").removeAttribute("src");$("sign-preview-image").removeAttribute("src");$("sign-preview").hidden=true;if(signPad){signPad.reset();signPad=null}};
$("sign-preview-button").onclick=async()=>{
 if(!signTask)return;if(!$("sign-preview").hidden){$("sign-preview").hidden=true;$("sign-preview-button").textContent="Mostra anteprima PDF";return}
 const task=signTask,b=$("sign-preview-button");b.disabled=true;b.textContent="Generazione…";
 try{const doc=await renderDocument(task.record,{draft:task.kind==="employee"});if(signTask!==task||!signDialog.open)return;$("sign-preview-image").src=doc.preview;$("sign-preview").hidden=false;b.textContent="Chiudi anteprima PDF"}catch{if(signTask===task)signError("Anteprima non disponibile. Riprova.")}finally{if(signTask===task&&!signBusy){b.disabled=false;if($("sign-preview").hidden)b.textContent="Mostra anteprima PDF"}}
};
async function sessionAuthTime(uid){
 if(demoMode)return Math.floor(Date.now()/1000);
 const user=auth.currentUser;if(!user||user.uid!==uid)throw Error("auth");
 const result=await user.getIdTokenResult(),t=Number(result.claims.auth_time);
 if(!Number.isInteger(t)||t<=0||auth.currentUser?.uid!==uid)throw Error("auth");
 return t;
}
async function reauthenticate(password,uid){
 if(demoMode)return Math.floor(Date.now()/1000);
 const user=auth.currentUser;if(!user||user.uid!==uid||!user.email)throw Error("auth");
 await lib.reauthenticateWithCredential(user,lib.EmailAuthProvider.credential(user.email,password));
 const result=await user.getIdTokenResult(true),t=Number(result.claims.auth_time);
 if(!Number.isInteger(t)||t<=0||auth.currentUser?.uid!==uid)throw Error("auth");
 return t;
}
function resetRequestAfterSigning(t){
 t.form.reset();t.toggleNote(false);t.sync();
 if(handset()){filters={status:"all",type:"all",text:""};$("status-filter").value="all";$("type-filter").value="all";stats();renderEntries();setMobileTab("history")}
}
$("sign-form").onsubmit=async e=>{
 e.preventDefault();const t=signTask;if(!t||signBusy||!current||t.token!==viewToken)return;
 const r=t.record,uid=current.uid,name=current.name,automated=t.kind==="admin",png=automated?t.stamp:signPad?.value(),accepted=$("sign-consent").checked;
 if(!signatureValid(png))return signError(automated?"Firma amministratore non configurata.":"Disegna la tua firma nello spazio bianco, oppure cancella e riprova.");
 if(!automated&&!accepted)return signError("Conferma la dichiarazione di sottoscrizione.");
 if(t.kind==="employee"&&(!signatureEnabled||!canSubmit(current)))return signError("Sottoscrizione non disponibile. Ricarica il portale.");
 if(t.kind==="admin"&&!canDecide(current,requests.find(x=>x.id===r.id)))return signError("La richiesta non è più in attesa.");
 const reason=$("sign-reason").value.trim();
 if(reason.length>400)return signError("La motivazione non può superare 400 caratteri.");
 $("sign-error").hidden=true;setSigningBusy(true);
 let authTime;
 try{authTime=await sessionAuthTime(uid)}catch{if(signTask===t){signError("Sessione non verificabile. Accedi nuovamente e riprova.");setSigningBusy(false)}return}
 if(signTask!==t||viewToken!==t.token||current?.uid!==uid)return;
 try{
  if(t.kind==="employee"){
    const {id,...body}=r;
    const record={...body,employeeSignature:png,employeeAuthTime:authTime,decisionSignature:null,decisionAuthTime:null};
    if(demoMode){demoRecords.unshift({...record,id,createdAt:new Date()});refreshDemo()}
    else {const ref=lib.doc(db,"requests",id);await lib.setDoc(ref,{...record,createdAt:lib.serverTimestamp()})}
    if(signTask===t&&viewToken===t.token){resetRequestAfterSigning(t);signDialog.close();showRequestSent(r)}
  }else{
    const updates={status:t.status,reason,decisionBy:uid,decisionName:name,decisionSignature:png,decisionAuthTime:authTime,...(automated?{decisionMethod:"registered-stamp"}:{})};
    if(demoMode){const original=demoRecords.find(x=>x.id===r.id);if(!canDecide(current,original))throw Error("stale");Object.assign(original,updates,{decisionAt:new Date()});refreshDemo()}
    else{const ref=lib.doc(db,"requests",r.id);await lib.runTransaction(db,async transaction=>{const snap=await transaction.get(ref);if(!snap.exists()||!canDecide(current,snap.data())||current.uid!==uid||t.token!==viewToken)throw Error("stale");transaction.update(ref,{...updates,decisionAt:lib.serverTimestamp()})})}
    if(signTask===t&&viewToken===t.token){signDialog.close();notice("Decisione sottoscritta. PDF disponibile nell’archivio.")}
  }
 }catch(error){if(signTask===t&&viewToken===t.token){signError(error?.code==="permission-denied"?"Operazione non autorizzata. Verifica le regole aggiornate; se la firma aziendale è stata sostituita, chiudi e riapri la richiesta.":"Scrittura non confermata. Controlla lo storico prima di riprovare.");setSigningBusy(false)}}
 finally{if(signTask===t)setSigningBusy(false)}
};
function openDocument(id){
 const r=requests.find(x=>x.id===id);if(!current||!r||!r.createdAt||current.role!=="admin"&&r.employeeId!==current.uid)return;
 const token=viewToken,sequence=++docSequence;
 if(documentURL){URL.revokeObjectURL(documentURL);documentURL=null}
 $("document-title").textContent="Documento richiesta";$("document-status").textContent=signatureLabel(r);
 $("document-image").hidden=true;$("document-image").removeAttribute("src");$("document-loading").hidden=false;$("document-loading").textContent="Generazione del documento…";$("document-download").hidden=true;
 documentDialog.showModal();
 (async()=>{try{const d=await renderDocument(r);if(token!==viewToken||sequence!==docSequence||!documentDialog.open)return;documentURL=URL.createObjectURL(new Blob([d.bytes],{type:"application/pdf"}));$("document-image").src=d.preview;$("document-image").hidden=false;$("document-loading").hidden=true;const a=$("document-download");a.href=documentURL;a.download=d.filename;a.hidden=false}catch{if(sequence===docSequence&&documentDialog.open)$("document-loading").textContent="Impossibile generare il documento. Riprova."}})();
}
$("document-close").onclick=$("document-done").onclick=()=>documentDialog.close();
documentDialog.onclose=()=>{docSequence++;$("document-image").removeAttribute("src");$("document-download").removeAttribute("href");if(documentURL){const old=documentURL;documentURL=null;setTimeout(()=>URL.revokeObjectURL(old),30000)}};
function clearStampSettings(){
 stampSequence++;stampDraft=null;
 $("stamp-form").reset();$("stamp-preview").hidden=true;$("stamp-existing").hidden=true;
 $("stamp-preview-image").removeAttribute("src");$("stamp-existing-image").removeAttribute("src");
 $("stamp-error").hidden=true;$("stamp-save").disabled=true;
}
function stampError(message){$("stamp-error").textContent=message;$("stamp-error").hidden=false}
async function openStampSettings(){
 if(current?.role!=="admin"||demoMode||stampDialog.open||stampBusy)return;
 clearStampSettings();const sequence=stampSequence,token=viewToken,uid=current.uid;
 stampDialog.showModal();
 try{const stamp=await getAdministratorStamp(uid);
  if(sequence!==stampSequence||token!==viewToken||!stampDialog.open)return;
  if(stamp){$("stamp-existing-image").src=stamp;$("stamp-existing").hidden=false}
 }catch{if(token===viewToken&&sequence===stampSequence)stampError("Impossibile leggere la firma. Pubblica prima le nuove regole di sicurezza.")}
}
$("stamp-file").onchange=async()=>{
 stampDraft=null;$("stamp-save").disabled=true;$("stamp-consent").checked=false;$("stamp-preview").hidden=true;$("stamp-preview-image").removeAttribute("src");$("stamp-error").hidden=true;
 const file=$("stamp-file").files[0],sequence=++stampSequence;
 if(!file)return;
 if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>8*1024*1024){stampError("Scegli un’immagine PNG, JPG o WebP fino a 8 MB.");return}
 const url=URL.createObjectURL(file);
 try{
  const image=await new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=url});
  const result=rasterizeSignature(image);
  if(sequence!==stampSequence||!stampDialog.open||current?.role!=="admin")return;
  stampDraft=result;$("stamp-preview-image").src=result;$("stamp-preview").hidden=false;$("stamp-save").disabled=false;
 }catch{if(sequence===stampSequence&&stampDialog.open)stampError("Immagine non leggibile. Prova con un altro file.")}finally{URL.revokeObjectURL(url)}
};
$("stamp-close").onclick=$("stamp-cancel").onclick=()=>{if(!stampBusy)stampDialog.close()};
stampDialog.oncancel=e=>{if(stampBusy)e.preventDefault()};
stampDialog.onclose=clearStampSettings;
$("stamp-form").onsubmit=async e=>{
 e.preventDefault();if(current?.role!=="admin"||stampBusy||!stampDialog.open)return;
 const uid=current.uid,token=viewToken,sequence=stampSequence,png=stampDraft,pass=$("stamp-password").value;
 if(!signatureValid(png)||!$("stamp-consent").checked||!pass)return stampError("Seleziona la firma, conferma l’autorizzazione e inserisci la password.");
 stampBusy=true;$("stamp-password").value="";$("stamp-error").hidden=true;
 const controls=["stamp-save","stamp-close","stamp-cancel","stamp-file","stamp-consent","stamp-password"];
 controls.forEach(id=>$(id).disabled=true);
 try{
  const t=await reauthenticate(pass,uid);
  if(token!==viewToken||sequence!==stampSequence||!stampDialog.open||current?.uid!==uid)return;
  await lib.setDoc(lib.doc(db,"settings","administratorSignature"),{ownerUid:uid,signature:png,updatedAt:lib.serverTimestamp(),setupAuthTime:t});
  if(token===viewToken&&sequence===stampSequence){stampDialog.close();notice("Firma amministratore salvata. Ora puoi confermare gli esiti senza firmare a mano.")}
 }catch(error){if(token===viewToken&&sequence===stampSequence)stampError(error?.code==="permission-denied"?"Salvataggio non autorizzato. Pubblica le nuove regole.":"Salvataggio non riuscito. Controlla la password e riprova.")}
 finally{stampBusy=false;controls.forEach(id=>$(id).disabled=false);$("stamp-save").disabled=!stampDraft||!stampDialog.open}
};
function openPasswordChange(){if(!current||demoMode||passwordBusy)return;$("password-form").reset();$("password-error").hidden=true;passwordDialog.showModal()}
$("password-close").onclick=$("password-cancel").onclick=()=>{if(!passwordBusy)passwordDialog.close()};
passwordDialog.oncancel=e=>{if(passwordBusy)e.preventDefault()};
passwordDialog.onclose=()=>$("password-form").reset();
$("password-form").onsubmit=async e=>{e.preventDefault();if(!current||demoMode||passwordBusy)return;const uid=current.uid,token=viewToken,b=$("password-save"),old=$("old-password").value,next=$("new-password").value,confirm=$("confirm-password").value;
 const err=msg=>{$("password-error").textContent=msg;$("password-error").hidden=false};
 if(next.length<12)return err("Scegli una password di almeno 12 caratteri.");if(next!==confirm)return err("Le due nuove password non coincidono.");if(next===old)return err("La nuova password deve essere diversa da quella attuale.");
 passwordBusy=true;b.disabled=true;$("password-close").disabled=true;$("password-cancel").disabled=true;$("password-form").reset();$("password-error").hidden=true;try{await reauthenticate(old,uid);if(viewToken!==token||current?.uid!==uid||!passwordDialog.open)return;await lib.updatePassword(auth.currentUser,next);if(viewToken===token){passwordDialog.close();notice("Password aggiornata. Conservala in modo riservato.")}}catch{if(viewToken===token)err("Cambio password non riuscito. Controlla la password attuale e riprova.")}finally{passwordBusy=false;b.disabled=false;$("password-close").disabled=false;$("password-cancel").disabled=false}
};

async function setup(){if(demoMode){loginScreen();return}if(!configured){failure("Configurazione del progetto Personale mancante o non valida. Il portale operativo non può essere utilizzato per questi accessi.");return}try{const base="https://www.gstatic.com/firebasejs/10.12.5/";const [appLib,authLib,fireLib]=await Promise.all([import(base+"firebase-app.js"),import(base+"firebase-auth.js"),import(base+"firebase-firestore.js")]);lib={...appLib,...authLib,...fireLib};const app=lib.initializeApp(firebaseConfig,"tk-personale");auth=lib.getAuth(app);db=lib.getFirestore(app);await lib.setPersistence(auth,lib.browserSessionPersistence);authStop=lib.onAuthStateChanged(auth,async user=>{const token=++viewToken;closeSubscription();closeProfile();if(dialog.open)dialog.close();closeDocumentTools();current=null;requests=[];logout.hidden=true;if(!user){loginScreen();return}root.innerHTML='<div class="card loading">Verifica autorizzazioni…</div>';try{const snap=await lib.getDoc(lib.doc(db,"profiles",user.uid));if(token!==viewToken)return;const profile=normalizeProfile(snap.exists()?snap.data():null,user.uid);if(!profile){await lib.signOut(auth);loginScreen("Account non abilitato. Contatta l’amministrazione.");return}enter(profile);profileStop=lib.onSnapshot(lib.doc(db,"profiles",user.uid),updated=>{if(auth.currentUser?.uid!==user.uid||current?.uid!==user.uid)return;const next=normalizeProfile(updated.exists()?updated.data():null,user.uid);if(!next){signOut();return}if(next.role!==current.role||next.name!==current.name||next.code!==current.code)enter(next)},()=>{if(current?.uid===user.uid)signOut()})}catch{if(token===viewToken){await lib.signOut(auth);loginScreen("Impossibile verificare l’autorizzazione.")}}})}catch{failure("Connessione al servizio non riuscita. Verifica la configurazione.")}}
setup();

