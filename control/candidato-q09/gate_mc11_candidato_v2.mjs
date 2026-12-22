#!/usr/bin/env node
// Q09: candidate in isolation. Signatures require a separately governed key registry.
// Does not claim platform enforcement, authenticity of external records or human independence.
import { evaluar as original } from './gate_original.mjs';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const clean = value => typeof value === 'string' ? value.normalize('NFKC').trim() : '';
const has = x => !!clean(x) && !/^(pendiente|no verificado|desconocido|sin evidencia|n\/a|tbd|null|undefined|fixture|dummy|test)$/iu.test(clean(x));
const ident = x => has(x) ? clean(x).toLowerCase() : '';
const digest = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const timing = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(x) && Number.isFinite(Date.parse(x)) ? Date.parse(x) : NaN;
const canonicalTime = x => Number.isFinite(timing(x)) && new Date(timing(x)).toISOString() === (x.length===20 ? x.replace('Z','.000Z') : x);
const keyHash = key => sha256(createPublicKey(key).export({type:'spki',format:'der'}));

// Only these exact fields are signed. Domain separation prevents cross-stage replay.
export function receiptBytes(kind, fields) {
  return Buffer.from(JSON.stringify([kind, ...fields]), 'utf8');
}
function keys(trust, role, id) {
  const a = trust?.[role];
  if(!Array.isArray(a)) return [];
  return a.filter(k => ident(k?.id) && ident(k.id) === ident(id) && has(k.publicKey));
}
function signed(trust, role, receipt, kind, expected) {
  if(!receipt || !ident(receipt.firmante) || !has(receipt.firma)) return null;
  const entries = keys(trust,role,receipt.firmante);
  if(entries.length!==1) return null;
  try {
    const key = entries[0].publicKey;
    if(!verify(null,receiptBytes(kind,expected),key,Buffer.from(receipt.firma,'base64'))) return null;
    return {id:ident(receipt.firmante), keyHash:keyHash(key)};
  } catch { return null; }
}
function separate(a,b) { return a && b && a.id!==b.id && a.keyHash!==b.keyHash; }
function arrayDigest(parts){ return sha256(Buffer.from(JSON.stringify(parts))); }
function baseBound(f) {
  // Bind the whole original arrival Gate fields and crucial new controls.
  return arrayDigest(['id','fecha','proyecto','objetivo','destinatario','fuentes','inventario','alternativas','herramienta','modelo','metodo','costo','criterios','responsable','evidenciaDisponibilidad','skillPertinente','skillLeida','skillReferencia','activacionRequerida','activacionConfirmada','evidenciaActivacion','recursoCriticoDisponible','gastoAdicional','gastoAutorizado','evidenciaAutorizacion','conformidadMarco','revisionAprobada','idAutorizacion','ejecutor','referenciaConforme','erroresRepetidos','controlMedular'].map(k=>[k,f[k]??null]));
}
export function arrivalFields(f){ return [f.id, f.proyecto, f.idAutorizacion, ident(f.ejecutor), baseBound(f), f.gateArranque?.fecha]; }
function closureBound(f) {
  return arrayDigest(['evidenciaEjecucion','resultadoPruebas','resultadoAceptacion','estadoYRegistro','limitesYDesviaciones','criteriosCumplidos','evidenciaUsoSkill','revisionVisualAplica','revisionVisualCompleta','evidenciaRevisionVisual','auditoriaIndependienteAplica','auditoriaIndependienteConforme','evidenciaIndependencia','revisionEjecutada','idEvidencia','shaArtefacto','inicioEjecucion','finEjecucion','fechaEntrega','readback','fechaReadback'].map(k=>[k,f[k]??null]));
}
function arrivalReceiptDigest(f){return arrayDigest([arrivalFields(f),f.gateArranque?.id,f.gateArranque?.resultado,f.gateArranque?.firmante,f.gateArranque?.firma]);}
export function executionFields(f) { return [f.id,f.proyecto,arrivalReceiptDigest(f),f.idEvidencia,f.shaArtefacto,f.revisionEjecutada,f.inicioEjecucion,f.finEjecucion,ident(f.ejecutor),f.ejecucion?.id]; }
export function acceptanceFields(f) { return [f.ejecucion?.firma,f.id,f.proyecto,arrivalReceiptDigest(f), f.idEvidencia, f.shaArtefacto, ident(f.revisor), f.aceptacion?.fecha, f.aceptacion?.resultado,closureBound(f)]; }

