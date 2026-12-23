export const SIGNATURE_LIMIT=80000;
export const signatureValid=s=>typeof s==="string"&&s.length>100&&s.length<=SIGNATURE_LIMIT&&/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(s);
export const hasEmployeeSignature=r=>[1,2].includes(r?.documentVersion)&&signatureValid(r.employeeSignature);
export const hasDecisionSignature=r=>signatureValid(r?.decisionSignature);
export const signatureLabel=r=>hasEmployeeSignature(r)?(hasDecisionSignature(r)?"Due sottoscrizioni":r.status==="pending"?"Firmata dal dipendente":"Firma datore mancante"):(hasDecisionSignature(r)?"Solo esito sottoscritto":"Richiesta precedente · non firmata");
// Resize the authorized image locally, with no external image service.
export function rasterizeSignature(image,canvasFactory=(w,h)=>{const c=document.createElement("canvas");c.width=w;c.height=h;return c}){
  const iw=image.naturalWidth||image.width,ih=image.naturalHeight||image.height;
  if(!iw||!ih||iw>16000||ih>16000)throw Error("Immagine non valida");
  const scale=Math.min(1,640/iw,200/ih);
  for(let factor=1;factor>=.24;factor*=.8){
    const w=Math.max(1,Math.round(iw*scale*factor)),h=Math.max(1,Math.round(ih*scale*factor));
    const canvas=canvasFactory(w,h),ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,w,h);ctx.drawImage(image,0,0,w,h);
    const png=canvas.toDataURL("image/png");if(signatureValid(png))return png;
  }
  throw Error("Immagine non utilizzabile");
}
export function makeSignaturePad(canvas,clear,changed=()=>{}){
  const w=640,h=200;canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext("2d");let active=null,last=null,ink=0;
  const reset=()=>{active=null;last=null;ink=0;ctx.fillStyle="#fff";ctx.fillRect(0,0,w,h);changed(false)};
  const pos=e=>{const b=canvas.getBoundingClientRect();return {x:Math.max(0,Math.min(w,(e.clientX-b.left)*w/b.width)),y:Math.max(0,Math.min(h,(e.clientY-b.top)*h/b.height))}};
  canvas.onpointerdown=e=>{if(active!==null||e.button!==0)return;e.preventDefault();active=e.pointerId;last=pos(e);try{canvas.setPointerCapture(active)}catch{}};
  canvas.onpointermove=e=>{if(active!==e.pointerId||!last)return;e.preventDefault();const p=pos(e);const d=Math.hypot(p.x-last.x,p.y-last.y);if(d>0){ctx.strokeStyle="#173353";ctx.lineWidth=4;ctx.lineCap="round";ctx.lineJoin="round";ctx.beginPath();ctx.moveTo(last.x,last.y);ctx.lineTo(p.x,p.y);ctx.stroke();ink+=d;last=p;changed(ink>=25)}};
  const stop=e=>{if(e.pointerId===active){active=null;last=null}};
  canvas.onpointerup=stop;canvas.onpointercancel=stop;canvas.onlostpointercapture=stop;
  clear.onclick=reset;reset();
  return {reset,hasInk:()=>ink>=25,value:()=>{if(ink<25)return "";const s=canvas.toDataURL("image/png");return signatureValid(s)?s:""}};
}
