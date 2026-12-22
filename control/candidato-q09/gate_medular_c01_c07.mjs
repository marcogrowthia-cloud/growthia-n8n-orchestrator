// Local binding of GrowthIA's seven control requirements to PRE_EXEC / PRE_DELIVERY.
// No exception allows an effect outside the guard.
import { evaluar, sha256, arrivalFields } from './gate_mc11_candidato_v2.mjs';
import { verify, createPublicKey, randomUUID } from 'node:crypto';
import { mkdirSync,openSync,closeSync,unlinkSync,readFileSync,writeFileSync,renameSync,fsyncSync } from 'node:fs';
import {join} from 'node:path';
import { receiptBytes } from './gate_mc11_candidato_v2.mjs';
const id=x=>typeof x==='string'?x.normalize('NFKC').trim().toLowerCase():'';
const good=x=>!!id(x)&&!/^(pendiente|desconocido|no verificado|n\/a|dummy|tbd)$/u.test(id(x));
const ts=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))?Date.parse(x):NaN;
const digest=(v,b)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)&&Buffer.isBuffer(b)&&sha256(b)===v;
export function huellaMetodo(f){return sha256(Buffer.from(JSON.stringify([id(f?.herramienta).replace(/\s+/gu,' '),id(f?.metodo).replace(/\s+/gu,' ')])));}
function actor(registry,identity){return Array.isArray(registry)?registry.filter(x=>id(x.id)===id(identity)):[]}
export function delegationFields(f){const c=f.controlMedular;return [f.id,f.proyecto,id(f.ejecutor),c.especialidad,c.delegacion.id,c.delegacion.fecha,c.delegacion.estado,c.delegacion.referencia];}
function verifiedDelegation(f,trust){
 const c=f?.controlMedular??{},d=c.delegacion,ks=actor(trust.ejecutores,f.ejecutor);
 if(ks.length!==1||id(d?.firmante)!==id(f.ejecutor)||!good(d?.id)||!good(d?.referencia)||d?.estado!=='ACEPTADA'||!(ts(d.fecha)<ts(f.gateArranque?.fecha))||!Array.isArray(ks[0].especialidades)||!ks[0].especialidades.includes(c.especialidad))return false;
 try{return verify(null,receiptBytes('HANDOFF',delegationFields(f)),ks[0].publicKey,Buffer.from(d.firma,'base64'))}catch{return false}
}
export function evaluarMedular(f,etapa,trust={},obs={}){
 const fase=etapa==='PRE_EXEC'?'arranque':etapa==='PRE_DELIVERY'?'cierre':null;
 if(!fase)return {estado:'NO-GO',faltan:['etapa no admitida']};
 if(!f||typeof f!=='object'||Array.isArray(f))return {estado:'NO-GO',faltan:['ficha inválida']};
 const r=evaluar(f,fase,trust,obs);
 const faltan=[...r.faltan];const c=f?.controlMedular??{};
 const add=(v,m)=>{if(!v)faltan.push(m)};
 // Veto operativo: only an independently registered Marco counterpart may sign GO.
 let vetoSeparado=false;
 try{
   const aa=actor(trust.autorizadores,f.gateArranque?.firmante), marco=actor(trust.coordinadores,'marco'), ee=actor(trust.ejecutores,f.ejecutor);
   const fp=x=>sha256(createPublicKey(x.publicKey).export({type:'spki',format:'der'}));
   vetoSeparado=aa.length===1&&marco.length===1&&ee.length===1&&id(aa[0].id)!==id(ee[0].id)&&fp(aa[0])!==fp(ee[0])&&aa[0].rol==='CONTRAPARTE_MARCO'&&id(aa[0].id)!=='marco'&&
    (id(aa[0].id)==='andres'||(id(aa[0].sustituyeA)==='andres'&&good(aa[0].evidenciaDesignacion)))&&fp(aa[0])!==fp(marco[0]);
 }catch{}
 add(vetoSeparado,'C05 veto previo: falta contraparte de Marco registrada, designada y de llave distinta');

 add(['SIMPLE','MEDIA','ALTA'].includes(c.complejidad)&&good(c.clasificacion)&&good(c.especialidad),'C01 clasificación, complejidad o especialidad ausente');
 const direct=c.modalidad==='DIRECTA_MARCO';
 add(c.modalidad==='DELEGADA'||direct,'C02 modalidad no declarada');
 if(!direct) add(verifiedDelegation(f,trust),'C02 delegación real/disponibilidad firmada por especialista no acreditada');
 else{
   add(id(f.ejecutor)==='marco'&&good(c.excepcionDirecta?.justificacion)&&good(c.excepcionDirecta?.alternativaDescartada),'C06 excepción directa de Marco sin justificación');
   let distinta=false;try{const a=actor(trust.autorizadores,f.gateArranque?.firmante),b=actor(trust.ejecutores,f.ejecutor);distinta=a.length===1&&b.length===1&&id(a[0].id)!==id(b[0].id)&&sha256(createPublicKey(a[0].publicKey).export({type:'spki',format:'der'}))!==sha256(createPublicKey(b[0].publicKey).export({type:'spki',format:'der'}));}catch{}
   add(distinta,'C06 excepción directa no puede autoautorizarse ni compartir llave');
 }
 const e=c.eficiencia??{};
 add(good(e.metodoId)&&good(e.comparacion)&&good(e.recursos)&&e.costoAdicional===0&&f.gastoAdicional===false&&good(e.justificacion)&&(
  (e.creditosEstado==='ESTIMADO'&&Number.isFinite(e.creditosEstimados)&&e.creditosEstimados>=0)||
  (e.creditosEstado==='NO_VISIBLE'&&good(e.controlAlternativo))
 ),'C03 método eficiente/créditos/costo no acreditados');
 add(digest(c.shaInstrucciones,obs.instrucciones)&&digest(c.shaRestricciones,obs.restricciones),'C04 instrucciones y restricciones congeladas no coinciden con bytes observados');
 // Require the planned review at PRE_EXEC, signed inside controlMedular.
 const plan=c.revisionPlanificada??{};
 let separada=false;
 try {
  const rr=actor(trust.revisores,plan.revisor),ee=actor(trust.ejecutores,f.ejecutor),aa=actor(trust.autorizadores,f.gateArranque?.firmante),mm=actor(trust.coordinadores,'marco');
  const fp=x=>sha256(createPublicKey(x.publicKey).export({type:'spki',format:'der'}));
  separada=rr.length===1&&ee.length===1&&aa.length===1&&mm.length===1&&id(rr[0].id)!==id(mm[0].id)&&fp(rr[0])!==fp(mm[0])&&id(rr[0].id)!==id(ee[0].id)&&id(rr[0].id)!==id(aa[0].id)&&fp(rr[0])!==fp(ee[0])&&fp(rr[0])!==fp(aa[0]);
 }catch{}
 add(good(plan.revisor)&&good(plan.alcance)&&separada,'C05 plan de revisión separada previo ausente, identidad no registrada o llave compartida');
 if(etapa==='PRE_DELIVERY')add(r.estado==='GO'&&id(f.revisor)===id(plan.revisor)&&id(f.revisor)!==id(f.ejecutor),'C05 revisión previa separada no coincide con plan firmado o no acreditada por Gate');
 const h=Array.isArray(trust.historialMetodos)?trust.historialMetodos.filter(x=>x.idEncargo===f?.id):[];
 const actual=h.filter(x=>x.metodoId===e.metodoId);
 const huella=huellaMetodo(f);
 add(actual.length===1&&actual[0].huella===huella&&Number.isInteger(actual[0].fallosConsecutivos)&&actual[0].fallosConsecutivos>=0&&actual[0].fallosConsecutivos<2&&actual[0].fallosConsecutivos===f.erroresRepetidos&&actual[0].estado==='HABILITADO','C07 historial externo ausente, incoherente o método detenido');
 const otros=h.filter(x=>x.metodoId!==e.metodoId&&x.fallosConsecutivos>=2);
 if(otros.length)add(otros.every(x=>typeof x.huella==='string'&&/^[a-f0-9]{64}$/.test(x.huella)&&x.huella!==huella)&&c.alternativaDe?.length===1&&otros.some(x=>x.metodoId===c.alternativaDe[0]&&x.estado==='DETENIDO')&&good(c.justificacionAlternativa),'C07 alternativa ante reincidencia no vinculada al método detenido');
 return {estado:faltan.length?'NO-GO':'GO',etapa,faltan,capacidad:'local; confianza e historial deben provenir de registros externos controlados, no de la ficha; no intercepta Work'};
}
// A caller-controlled, private directory must be durable across invocations.
// Exclusive lock + write-ahead consumption ensures crash/replay is fail-closed, not auto-retry.
// The local lock is intentionally never recovered automatically if a process crashes.
export async function ejecutarMedular(f,etapa,trust,obs,accion,ledgerDir){
 const r=evaluarMedular(f,etapa,trust,obs);
 if(r.estado!=='GO'||typeof accion!=='function')return {...r,estado:'NO-GO',ejecutado:false};
 if(typeof ledgerDir!=='string'||!ledgerDir)return {...r,estado:'NO-GO',ejecutado:false,faltan:['ledger de autorización obligatorio']};
 const key=sha256(Buffer.from(id(f.idAutorizacion)));
 const binding=sha256(Buffer.from(JSON.stringify([arrivalFields(f),f.gateArranque?.id,f.gateArranque?.firma])));
 const record=join(ledgerDir,key+'.json'),lock=join(ledgerDir,key+'.lock');
 let fd,invocado=false,transiciones=[];
 const reject=reason=>({...r,estado:'NO-GO',ejecutado:false,faltan:[reason]});
 const save=value=>{
   transiciones.push({estado:value.estado,etapa,fechaObservada:new Date().toISOString(),contraparte:id(f.gateArranque?.firmante),ejecutor:id(f.ejecutor),revisorPlanificado:id(f.controlMedular?.revisionPlanificada?.revisor),revisorCierre:etapa==='PRE_DELIVERY'?id(f.revisor):null});
   const tmp=join(ledgerDir,key+'.'+randomUUID()+'.tmp');
   const out=openSync(tmp,'wx',0o600);
   try{writeFileSync(out,JSON.stringify({...value,transiciones}));fsyncSync(out)}finally{closeSync(out)}
   renameSync(tmp,record);
   const dir=openSync(ledgerDir,'r');try{fsyncSync(dir)}finally{closeSync(dir)}
 };
 try {
   mkdirSync(ledgerDir,{recursive:true,mode:0o700});
   fd=openSync(lock,'wx',0o600);
   let prior;
   try{prior=JSON.parse(readFileSync(record,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
   if(prior){if(!Array.isArray(prior.transiciones))return reject('ledger: historial de transiciones ausente; conciliar');transiciones=prior.transiciones;}
   if(etapa==='PRE_EXEC'&&prior)return reject('ledger: autorización consumida o ejecución previa no conciliada');
   if(etapa==='PRE_DELIVERY'&&(!prior||prior.binding!==binding||prior.estado!=='EXEC_COMPLETED'))return reject('ledger: PRE_EXEC completado/exacto ausente o entrega consumida');
   save({id:f.id,binding,estado:etapa==='PRE_EXEC'?'EXEC_STARTED':'DELIVERY_STARTED'});
   // Adapter is trusted: give validated copies (not a confinement sandbox).
   const verified=Object.freeze(Object.fromEntries(['referencia','instrucciones','restricciones','artefacto'].filter(k=>Buffer.isBuffer(obs[k])).map(k=>{const bytes=Buffer.from(obs[k]);return [k,()=>Buffer.from(bytes)]}))); 
   let resultado;
   try{invocado=true;resultado=await accion(verified)}catch(error){save({id:f.id,binding,estado:'EFFECT_FAILED'});return {...r,estado:'NO-GO',ejecutado:true,faltan:['acción falló; no reintentar sin conciliación y alternativa autorizada'],error:String(error.message||error)}}
   save({id:f.id,binding,estado:etapa==='PRE_EXEC'?'EXEC_COMPLETED':'DELIVERY_COMPLETED'});
   return {...r,ejecutado:true,resultado};
 } catch(error) {
   return {...reject('ledger: conflicto o estado incierto; bloquear y conciliar antes de reintentar'),ejecutado:invocado,resultadoIncierto:invocado};
 } finally {
   if(fd!==undefined){try{closeSync(fd);unlinkSync(lock)}catch{}}
 }
}