export function evaluar(f, fase='arranque', trust={}, observed={}) {
  const b = original(f,fase);
  if(b.estado!=='GO') return {...b,capacidad:'aislado; no intercepta plataforma'};
  const faltan = [];
  const add = (test,reason) => { if(!test) faltan.push(reason); };
  add(ident(f.ejecutor), 'ejecutor: identidad no válida');
  add(has(f.idAutorizacion),'id de autorización ausente/placeholder');
  add(digest(f.revisionAprobada),'revisión aprobada: SHA-256 obligatorio');
  add(Buffer.isBuffer(observed.referencia) && sha256(observed.referencia)===f.revisionAprobada,'referencia observada no coincide con SHA aprobado');
  add(f.referenciaConforme===true,'referencia no conforme');
  add(Number.isInteger(f.erroresRepetidos)&&f.erroresRepetidos>=0&&f.erroresRepetidos<2,'reintento repetido: detener método');
  const gate = f.gateArranque;
  add(gate?.resultado==='GO'&&has(gate?.id) && canonicalTime(gate?.fecha),'Gate de Arranque sin comprobante válido');
  const approver = signed(trust,'autorizadores',gate,'ARRANQUE',[...arrivalFields(f),gate?.id,gate?.resultado]);
  add(approver,'Gate de Arranque: firma/verificación con llave autorizadora externa ausente o inválida');
  const executors = keys(trust,'ejecutores',f.ejecutor);
  add(executors.length===1,'ejecutor sin registro de identidad único');
  let executor;
  try { if(executors.length===1) executor={id:ident(executors[0].id),keyHash:keyHash(executors[0].publicKey)}; } catch {}
  add(executor,'llave de ejecutor inválida');
  if(fase==='cierre'){
    add(digest(f.revisionEjecutada)&&f.revisionEjecutada===f.revisionAprobada,'revisión ejecutada distinta');
    add(has(f.idEvidencia),'id evidencia ausente/placeholder');
    add(has(f.ejecucion?.id) && ident(f.ejecucion?.firmante)===ident(f.ejecutor) && signed(trust,'ejecutores',f.ejecucion,'EJECUCION',executionFields(f)),'ejecución: firma del ejecutor ausente o inválida');
    add(digest(f.shaArtefacto) && Buffer.isBuffer(observed.artefacto) && sha256(observed.artefacto)===f.shaArtefacto,'artefacto observado no coincide con aceptación');
    add(ident(f.revisor) && ident(f.revisor)!==ident(f.ejecutor),'revisor no válido o autocertificación');
    add(f.readback===true,'readback ausente');
    const timestamps=[gate?.fecha,f.inicioEjecucion,f.finEjecucion,f.aceptacion?.fecha,f.fechaReadback,f.fechaEntrega];
    add(timestamps.every(canonicalTime)&&timestamps.slice(1).every((x,i)=>timing(x)>=timing(timestamps[i]))&&timing(gate?.fecha)<timing(f.inicioEjecucion)&&timing(f.aceptacion?.fecha)<timing(f.fechaEntrega),'secuencia de tiempo inválida; exigir Gate previo y aceptación previa a entrega');
    add(f.aceptacion?.resultado==='ACEPTADO' && has(f.aceptacion?.id),'aceptación no conforme/ausente');
    add(ident(f.aceptacion?.firmante)===ident(f.revisor),'firmante diferente al revisor');
    const reviewer = signed(trust,'revisores',f.aceptacion,'ACEPTACION',[...acceptanceFields(f),f.aceptacion?.id]);
    add(reviewer,'aceptación: firma/verificación con llave revisora externa ausente o inválida');
    add(separate(executor,reviewer),'revisor y ejecutor comparten identidad/llave o no acreditados');
    // No one may turn a successful test into a human-independent audit solely via a flag.
    if(f.auditoriaIndependienteAplica===true) add(approver && reviewer && separate(approver,reviewer),'revisión independiente: separación de autorizador y revisor no acreditada');
  }
  return {estado:faltan.length?'NO-GO':'GO',fase,faltan,capacidad:'candidato local; valida firmas contra registro externo suministrado, SHA-256 de bytes observados, identidad declarada y cronología. No prueba control global, custodia real de llaves, independencia humana o que la fecha declarada sea verdadera.'};
}

// A real fail-closed control for a call site that explicitly uses it.
export async function ejecutarSiGO(f,fase,trust,observed,accion){
  if(typeof accion!=='function') return {estado:'NO-GO',faltan:['acción local inválida'],ejecutado:false};
  const decision=evaluar(f,fase,trust,observed);
  if(decision.estado!=='GO') return {...decision,ejecutado:false};
  // Do not catch/retry implicitly or report success if the callback fails.
  const resultado=await accion();
  return {...decision,ejecutado:true,resultado};
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try {
    const [,,ficha,fase,rutaConfianza,rutaReferencia,rutaArtefacto] = process.argv;
    const load=p=>JSON.parse(readFileSync(p,'utf8'));
    const r=evaluar(load(ficha),fase,load(rutaConfianza),{referencia:readFileSync(rutaReferencia),artefacto:rutaArtefacto?readFileSync(rutaArtefacto):undefined});
    console.log(JSON.stringify(r,null,2));process.exitCode=r.estado==='GO'?0:2;
  }catch(e){console.error(JSON.stringify({estado:'NO-GO',error:e.message}));process.exitCode=2;}
}
