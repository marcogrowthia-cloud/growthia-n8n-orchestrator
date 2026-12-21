#!/usr/bin/env node
// GrowthIA — GIA-INC-20261203-01. Standalone control; no network, dependencies or credentials.
// node growthia_gate.mjs ficha.json [arranque|cierre]
// node growthia_gate.mjs --self-test
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const campos = ['id','fecha','proyecto','objetivo','destinatario','fuentes','inventario','alternativas','herramienta','modelo','metodo','costo','criterios','responsable','evidenciaDisponibilidad'];
const flags = ['skillPertinente','activacionRequerida','recursoCriticoDisponible','gastoAdicional','conformidadMarco'];
const hasText = x => typeof x === 'string' && x.trim().length>0 && !/^(pendiente|no verificado|desconocido|n\/a|tbd)$/i.test(x.trim());
export function evaluar(f, fase='arranque') {
  const faltan=[];
  if(!f || typeof f!=='object'||Array.isArray(f)) return {estado:'NO-GO',faltan:['Ficha inválida']};
  for(const k of campos) if(!hasText(f[k])) faltan.push(k);
  for(const k of flags) if(typeof f[k]!=='boolean') faltan.push(`${k}: declarar true/false`);
  if(f.skillPertinente===true && (f.skillLeida!==true || !hasText(f.skillReferencia))) faltan.push('skill: lectura y referencia');
  if(f.activacionRequerida===true && (f.activacionConfirmada!==true || !hasText(f.evidenciaActivacion))) faltan.push('activación explícita: evidencia');
  if(f.recursoCriticoDisponible!==true) faltan.push('recurso crítico no disponible');
  if(f.gastoAdicional===true && (f.gastoAutorizado!==true || !hasText(f.evidenciaAutorizacion))) faltan.push('gasto no autorizado o sin evidencia');
  if(f.conformidadMarco!==true) faltan.push('validación de Marco pendiente');
  if(fase==='cierre'){
    for(const k of ['evidenciaEjecucion','resultadoPruebas','resultadoAceptacion','estadoYRegistro','limitesYDesviaciones']) if(!hasText(f[k])) faltan.push(k);
    for(const k of ['criteriosCumplidos','revisionVisualAplica','auditoriaIndependienteAplica']) if(typeof f[k]!=='boolean') faltan.push(`${k}: declarar true/false`);
    if(f.criteriosCumplidos!==true) faltan.push('criterios no satisfechos');
    if(f.skillPertinente===true && !hasText(f.evidenciaUsoSkill)) faltan.push('uso efectivo de skill: evidencia');
    if(f.revisionVisualAplica===true && (f.revisionVisualCompleta!==true || !hasText(f.evidenciaRevisionVisual))) faltan.push('revisión de render incompleta');
    if(f.auditoriaIndependienteAplica===true && (f.auditoriaIndependienteConforme!==true || !hasText(f.evidenciaIndependencia))) faltan.push('dictamen independiente pendiente');
  } else if(fase!=='arranque') faltan.push('fase inválida');
  return {estado:faltan.length?'NO-GO':'GO',fase,faltan,advertencia:'Valida campos y estados declarados, no autenticidad de las evidencias; requiere contraste de fuentes. No intercepta ChatGPT.'};
}
function selfTest(){
  const b=Object.fromEntries(campos.map(k=>[k,`Fuente sintética de prueba: ${k}`]));
  Object.assign(b,{skillPertinente:true,skillLeida:true,skillReferencia:'Skill de prueba',activacionRequerida:false,recursoCriticoDisponible:true,gastoAdicional:false,conformidadMarco:true,evidenciaEjecucion:'artefacto ficticio',resultadoPruebas:'pruebas sintéticas',resultadoAceptacion:'criterios sintéticos',estadoYRegistro:'registro ficticio',limitesYDesviaciones:'Sin desviaciones en la fixture',criteriosCumplidos:true,evidenciaUsoSkill:'traza ficticia',revisionVisualAplica:true,revisionVisualCompleta:true,evidenciaRevisionVisual:'render ficticio',auditoriaIndependienteAplica:true,auditoriaIndependienteConforme:true,evidenciaIndependencia:'dictamen ficticio'});
  const casos=[
   ['Ficha completa',{},'arranque','GO'],['Inventario omitido',{inventario:''},'arranque','NO-GO'],['Fuente omitida',{fuentes:''},'arranque','NO-GO'],['Costo desconocido',{costo:'NO VERIFICADO'},'arranque','NO-GO'],['Skill sin lectura',{skillLeida:false},'arranque','NO-GO'],['Skill sin referencia',{skillReferencia:''},'arranque','NO-GO'],['Skill sin declarar',{skillPertinente:undefined},'arranque','NO-GO'],['Activación sin confirmar',{activacionRequerida:true},'arranque','NO-GO'],['Activación con evidencia',{activacionRequerida:true,activacionConfirmada:true,evidenciaActivacion:'prueba'},'arranque','GO'],['Falta recurso',{recursoCriticoDisponible:false},'arranque','NO-GO'],['Gasto sin autorización',{gastoAdicional:true},'arranque','NO-GO'],['Gasto con autorización',{gastoAdicional:true,gastoAutorizado:true,evidenciaAutorizacion:'aprobación ficticia'},'arranque','GO'],['Falta conformidad',{conformidadMarco:false},'arranque','NO-GO'],['Falta criterio',{criterios:''},'arranque','NO-GO'],['Cierre completo',{},'cierre','GO'],['Sin evidencia de uso',{evidenciaUsoSkill:''},'cierre','NO-GO'],['Sin pruebas',{resultadoPruebas:''},'cierre','NO-GO'],['Criterio fallido',{criteriosCumplidos:false},'cierre','NO-GO'],['Sin render',{revisionVisualCompleta:false},'cierre','NO-GO'],['Autorrevisión',{auditoriaIndependienteConforme:false},'cierre','NO-GO'],['Independencia no declarada',{auditoriaIndependienteAplica:undefined},'cierre','NO-GO'],['Sin registro',{estadoYRegistro:''},'cierre','NO-GO']
  ];
  const results=casos.map(([nombre,cambio,fase,esperado])=>{const r=evaluar({...b,...cambio},fase);assert.equal(r.estado,esperado,nombre);return {nombre,fase,esperado,obtenido:r.estado,resultado:'PASS'}});
  return {tipo:'pruebas sintéticas; no certificación de casos reales',total:results.length,pass:results.length,results};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{if(process.argv[2]==='--self-test'){console.log(JSON.stringify(selfTest(),null,2));}else{const f=JSON.parse(readFileSync(process.argv[2],'utf8'));const r=evaluar(f,process.argv[3]||'arranque');console.log(JSON.stringify(r,null,2));process.exitCode=r.estado==='GO'?0:2;}}catch(e){console.error(e.message);process.exitCode=2;}
}
