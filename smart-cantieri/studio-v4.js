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
 const d=romeDate(),formatted=new Date(d+'T12:00:00Z').toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Rome'});
 const upcoming=sites.filter(s=>s.end&&dateIndex(s.end)!==null&&status(s)[1]!=='ok').sort((a,b)=>a.end.localeCompare(b.end)).slice(0,3);
 const agenda=upcoming.map(s=>{const dt=new Date(s.end+'T12:00:00Z'),past=s.end<d;return '<button class="studio-deadline" onclick="openSite(\''+E(s.id)+'\')"><span class="studio-date-tile '+(past?'is-overdue':'')+'"><b>'+dt.getUTCDate()+'</b><small>'+E(dt.toLocaleDateString('it-IT',{month:'short',timeZone:'UTC'}))+'</small></span><span class="studio-deadline-name"><strong>'+E(s.name)+'</strong><small>'+E(past?'Fine stimata superata':s.end===d?'Scadenza oggi':day(s.end))+'</small></span><span class="studio-arrow" aria-hidden="true">↗</span></button>'}).join('');
 return '<div class="studio-only studio-overview"><div class="studio-topline"><span class="studio-kicker"><i></i> Area operativa</span><span class="studio-today">'+E(formatted)+'</span></div><div class="studio-overview-grid"><section class="studio-hero" aria-label="Riepilogo portafoglio"><div class="studio-hero-content"><div class="hero-overline"><span></span> TEKNO SMART CANTIERI</div><h2>Portfolio Overview</h2><p>Monitoraggio di avanzamento, tempi e costi delle commesse.</p><div class="studio-hero-meta"><span><b>'+count+'</b> cantieri</span><span><b>'+completed+'</b> completati</span><span><b>'+late+'</b> oltre scadenza</span></div></div><div class="studio-ring-wrap"><div class="studio-ring" role="img" aria-label="Avanzamento portafoglio '+E(p==null?'non disponibile':pct(p))+'"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" stroke="rgba(255,255,255,.13)" stroke-width="8" fill="none"/><circle class="studio-ring-value" cx="60" cy="60" r="52" pathLength="100" stroke="#a4e0ff" stroke-width="8" stroke-linecap="round" fill="none" stroke-dasharray="'+clamp(p||0)+' 100" transform="rotate(-90 60 60)"/></svg><div class="studio-ring-center"><strong>'+E(p==null?'—':pct(p))+'</strong><small>AVANZAMENTO</small></div></div></div><div class="studio-orbit"></div></section><section class="studio-agenda"><div class="studio-agenda-head"><div><span class="studio-kicker">PIANIFICAZIONE</span><h2>Scadenze</h2></div><span class="studio-agenda-icon" aria-hidden="true">'+studioIcon('calendar')+'</span></div><div class="studio-deadlines">'+(agenda||'<p class="muted">Nessuna scadenza registrata.</p>')+'</div><div class="studio-agenda-foot">Date di fine stimate · cantieri non conclusi</div></section></div></div>';
}
function studioIcon(name){
 const paths={home:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',plus:'<path d="M12 5v14M5 12h14"/><circle cx="12" cy="12" r="9"/>',archive:'<rect x="4" y="4" width="16" height="5" rx="1.5"/><path d="M6 9v11h12V9M10 13h4"/>',exit:'<path d="M10 4H5v16h5m5-12 4 4-4 4m4-4H9"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h2m4 0h2m-8 3h2"/>',wallet:'<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 9h18m-5 5h5"/><circle cx="16" cy="14" r=".7"/>',layers:'<path d="m12 3 9 5-9 5-9-5 9-5zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',trend:'<path d="M3 19V5m0 14h18M6 15l5-5 4 3 6-7m-5 0h5v5"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',building:'<path d="M3 21h18M5 21V8l8-5v18M13 21V11h6v10M8 9v1m0 4v1m0 3v1m8-5v1m0 3v1"/>'};
 return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[name]||paths.home)+'</svg>';
}
function studioMetricDecorate(){
 const icons=['building','layers','wallet','wallet','trend','clock'];
 document.querySelectorAll('.dashboard-grid>.metric').forEach((el,i)=>{
  if(el.querySelector('.studio-metric-icon'))return;
  const span=document.createElement('span');span.className='studio-only studio-metric-icon';span.innerHTML=studioIcon(icons[i%icons.length]);el.prepend(span);
 });
}
function studioToggleMarkup(){const v=studioPref('portfolio','cards');return '<div class="studio-only no-print"><div class="studio-view-toggle" aria-label="Visualizzazione cantieri"><button type="button" data-studio-view="cards" aria-pressed="'+(v!=='table')+'" onclick="studioView(\'cards\')">▦ Schede</button><button type="button" data-studio-view="table" aria-pressed="'+(v==='table')+'" onclick="studioView(\'table\')">☰ Tabella</button></div></div>'}
let studioSelectedId='';
function studioSelectProject(el){
 if(!el||document.documentElement.dataset.theme!=='studio')return;
 studioSelectedId=el.dataset.projectId||'';
 for(const card of document.querySelectorAll('.studio-project'))card.dataset.selected=String(card.dataset.projectId===studioSelectedId);
}
function studioProjects(rows){
 return '<div class="studio-only studio-cards-wrap"><div class="studio-projects">'+rows.map(s=>{
 const t=stats(s),id=E(s.id),st=status(s);
 return '<article class="studio-project" data-project-id="'+id+'" data-selected="'+(s.id===studioSelectedId)+'" tabindex="0" aria-label="'+E(s.name)+'">'+
 '<div class="studio-project-identity"><div class="studio-project-top"><div class="studio-site-symbol">'+studioIcon('building')+'</div>'+statePill(s)+'</div><h3>'+E(s.name)+'</h3><div class="studio-ref">'+E([s.code,s.ref].filter(Boolean).join(' · ')||'Referente da inserire')+'</div></div>'+
 '<div class="studio-project-stage"><div class="studio-project-progress"><span class="muted">Avanzamento</span><strong style="color:'+progressColor(t.p)+'">'+pct(t.p)+'</strong></div>'+bar(t.p)+'</div>'+
 '<div class="studio-project-money"><div><span>VALORE CME</span><b>'+E(moneyOrDash(cmeTotal(s)))+'</b></div><div><span>CONTRATTO</span><b>'+E(moneyOrDash(s.contractAmount))+'</b></div></div>'+
 '<div class="studio-project-bottom"><div><label>FINE STIMATA</label><div class="studio-project-date '+(st[1]==='late'?'overdue-date':'')+'">'+E(s.end?day(s.end):'Da inserire')+'</div></div><div class="forecast-cell"><label>SCOSTAMENTO PREVISTO</label>'+forecastCell(s)+'</div></div>'+
 '<div class="studio-project-actions no-print"><button class="studio-open" onclick="openSite(\''+id+'\')">Apri cantiere →</button><button class="studio-cost" onclick="openCost(\''+id+'\')">Centro costi</button></div></article>'
 }).join('')+'</div></div>';
}
function initStudio(){
 studioTheme(studioPref('theme','studio'));studioView(studioPref('portfolio','cards'));
 document.addEventListener('click',e=>studioSelectProject(e.target.closest?.('.studio-project')),true);
 document.addEventListener('focusin',e=>studioSelectProject(e.target.closest?.('.studio-project')));
 document.addEventListener('keydown',e=>{if(e.target.matches?.('.studio-project')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();studioSelectProject(e.target)}});

 const navIcons=[['nav-home','home'],['nav-new','plus'],['nav-backup','archive']];
 for(const [id,icon] of navIcons){const el=$(id);if(el){const span=document.createElement('span');span.className='studio-only studio-nav-icon';span.innerHTML=studioIcon(icon);el.prepend(span)}}
 const exit=document.querySelector('#mainNav button[onclick="logoutCloud()"]');
 if(exit){const span=document.createElement('span');span.className='studio-only studio-nav-icon';span.innerHTML=studioIcon('exit');exit.prepend(span)}
 // Keep presentation state in sync without changing any app data or rewriting forms.
 let view='';
 const sync=()=>{if(currentView!==view){view=currentView;document.documentElement.dataset.studioPage=view||''}studioMetricDecorate()};
 if(typeof MutationObserver!=='undefined'){const el=$('app');if(el)new MutationObserver(sync).observe(el,{childList:true,subtree:true})}
 sync();
 // Proximity lighting begins just outside a card. Motion is interpolated, not tied to pointer-event frequency.
 const media=()=>window.matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)').matches;
 const states=new Map();let frame=0,px=-9999,py=-9999,dirty=false;
 const reset=()=>{for(const [el] of states){el.style.removeProperty('--rx');el.style.removeProperty('--ry');el.style.removeProperty('--mx');el.style.removeProperty('--my');el.style.removeProperty('--studio-glow');el.style.removeProperty('--lift')}states.clear();if(frame)cancelAnimationFrame(frame);frame=0;dirty=false};
 const tick=()=>{frame=0;if(document.documentElement.dataset.theme!=='studio'||!media()){reset();return}
 if(dirty){dirty=false;const cards=document.querySelectorAll('.metric,.studio-project,.tk-flow-card,.tk-site-card,.studio-hero,.studio-agenda');for(const el of cards){const r=el.getBoundingClientRect();if(!r.width||!r.height||r.bottom<0||r.top>innerHeight)continue;const dx=Math.max(r.left-px,0,px-r.right),dy=Math.max(r.top-py,0,py-r.bottom),distance=Math.hypot(dx,dy),weight=Math.max(0,1-distance/70);
 if(!weight&&!states.has(el))continue;const s=states.get(el)||{x:0,y:0,l:0,g:0};const x=Math.max(0,Math.min(1,(px-r.left)/r.width)),y=Math.max(0,Math.min(1,(py-r.top)/r.height));
 Object.assign(s,{tx:(.5-y)*3*weight,ty:(x-.5)*3*weight,tl:-4*weight,tg:weight,mx:x*100,my:y*100});states.set(el,s)}}
 let moving=false;
 for(const [el,s] of states){if(!el.isConnected){states.delete(el);continue}for(const [k,t] of [['x','tx'],['y','ty'],['l','tl'],['g','tg']]){s[k]+=(s[t]-s[k])*.21;if(Math.abs(s[t]-s[k])>.015)moving=true}
 el.style.setProperty('--rx',s.x.toFixed(2)+'deg');el.style.setProperty('--ry',s.y.toFixed(2)+'deg');el.style.setProperty('--lift',s.l.toFixed(2)+'px');el.style.setProperty('--studio-glow',s.g.toFixed(3));el.style.setProperty('--mx',s.mx+'%');el.style.setProperty('--my',s.my+'%');
 if(!s.tg&&s.g<.015){for(const k of ['--rx','--ry','--lift','--studio-glow','--mx','--my'])el.style.removeProperty(k);states.delete(el)}}
 if(moving||dirty)frame=requestAnimationFrame(tick);
 };
 document.addEventListener('pointermove',e=>{if(document.documentElement.dataset.theme!=='studio'||e.pointerType!=='mouse'||!media()){if(states.size)reset();return}px=e.clientX;py=e.clientY;dirty=true;if(!frame)frame=requestAnimationFrame(tick)},{passive:true});
 document.addEventListener('pointerout',e=>{if(!e.relatedTarget){px=-9999;py=-9999;dirty=true;if(states.size&&!frame)frame=requestAnimationFrame(tick)}});
 window.addEventListener('blur',reset);window.addEventListener('scroll',()=>{if(states.size){dirty=true;if(!frame)frame=requestAnimationFrame(tick)}},{passive:true});
}
