export const TYPES={ferie:"Ferie",giornaliero:"Permesso giornaliero",orario:"Permesso orario"};
export const STATUS={pending:"In attesa",approved:"Approvata",rejected:"Respinta"};
export const validDate=s=>{if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false; const d=new Date(s+"T00:00:00Z");return !isNaN(d)&&d.toISOString().slice(0,10)===s;};
export const validTime=s=>typeof s==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export function validate(data){if(!Object.hasOwn(TYPES,data.type))return "Seleziona la tipologia.";if(!validDate(data.startDate)||!validDate(data.endDate)||data.endDate<data.startDate)return "Controlla le date della richiesta.";if(data.type==="orario"&&(data.startDate!==data.endDate||!validTime(data.startTime)||!validTime(data.endTime)||data.endTime<=data.startTime))return "Inserisci un orario di fine successivo all’inizio.";if(data.type!=="orario"&&(data.startTime!==""||data.endTime!==""))return "L’orario è previsto solo per il permesso orario.";if(typeof data.note!=="string"||data.note.length>400)return "Le note non possono superare 400 caratteri.";return "";}
export function formatDate(s){if(!validDate(s))return "—";return new Intl.DateTimeFormat("it-IT",{day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(s+"T00:00:00Z"));}
export function period(r){return (r.startDate===r.endDate?formatDate(r.startDate):formatDate(r.startDate)+" – "+formatDate(r.endDate))+(r.type==="orario"?" · "+r.startTime+" – "+r.endTime:"");}
export const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Rome",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export function csvCell(v){let raw=String(v??"");if(/^[\s]*[=+@\-]/.test(raw)||/^[\t\r\n]/.test(raw))raw="'"+raw;return '"'+raw.replaceAll('"','""')+'"';}
export const activeOn=(r,d)=>r.status==="approved"&&r.startDate<=d&&r.endDate>=d;

// Delegation temporarily disabled. Legacy moderator accounts retain only employee access.
export function normalizeProfile(p,uid){if(!p||p.active!==true||typeof p.name!=="string"||!p.name.trim()||!["employee","admin","moderator"].includes(p.role))return null;return {uid,name:p.name,role:p.role==="admin"?"admin":"employee",active:true,code:typeof p.code==="string"?p.code:""};}
export const canSubmit=p=>p?.active===true&&p.role==="employee";
export const canDecide=(p,r)=>p?.active===true&&p.role==="admin"&&!!r&&r.status==="pending"&&r.employeeId!==p.uid;

// Technical addresses identify personnel accounts; they are not mailboxes.
export const PERSONNEL_LOGIN_DOMAIN = "tk-personale.invalid";
export function loginEmail(value){const s=String(value??"").trim();const m=/^TK[- ]?(\d{1,6})$/i.exec(s);if(m){const n=Number(m[1]);return n>0?"tk"+String(n).padStart(3,"0")+"@"+PERSONNEL_LOGIN_DOMAIN:"";}return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)?s:"";}

