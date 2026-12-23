import test from "node:test";
import assert from "node:assert/strict";
import {rasterizeSignature,signatureValid,hasEmployeeSignature,hasDecisionSignature,signatureLabel} from "../dist/signature-v1.mjs";
import {canonicalDocument,fingerprint,jpegToPdf,renderDocument} from "../dist/document-v1.mjs";
const signature="data:image/png;base64,iVBORw0KGgo"+"A".repeat(140);
const record={id:"test-001",documentVersion:1,employeeId:"test",employeeName:"Mario Rossi",employeeCode:"TK-DEMO",type:"orario",startDate:"2027-01-03",endDate:"2027-01-03",startTime:"08:00",endTime:"10:00",note:"",status:"pending",createdAt:new Date("2026-12-23T09:00:00Z"),employeeSignature:signature,employeeAuthTime:1798016400,decisionAt:null,decisionBy:null,decisionName:null,reason:"",decisionSignature:null,decisionAuthTime:null};
test("verifica formato e limite immagine",()=>{assert.equal(signatureValid(signature),true);assert.equal(signatureValid("data:image/svg+xml;base64,"+"A".repeat(200)),false);assert.equal(signatureValid("data:image/png;base64,"+"A".repeat(80001)),false);assert.equal(signatureValid(""),false)});
test("richieste precedenti non sono indicate come firmate",()=>{assert.equal(hasEmployeeSignature({}),false);assert.equal(signatureLabel({status:"approved"}),"Richiesta precedente · non firmata");assert.equal(signatureLabel({...record,status:"approved",decisionSignature:signature}),"Due sottoscrizioni");assert.equal(hasDecisionSignature(record),false);assert.equal(signatureLabel({...record,documentVersion:undefined,decisionSignature:signature}),"Solo esito sottoscritto")});
test("impronta dati include note, decisione, firme e documento",async()=>{const a=await fingerprint(record);assert.match(a,/^[0-9a-f]{64}$/);assert.equal(a,await fingerprint({...record}));for(const delta of [{note:"test"},{status:"approved"},{employeeSignature:signature+"B"},{decisionSignature:signature},{id:"test-002"}])assert.notEqual(a,await fingerprint({...record,...delta}));assert.equal(JSON.parse(canonicalDocument(record)).createdAt,"2026-12-23T09:00:00.000Z")});
test("contenitore PDF ha intestazione, xref e pagina A4",()=>{const pdf=jpegToPdf(Uint8Array.from([255,216,255,217]),1,1),txt=new TextDecoder().decode(pdf);assert.ok(txt.startsWith("%PDF-1.4"));assert.match(txt,/MediaBox \[0 0 595.28 841.89\]/);assert.ok(txt.endsWith("%%EOF\n"))});

test("la nuova versione senza riconferma password conserva la firma dipendente",()=>{assert.equal(hasEmployeeSignature({...record,documentVersion:2}),true);assert.equal(signatureLabel({...record,documentVersion:2,status:"approved",decisionSignature:signature,decisionMethod:"registered-stamp"}),"Due sottoscrizioni")});
test("metodo di apposizione della firma amministratore tracciato nel documento",async()=>{const r={...record,status:"approved",decisionSignature:signature};assert.equal(Object.hasOwn(JSON.parse(canonicalDocument(r)),"decisionMethod"),false);assert.equal(JSON.parse(canonicalDocument({...r,decisionMethod:"registered-stamp"})).decisionMethod,"registered-stamp");assert.notEqual(await fingerprint(r),await fingerprint({...r,decisionMethod:"registered-stamp"}))});
test("immagine aziendale convertita localmente rispettando limiti, proporzioni e dimensioni",()=>{const sizes=[];const fakeCanvas=(w,h)=>{sizes.push([w,h]);return {getContext:()=>({fillRect(){},drawImage(){}}),toDataURL:()=>sizes.length===1?"data:image/png;base64,iVBORw0KGgo"+"A".repeat(90000):signature}};assert.equal(rasterizeSignature({width:768,height:350},fakeCanvas),signature);assert.deepEqual(sizes,[[439,200],[351,160]]);assert.throws(()=>rasterizeSignature({width:0,height:0},fakeCanvas))});

test("il PDF non mostra i codici interni, ma conserva identificativo e codice nei dati",async()=>{
 const drawn=[],noop=()=>{};
 const canvasFactory=(width,height)=>({width,height,getContext:()=>({scale:noop,fillRect:noop,strokeRect:noop,beginPath:noop,moveTo:noop,lineTo:noop,stroke:noop,drawImage:noop,fillText:v=>drawn.push(String(v)),measureText:v=>({width:String(v).length*6})}),toDataURL:()=>"data:image/jpeg;base64,/9j/2Q=="});
 const source={...record,documentVersion:2,status:"approved",decisionSignature:signature,decisionMethod:"registered-stamp"};
 const out=await renderDocument(source,{canvasFactory,imageLoader:async()=>({width:200,height:100})});
 assert.ok(drawn.includes(source.employeeName));assert.ok(drawn.includes("APPROVATA"));
 assert.ok(!drawn.some(v=>v.includes("TKP-"+source.id)||v.includes(source.employeeCode)));
 assert.ok(out.filename.includes(source.id));assert.equal(JSON.parse(canonicalDocument(source)).employeeCode,source.employeeCode);
});
