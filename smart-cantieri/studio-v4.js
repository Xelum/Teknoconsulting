/* TEKNO Studio presentation layer, no cloud writes. */
function studioPref(k,def){try{return localStorage.getItem('tk-studio-'+k)||def}catch(e){return def}}
function studioSave(k,v){try{localStorage.setItem('tk-studio-'+k,v)}catch(e){}}
function studioTheme(mode){
 const root=document.documentElement;if(!root)return;
 root.dataset.theme=mode==='classic'?'classic':'studio';
 const b=$('themeSwitch');if(b){b.textContent=root.dataset.theme==='studio'?'◐ Modalità classica':'✦ Prova Studio';b.setAttribute('aria-pressed',String(root.dataset.theme==='studio'))}
 studioSave('theme',root.dataset.theme);
}
function toggleStudioTheme(){studioTheme(document.documentElement.dataset.theme==='studio'?'classic':'studio')}
function studioView(v){const root=document.documentElement;if(!root)return;root.dataset.portfolioView=v==='table'?'table':'cards';studioSave('portfolio',root.dataset.portfolioView);for(const el of document.querySelectorAll('[data-studio-view]'))el.setAttribute('aria-pressed',String(el.dataset.studioView===root.dataset.portfolioView))}
function studioHero(p,count,completed,late){
 const d=new Date().toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'});
 return '<section class="studio-hero studio-only" aria-label="Riepilogo portafoglio"><div><div class="hero-overline">TEKNO / CONTROL ROOM · '+E(d)+'</div><h2>Il tuo cantiere, sotto controllo.</h2><p>Avanzamento, tempi e costi in un unico spazio di lavoro. Tutti i dati condivisi delle tue commesse.</p><div class="studio-hero-meta"><span>'+count+' cantieri</span><span>'+completed+' completati</span><span>'+late+' oltre la fine stimata</span></div></div><div class="studio-ring-wrap"><div class="studio-ring" role="img" aria-label="Avanzamento portafoglio '+E(p==null?'non disponibile':pct(p))+'" style="--ring:'+clamp(p||0)+'%"><strong>'+E(p==null?'—':pct(p))+'</strong></div><div class="studio-ring-text"><b>Avanzamento globale</b>Ponderato sul valore monitorato</div></div></section>';
}
function studioToggleMarkup(){const v=studioPref('portfolio','cards');return '<div class="studio-only no-print"><div class="studio-view-toggle" aria-label="Visualizzazione cantieri"><button type="button" data-studio-view="cards" aria-pressed="'+(v!=='table')+'" onclick="studioView(\'cards\')">▦ Schede</button><button type="button" data-studio-view="table" aria-pressed="'+(v==='table')+'" onclick="studioView(\'table\')">☰ Tabella</button></div></div>'}
function studioProjects(rows){
 return '<div class="studio-only studio-cards-wrap"><div class="studio-projects">'+rows.map(s=>{const t=stats(s),id=E(s.id),st=status(s);
 return '<article class="studio-project"><div class="studio-project-top"><div class="studio-site-symbol"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21h18M5 21V8l8-5v18M13 21V11h6v10M8 9v1m0 4v1m0 3v1m8-5v1m0 3v1"/></svg></div>'+statePill(s)+'</div><div><h3>'+E(s.name)+'</h3><div class="studio-ref">'+E([s.code,s.ref].filter(Boolean).join(' · ')||'Referente da inserire')+'</div></div><div class="studio-project-progress"><span class="muted">Avanzamento</span><strong style="color:'+progressColor(t.p)+'">'+pct(t.p)+'</strong></div>'+bar(t.p)+'<div class="studio-project-money"><div><span>VALORE CME</span><b>'+moneyOrDash(cmeTotal(s))+'</b></div><div><span>CONTRATTO</span><b>'+moneyOrDash(s.contractAmount)+'</b></div></div><div class="studio-project-bottom"><div><label>FINE STIMATA</label><div class="studio-project-date '+(st[1]==='late'?'overdue-date':'')+'">'+E(s.end?day(s.end):'Da inserire')+'</div></div><div class="forecast-cell"><label>SCOSTAMENTO PREVISTO</label>'+forecastCell(s)+'</div></div><div class="studio-project-actions no-print"><button class="studio-open" onclick="openSite(\''+id+'\')">Apri cantiere →</button><button class="studio-cost" onclick="openCost(\''+id+'\')">Centro costi</button></div></article>'
 }).join('')+'</div></div>';
}
function initStudio(){
 studioTheme(studioPref('theme','studio'));studioView(studioPref('portfolio','cards'));
 let last=null;
 const reset=el=>{if(el){el.style.removeProperty('--rx');el.style.removeProperty('--ry');el.style.removeProperty('--mx');el.style.removeProperty('--my')}};
 document.addEventListener('pointermove',e=>{
  if(document.documentElement.dataset.theme!=='studio'||e.pointerType!=='mouse'||!window.matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)').matches){reset(last);last=null;return}
  const el=e.target.closest?.('.metric,.studio-project,.tk-flow-card,.tk-site-card');
  if(el!==last){reset(last);last=el}if(!el)return;
  const r=el.getBoundingClientRect();if(!r.width||!r.height)return;
  const x=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y=Math.max(0,Math.min(1,(e.clientY-r.top)/r.height));
  el.style.setProperty('--mx',(x*100)+'%');el.style.setProperty('--my',(y*100)+'%');el.style.setProperty('--rx',((.5-y)*3)+'deg');el.style.setProperty('--ry',((x-.5)*3)+'deg');
 },{passive:true});
 document.addEventListener('pointerout',e=>{if(last&&(!e.relatedTarget||!last.contains(e.relatedTarget))){reset(last);last=null}});
 window.addEventListener('blur',()=>{reset(last);last=null});
}