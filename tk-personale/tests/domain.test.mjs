import test from "node:test";
import assert from "node:assert/strict";
import {validate,validDate,validTime,csvCell,activeOn,normalizeProfile,canSubmit,canDecide} from "../dist/domain.mjs";
const base={type:"ferie",startDate:"2027-01-03",endDate:"2027-01-05",startTime:"",endTime:"",note:""};
test("ferie valide",()=>assert.equal(validate(base),""));
test("date impossibili e intervalli invertiti",()=>{assert.equal(validDate("2027-02-29"),false);assert.equal(validDate("2028-02-29"),true);assert.ok(validate({...base,endDate:"2027-01-01"}));});
test("permessi orari solo nello stesso giorno",()=>{const r={...base,type:"orario",endDate:base.startDate,startTime:"08:00",endTime:"10:00"};assert.equal(validate(r),"");assert.ok(validate({...r,endDate:base.endDate}));assert.ok(validate({...r,endTime:"07:00"}));assert.equal(validTime("24:00"),false);});
test("tipologie e note non valide",()=>{assert.ok(validate({...base,type:"malattia"}));assert.ok(validate({...base,note:"a".repeat(401)}));assert.ok(validate({...base,startTime:"09:00"}));});
test("calendario solo approvati",()=>{assert.equal(activeOn({...base,status:"approved"},"2027-01-04"),true);assert.equal(activeOn({...base,status:"pending"},"2027-01-04"),false);assert.equal(activeOn({...base,status:"approved"},"2027-01-06"),false);});
test("CSV non esegue formule in celle controllate dall'utente",()=>{assert.equal(csvCell("=1+1"),"\"'=1+1\"");assert.equal(csvCell('A"B'),'"A""B"');assert.equal(csvCell("  +1"),"\"'  +1\"");});

test("account legacy moderatore: solo profilo dipendente, no approvazioni",()=>{const p=normalizeProfile({name:"Delegato",role:"moderator",active:true},"m");assert.equal(p.role,"employee");assert.equal(canSubmit(p),true);assert.equal(canDecide(p,{employeeId:"e",status:"pending"}),false);assert.equal(normalizeProfile({name:"A",role:"admin",active:"true"},"a"),null);});
test("solo admin attivo decide le richieste pendenti di altri",()=>{const a=normalizeProfile({name:"Admin",role:"admin",active:true},"a");assert.equal(canDecide(a,{employeeId:"e",status:"pending"}),true);assert.equal(canDecide(a,{employeeId:"a",status:"pending"}),false);assert.equal(canDecide(a,{employeeId:"e",status:"approved"}),false);assert.equal(canDecide({...a,active:false},{employeeId:"e",status:"pending"}),false);});

import {loginEmail} from "../dist/domain.mjs";
test("codici dipendenti e compatibilità email esistenti",()=>{assert.equal(loginEmail("TK001"),"tk001@tk-personale.invalid");assert.equal(loginEmail("tk-12"),"tk012@tk-personale.invalid");assert.equal(loginEmail(" TK 007 "), "tk007@tk-personale.invalid");assert.equal(loginEmail("admin@example.com"),"admin@example.com");assert.equal(loginEmail("TK000"),"");assert.equal(loginEmail("TKABC"),"");assert.equal(loginEmail("non valido"),"");});
