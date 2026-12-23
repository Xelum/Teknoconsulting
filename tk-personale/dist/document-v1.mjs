import {HEADER,FOOTER} from "./branding-v1.mjs";
import {TYPES,STATUS,formatDate} from "./domain.mjs?v=20261223-2";
import {hasEmployeeSignature,hasDecisionSignature,signatureLabel} from "./signature-v1.mjs?v=2";
const W=595.28,H=841.89,SCALE=2.6;
const INK="#16314d", MUTED="#4c6176", LINE="#aab9c7", BG="#f1f5f9";
const makeCanvas=(w,h)=>{const c=document.createElement("canvas");c.width=w;c.height=h;return c};
const loadImage=uri=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error("Immagine non leggibile"));im.src=uri});
const utf=s=>new TextEncoder().encode(s);
const decode=data=>Uint8Array.from(atob(data.slice(data.indexOf(",")+1)),c=>c.charCodeAt(0));
const safe=s=>String(s??"").replace(/\s+/gu," ").trim();
const dtime=t=>{try{const d=t?.toDate?t.toDate():new Date(t);return t&&!Number.isNaN(+d)?new Intl.DateTimeFormat("it-IT",{dateStyle:"short",timeStyle:"medium",timeZone:"Europe/Rome"}).format(d):"—"}catch{return "—"}};
const iso=t=>{try{const d=t?.toDate?t.toDate():new Date(t);return t&&!Number.isNaN(+d)?d.toISOString():null}catch{return null}};
const pdfId=r=>"TKP-"+String(r.id||"ANTEPRIMA");
export function canonicalDocument(r){
 return JSON.stringify({version:1,id:String(r.id||""),documentVersion:r.documentVersion??null,employeeId:r.employeeId,employeeName:r.employeeName,employeeCode:r.employeeCode??"",type:r.type,startDate:r.startDate,endDate:r.endDate,startTime:r.startTime,endTime:r.endTime,note:r.note,status:r.status,createdAt:iso(r.createdAt),employeeSignature:r.employeeSignature??null,employeeAuthTime:r.employeeAuthTime??null,decisionAt:iso(r.decisionAt),decisionBy:r.decisionBy??null,decisionName:r.decisionName??null,reason:r.reason??"",decisionSignature:r.decisionSignature??null,decisionAuthTime:r.decisionAuthTime??null,...(r.decisionMethod?{decisionMethod:r.decisionMethod}:{})});
}
export async function fingerprint(r){const digest=await globalThis.crypto.subtle.digest("SHA-256",utf(canonicalDocument(r)));return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("")}
export function jpegToPdf(jpeg,width,height){
 const chunks=[];let len=0;const offsets=[0];const add=x=>{const a=typeof x==="string"?utf(x):x;chunks.push(a);len+=a.length};
 const obj=(n,body)=>{offsets[n]=len;add(n+" 0 obj\n");add(body);add("\nendobj\n")};
 add("%PDF-1.4\n%TKP\n");obj(1,"<< /Type /Catalog /Pages 2 0 R >>");
 obj(2,"<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
 obj(3,"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>");
 offsets[4]=len;add("4 0 obj\n<< /Type /XObject /Subtype /Image /Width "+width+" /Height "+height+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+jpeg.length+" >>\nstream\n");add(jpeg);add("\nendstream\nendobj\n");
 const content="q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n";obj(5,"<< /Length "+utf(content).length+" >>\nstream\n"+content+"endstream");
 const xref=len;add("xref\n0 6\n0000000000 65535 f \n");for(let i=1;i<=5;i++)add(String(offsets[i]).padStart(10,"0")+" 00000 n \n");add("trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n");const result=new Uint8Array(len);let p=0;for(const c of chunks){result.set(c,p);p+=c.length}return result;
}
function wrap(ctx,value,width){const words=safe(value).split(" ");let lines=[],line="";for(const word of words){let token=word;if(ctx.measureText(line+(line?" ":"")+token).width<=width){line+=(line?" ":"")+token;continue}if(line){lines.push(line);line=""}while(ctx.measureText(token).width>width&&token.length>1){let part="";for(const ch of token){if(part&&ctx.measureText(part+ch).width>width)break;part+=ch;}if(!part)break;lines.push(part);token=token.slice(part.length)}line=token;}if(line||!lines.length)lines.push(line);return lines;}
export async function renderDocument(r,{draft=false,canvasFactory=makeCanvas,imageLoader=loadImage}={}){
 const canvas=canvasFactory(Math.round(W*SCALE),Math.round(H*SCALE));const ctx=canvas.getContext("2d");ctx.scale(canvas.width/W,canvas.height/H);ctx.fillStyle="#fff";ctx.fillRect(0,0,W,H);ctx.textBaseline="top";
 const font=(size,bold=false)=>{ctx.font=(bold?"700 ":"400 ")+size+"px Arial, sans-serif"};
 const txt=(v,x,y,size=11,bold=false,color=INK)=>{font(size,bold);ctx.fillStyle=color;ctx.fillText(String(v??""),x,y)};
 const rule=(y)=>{ctx.strokeStyle=LINE;ctx.lineWidth=.65;ctx.beginPath();ctx.moveTo(32,y);ctx.lineTo(W-32,y);ctx.stroke()};
 const panel=(y,h)=>{ctx.fillStyle=BG;ctx.fillRect(32,y,W-64,h);ctx.strokeStyle=LINE;ctx.lineWidth=.7;ctx.strokeRect(32,y,W-64,h)};
 const title=(v,y)=>{ctx.fillStyle=INK;ctx.fillRect(32,y,W-64,21);txt(v,42,y+5,11,true,"#fff")};
 const fitted=(value,x,y,width,height,{size=11,bold=false,color=INK}={})=>{
  for(let sz=size;sz>=7;sz-=.5){font(sz,bold);const lines=wrap(ctx,value,width);if(lines.length*(sz+2)<=height){lines.forEach((v,i)=>txt(v,x,y+i*(sz+2),sz,bold,color));return}}
  // Fit extreme historical inputs without discarding any characters.
  font(7,bold);ctx.fillStyle=color;let layoutWidth=width,lines=wrap(ctx,value,layoutWidth),maxLines=Math.floor(height/9);
  while(lines.length>maxLines){layoutWidth*=1.15;lines=wrap(ctx,value,layoutWidth)}
  lines.forEach((line,i)=>ctx.fillText(line,x,y+i*9,width));
 };
 const image=async(uri,x,y,w,h)=>{const im=await imageLoader(uri);const iw=im.width,ih=im.height;if(!iw||!ih)throw Error("Immagine non valida");const s=Math.min(w/iw,h/ih),dw=iw*s,dh=ih*s;ctx.drawImage(im,x+(w-dw)/2,y+(h-dh)/2,dw,dh)};
 await image(HEADER,22,17,551,70);
 txt("RICHIESTA FERIE / PERMESSO",32,99,19,true);txt(pdfId(r),32,124,9,true,MUTED);
 const state=draft?"ANTEPRIMA · NON SOTTOSCRITTA":r.status==="pending"?"IN ATTESA DI VALUTAZIONE":(STATUS[r.status]||"").toUpperCase();
 txt(state,32,140,11,true,r.status==="approved"&&!draft?"#087a52":r.status==="rejected"&&!draft?"#a42739":INK);
 rule(158);title("INFORMAZIONI SULLA RICHIESTA",167);
 txt("Datore di lavoro",32,198,9,true,MUTED);txt("Tekno Consulting S.r.l.",32,211,12,true);
 txt("Dipendente",32,233,9,true,MUTED);fitted(r.employeeName,32,246,390,32,{size:13,bold:true});fitted(r.employeeCode||"—",455,246,106,32,{size:11,bold:true});
 txt("Tipologia",32,278,9,true,MUTED);txt(TYPES[r.type]||r.type,32,291,12,true);
 txt(r.type==="orario"?"Giorno e orario":"Periodo richiesto",32,313,9,true,MUTED);
 const period=r.type==="orario"?formatDate(r.startDate)+"   ·   "+r.startTime+" – "+r.endTime:formatDate(r.startDate)+(r.startDate===r.endDate?"":" – "+formatDate(r.endDate));
 fitted(period,32,326,530,24,{size:12,bold:true});
 txt("Note del dipendente",32,350,9,true,MUTED);panel(364,85);fitted(r.note||"Nessuna nota.",42,374,511,66,{size:10});
 txt("Data e ora richiesta",32,460,9,true,MUTED);txt(draft?"Da registrare":dtime(r.createdAt),32,475,10,true);txt("Firma del dipendente",321,460,9,true,MUTED);
 panel(489,56);ctx.fillStyle="#fff";ctx.fillRect(319,490,243,54);ctx.strokeStyle=LINE;ctx.strokeRect(319,490,243,54);
 if(!draft&&hasEmployeeSignature(r))await image(r.employeeSignature,331,492,219,49);else txt(draft?"Da sottoscrivere":"Firma non acquisita",333,510,10,false,MUTED);
 txt(draft?"Documento di anteprima":hasEmployeeSignature(r)?"Sottoscrizione elettronica semplice":"Richiesta precedente alla procedura di firma",42,511,9,false,MUTED);
 title("VALUTAZIONE DEL DATORE DI LAVORO",557);
 txt("Esito",32,588,9,true,MUTED);txt(draft||r.status==="pending"?"In attesa":STATUS[r.status]||r.status,32,602,12,true,r.status==="approved"&&!draft?"#087a52":r.status==="rejected"&&!draft?"#a42739":INK);
 txt("Note / motivazione",32,623,9,true,MUTED);panel(636,76);fitted(draft||r.status==="pending"?"Da compilare":r.reason||"Nessuna nota.",42,643,511,65,{size:10});
 txt("Data e ora valutazione",32,715,9,true,MUTED);txt(draft||r.status==="pending"?"—":dtime(r.decisionAt),32,728,10,true);fitted(draft||!r.decisionName?"":r.decisionName,32,742,265,24,{size:10,bold:true});
 txt(r.decisionMethod==="registered-stamp"?"Firma aziendale preimpostata":"Firma del valutatore",321,715,9,true,MUTED);ctx.fillStyle="#fff";ctx.fillRect(319,728,243,43);ctx.strokeStyle=LINE;ctx.strokeRect(319,728,243,43);
 if(!draft&&hasDecisionSignature(r)){await image(r.decisionSignature,329,730,223,39)}else txt(draft||r.status==="pending"?"Da sottoscrivere":"Firma non acquisita",331,742,9,false,MUTED);
 const hash=draft||!r.createdAt?"":await fingerprint(r);
 txt(draft?"Anteprima non valida come ricevuta.":signatureLabel(r)+" · PDF prodotto dai dati registrati; non è una firma digitale qualificata.",32,777,7.5,false,MUTED);
 if(hash)txt("Impronta dei dati SHA-256: "+hash,32,787,7,false,MUTED);
 await image(FOOTER,40,805,515,28);
 const preview=canvas.toDataURL("image/jpeg",.94),jpeg=decode(preview);
 return {bytes:jpegToPdf(jpeg,canvas.width,canvas.height),preview,hash,filename:(draft?"ANTEPRIMA-":"")+pdfId(r).replace(/[^A-Za-z0-9_-]/g,"_")+".pdf"};
}
