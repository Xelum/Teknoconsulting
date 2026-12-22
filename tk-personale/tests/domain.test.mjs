import test from "node:test";
import assert from "node:assert/strict";
import {validate,validDate,validTime,csvCell,activeOn,canSubmit,canReview,canDecide} from "../dist/domain.mjs";
const base={type:"ferie",startDate:"2027-01-03",endDate:"2027-01-05",startTime:"",endTime:"",note:""};
test("ferie valide",()=>assert.equal(validate(base),""));
test("date impossibili e intervalli invertiti",()=>{assert.equal(validDate("2027-02-29"),false);assert.equal(validDate("2028-02-29"),true);assert.ok(validate({...base,endDate:"2027-01-01"}));});
test("permessi orari solo nello stesso giorno",()=>{const r={...base,type:"orario",endDate:base.startDate,startTime:"08:00",endTime:"10:00"};assert.equal(validate(r),"");assert.ok(validate({...r,endDate:base.endDate}));assert.ok(validate({...r,endTime:"07:00"}));assert.equal(validTime("24:00"),false);});
test("tipologie e note non valide",()=>{assert.ok(validate({...base,type:"malattia"}));assert.ok(validate({...base,note:"a".repeat(401)}));assert.ok(validate({...base,startTime:"09:00"}));});
test("calendario solo approvati",()=>{assert.equal(activeOn({...base,status:"approved"},"2027-01-04"),true);assert.equal(activeOn({...base,status:"pending"},"2027-01-04"),false);assert.equal(activeOn({...base,status:"approved"},"2027-01-06"),false);});
test("CSV non esegue formule in celle controllate dall'utente",()=>{assert.equal(csvCell("=1+1"),"\"'=1+1\"");assert.equal(csvCell('A"B'),'"A""B"');assert.equal(csvCell("  +1"),"\"'  +1\"");});

const employee={uid:"e",role:"employee",active:true},moderator={uid:"m",role:"moderator",active:true},admin={uid:"a",role:"admin",active:true};
test("delega: il delegato conserva la propria area personale",()=>{assert.equal(canSubmit(employee),true);assert.equal(canSubmit(moderator),true);assert.equal(canSubmit(admin),false);assert.equal(canSubmit({...moderator,active:false}),false);});
test("delega: solo amministratore e delegato decidono sulle richieste pendenti altrui",()=>{let req={employeeId:"e",status:"pending"};assert.equal(canReview(employee),false);assert.equal(canDecide(moderator,req),true);assert.equal(canDecide(admin,req),true);assert.equal(canDecide(employee,req),false);assert.equal(canDecide(moderator,{...req,employeeId:"m"}),false);assert.equal(canDecide(moderator,{...req,status:"approved"}),false);assert.equal(canDecide({...moderator,active:false},req),false);});
