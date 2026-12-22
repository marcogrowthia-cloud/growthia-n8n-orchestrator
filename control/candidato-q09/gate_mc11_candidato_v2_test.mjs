import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync,existsSync,readFileSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {evaluar,sha256,receiptBytes,arrivalFields,executionFields,acceptanceFields,ejecutarSiGO} from './gate_mc11_candidato_v2.mjs';
import {evaluarMedular,ejecutarMedular,delegationFields,huellaMetodo} from './gate_medular_c01_c07.mjs';
import {evaluar as old} from './gate_refuerzo_anterior.mjs';
const ref = Buffer.from('Referencia sintética V1; no es caso real');
const art = Buffer.from('Artefacto sintético; no es caso real');
const keys = Object.fromEntries(['marco','joel','andres','revisor'].map(r=>[r,generateKeyPairSync('ed25519')]));
const key = r => keys[r].publicKey.export({type:'spki',format:'pem'});
const trust={autorizadores:[{id:'marco',publicKey:key('marco')}],ejecutores:[{id:'joel',publicKey:key('joel')}],revisores:[{id:'andres',publicKey:key('andres')}]};
const base=Object.fromEntries('id fecha proyecto objetivo destinatario fuentes inventario alternativas herramienta modelo metodo costo criterios responsable evidenciaDisponibilidad evidenciaEjecucion resultadoPruebas resultadoAceptacion estadoYRegistro limitesYDesviaciones'.split(' ').map(k=>[k,'dato sintético '+k]));
Object.assign(base,{skillPertinente:false,activacionRequerida:false,recursoCriticoDisponible:true,gastoAdicional:false,conformidadMarco:true,criteriosCumplidos:true,revisionVisualAplica:false,auditoriaIndependienteAplica:false,revisionAprobada:sha256(ref),revisionEjecutada:sha256(ref),idAutorizacion:'AUT-SINT-01',idEvidencia:'EVID-SINT-1',ejecutor:'joel',revisor:'andres',referenciaConforme:true,erroresRepetidos:0,readback:true,shaArtefacto:sha256(art),inicioEjecucion:'2026-12-20T12:01:00Z',finEjecucion:'2026-12-20T12:02:00Z',fechaReadback:'2026-12-20T12:04:00Z',fechaEntrega:'2026-12-20T12:05:00Z',gateArranque:{id:'GATE-SINT-1',resultado:'GO',fecha:'2026-12-20T12:00:00Z',firmante:'marco'},aceptacion:{id:'ACEPT-SINT-1',resultado:'ACEPTADO',fecha:'2026-12-20T12:03:00Z',firmante:'andres'},ejecucion:{id:'EJEC-SINT-1',firmante:'joel'}});
function reseal(f){f.gateArranque.firma=sign(null,receiptBytes('ARRANQUE',[...arrivalFields(f),f.gateArranque.id,f.gateArranque.resultado]),keys[f.gateArranque.firmante]?.privateKey??keys.marco.privateKey).toString('base64');f.ejecucion.firma=sign(null,receiptBytes('EJECUCION',executionFields(f)),keys.joel.privateKey).toString('base64');f.aceptacion.firma=sign(null,receiptBytes('ACEPTACION',[...acceptanceFields(f),f.aceptacion.id]),keys[f.aceptacion.firmante]?.privateKey??keys.andres.privateKey).toString('base64');return f;}
reseal(base);
const tests=[];
function test(name,expected,mutate=()=>{},opts={}){
 const f=structuredClone(base),t=structuredClone(trust),obs={referencia:ref,artefacto:art};mutate(f,t,obs);
 if(opts.reseal)reseal(f);
 const fase=opts.fase??'cierre';const r=evaluar(f,fase,t,obs);assert.equal(r.estado,expected,name+': '+JSON.stringify(r.faltan));
 if(opts.reason)assert(r.faltan?.some(x=>x.includes(opts.reason)),name+' motivo incorrecto '+JSON.stringify(r.faltan));
 let previo=old(f,fase).estado;
 tests.push({id:name,fase,esperado:expected,obtenido:r.estado,motivos:r.faltan,refuerzoAnterior:previo});
}
test('P01 arranque válido sin evidencia futura','GO',(f)=>{for(const k of ['revisionEjecutada','idEvidencia','ejecucion','aceptacion','revisor','shaArtefacto','readback','inicioEjecucion','finEjecucion','fechaEntrega','fechaReadback'])delete f[k]}, {fase:'arranque'});
test('P02 cierre válido con firma, bytes y fechas','GO');
test('N01 Gate omitido','NO-GO',f=>delete f.gateArranque,{reason:'Gate de Arranque'});
test('N02 referencia bytes alterados','NO-GO',(f,t,o)=>o.referencia=Buffer.from('alterada'),{reason:'referencia observada'});
test('N03 reintento repetido','NO-GO',f=>f.erroresRepetidos=2,{reseal:true,reason:'detener método'});
test('N04 cierre sin evidencia','NO-GO',f=>f.idEvidencia='',{reason:'id evidencia'});
test('N05 revisor blanco','NO-GO',f=>f.revisor='  ',{reason:'revisor no válido'});
test('N06 revisor objeto','NO-GO',f=>f.revisor={id:'andres'},{reason:'revisor no válido'});
test('N07 identidad variante/case','NO-GO',f=>f.revisor=' JOEL ',{reason:'autocertificación'});
test('N08 revisor placeholder','NO-GO',f=>f.revisor='pendiente',{reason:'revisor no válido'});
test('N09 aceptación posterior a entrega','NO-GO',f=>f.aceptacion.fecha='2026-12-20T12:06:00Z',{reseal:true,reason:'secuencia de tiempo'});
test('N10 aceptación no conforme','NO-GO',f=>f.aceptacion.resultado='RECHAZADO',{reseal:true,reason:'aceptación no conforme'});
test('N11 aceptación firma inexistente','NO-GO',f=>delete f.aceptacion.firma,{reason:'aceptación: firma'});
test('N12 readback omitido','NO-GO',f=>f.readback=false,{reseal:true,reason:'readback ausente'});
test('N13 evidencia artefacto bytes cambiados','NO-GO',(f,t,o)=>o.artefacto=Buffer.from('otra'),{reason:'artefacto observado'});
test('N14 autorización distinta tras firma','NO-GO',f=>f.idAutorizacion='AUT-OTRA',{reason:'Gate de Arranque: firma'});
test('N15 método alterado tras firma','NO-GO',f=>f.metodo='método alterado',{reason:'Gate de Arranque: firma'});
test('N16 ejecutor sin firma','NO-GO',f=>delete f.ejecucion.firma,{reason:'ejecución: firma'});
test('N17 cierre sin registro de confianza','NO-GO',(f,t)=>delete t.revisores,{reason:'aceptación: firma'});
test('N18 fecha inventada/inválida','NO-GO',f=>f.aceptacion.fecha='2026-02-30T12:03:00Z',{reseal:true,reason:'secuencia de tiempo'});
test('N19 Gate cronológicamente posterior al inicio','NO-GO',f=>f.gateArranque.fecha='2026-12-20T12:02:00Z',{reseal:true,reason:'secuencia de tiempo'});
test('N20 revisor alias con llave del ejecutor','NO-GO',(f,t)=>{t.revisores=[{id:'andres',publicKey:key('joel')}];f.aceptacion.firma=sign(null,receiptBytes('ACEPTACION',[...acceptanceFields(f),f.aceptacion.id]),keys.joel.privateKey).toString('base64')},{reason:'comparten identidad/llave'});
test('N21 readback anterior a aceptación','NO-GO',f=>f.fechaReadback='2026-12-20T12:02:30Z',{reseal:true,reason:'secuencia de tiempo'});
test('N22 referencia ejecutada alterada','NO-GO',f=>f.revisionEjecutada='a'.repeat(64),{reseal:true,reason:'revisión ejecutada distinta'});
test('N23 resultado pruebas modificado después de aceptación','NO-GO',f=>f.resultadoPruebas='otros resultados',{reason:'aceptación: firma'});
test('N24 autorización placeholder','NO-GO',f=>f.idAutorizacion='pendiente',{reseal:true,reason:'id de autorización'});
// Exercise the actual standalone process and its refusal exit code.
const d=mkdtempSync(join(tmpdir(),'gate-mc11-'));
try{
  const ff=join(d,'ficha.json'),tt=join(d,'trust.json'),rr=join(d,'ref'),aa=join(d,'art'),script=fileURLToPath(new URL('./gate_mc11_candidato_v2.mjs',import.meta.url));
  writeFileSync(ff,JSON.stringify(base));writeFileSync(tt,JSON.stringify(trust));writeFileSync(rr,ref);writeFileSync(aa,art);
  let run=spawnSync(process.execPath,[script,ff,'cierre',tt,rr,aa],{encoding:'utf8'});
  assert.equal(run.status,0,run.stdout+run.stderr);tests.push({id:'CLI01 cierre verdadero',esperado:'salida 0',obtenido:'salida '+run.status});
  writeFileSync(aa,'alterado');
  run=spawnSync(process.execPath,[script,ff,'cierre',tt,rr,aa],{encoding:'utf8'});
  assert.equal(run.status,2,run.stdout+run.stderr);assert.equal(JSON.parse(run.stdout).estado,'NO-GO');tests.push({id:'CLI02 artefacto alterado',esperado:'salida 2',obtenido:'salida '+run.status});
}finally{rmSync(d,{recursive:true,force:true});}
// Real local side-effect barrier with a harmless temporary sentinel, no external systems.
const sandbox=mkdtempSync(join(tmpdir(),'gate-guard-'));
try {
  const sentinel=join(sandbox,'effect.txt'),action=()=>{writeFileSync(sentinel,'confirmed');return readFileSync(sentinel,'utf8')};
  for(const [id,mutate] of [
    ['GUARD01 gate omitido',f=>delete f.gateArranque],
    ['GUARD02 referencia alterada',(f,o)=>o.referencia=Buffer.from('alterada')],
    ['GUARD03 segundo error repetido',f=>{f.erroresRepetidos=2;reseal(f)}],
    ['GUARD04 cierre sin evidencia',f=>delete f.idEvidencia],
  ]){
    const f=structuredClone(base),obs={referencia:ref,artefacto:art};mutate(f,obs);
    const r=await ejecutarSiGO(f,'cierre',trust,obs,action);
    assert.equal(r.ejecutado,false,id);assert.equal(existsSync(sentinel),false,id);
    tests.push({id,esperado:'NO-GO y sin efecto',obtenido:'NO-GO y sin efecto',motivos:r.faltan});
  }
  const r=await ejecutarSiGO(base,'cierre',trust,{referencia:ref,artefacto:art},action);
  assert.equal(r.ejecutado,true);assert.equal(r.resultado,'confirmed');assert.equal(readFileSync(sentinel,'utf8'),'confirmed');
  tests.push({id:'GUARD05 cierre aceptado',esperado:'GO y efecto leído',obtenido:'GO y efecto leído'});
}finally{rmSync(sandbox,{recursive:true,force:true});}

const instru=Buffer.from('Instrucciones congeladas de prueba'), restr=Buffer.from('Restricciones sintéticas');
const mbase=structuredClone(base),mtrust=structuredClone(trust);
mtrust.ejecutores[0].especialidades=['tecnologia'];
mtrust.coordinadores=[{id:'marco',publicKey:key('marco')}];
mtrust.autorizadores=[{id:'andres',publicKey:key('andres'),rol:'CONTRAPARTE_MARCO'}];
mtrust.revisores=[{id:'revisor',publicKey:key('revisor')}];
mbase.gateArranque.firmante='andres';mbase.revisor='revisor';mbase.aceptacion.firmante='revisor';
mtrust.historialMetodos=[{idEncargo:mbase.id,metodoId:'M-CAND-01',huella:huellaMetodo(mbase),fallosConsecutivos:0,estado:'HABILITADO'}];
mbase.controlMedular={complejidad:'ALTA',clasificacion:'correccion operativa',especialidad:'tecnologia',modalidad:'DELEGADA',revisionPlanificada:{revisor:'revisor',alcance:'aceptación técnica de todos los criterios'},delegacion:{id:'HANDOFF-SINT-1',fecha:'2026-12-20T11:59:00Z',estado:'ACEPTADA',referencia:'evidencia sintética de recepción',firmante:'joel'},eficiencia:{metodoId:'M-CAND-01',comparacion:'batch versus repetición',recursos:'Node.js local',costoAdicional:0,justificacion:'determinista',creditosEstado:'NO_VISIBLE',controlAlternativo:'lote sin llamadas de modelo'},shaInstrucciones:sha256(instru),shaRestricciones:sha256(restr)};
function sealM(f){f.controlMedular.delegacion.firma=sign(null,receiptBytes('HANDOFF',delegationFields(f)),keys.joel.privateKey).toString('base64');reseal(f)}
sealM(mbase);
const mdir=mkdtempSync(join(tmpdir(),'medular-'));
try{
 const marker=join(mdir,'effect.txt'),effect=()=>{writeFileSync(marker,'efecto medular');return readFileSync(marker,'utf8')};
 async function checkM(name,mut,etapa,expected,reason){
  if(existsSync(marker))rmSync(marker);
  const f=structuredClone(mbase),t=structuredClone(mtrust),obs={referencia:ref,artefacto:art,instrucciones:instru,restricciones:restr};
  mut(f,t,obs);const ledger=mkdtempSync(join(mdir,'ledger-'));
  if(etapa==='PRE_DELIVERY')await ejecutarMedular(f,'PRE_EXEC',t,obs,()=> 'pre ejecución sintética',ledger);
  const r=await ejecutarMedular(f,etapa,t,obs,effect,ledger);
  assert.equal(r.estado,expected,name+' '+JSON.stringify(r.faltan));
  assert.equal(existsSync(marker),expected==='GO',name);
  if(reason)assert(r.faltan.some(x=>x.includes(reason)),name+': '+JSON.stringify(r.faltan));
  tests.push({id:name,etapa,esperado:expected,obtenido:r.estado,efecto:existsSync(marker),motivos:r.faltan});
 }
 await checkM('MED01 C01 sin clasificación',f=>{delete f.controlMedular.clasificacion;sealM(f)},'PRE_EXEC','NO-GO','C01');
 await checkM('MED02 C02 delegación no firmada',f=>{delete f.controlMedular.delegacion.firma;reseal(f)},'PRE_EXEC','NO-GO','C02');
 await checkM('MED03 C03 eficiencia y costo no conformes',f=>{f.controlMedular.eficiencia.costoAdicional=1;sealM(f)},'PRE_EXEC','NO-GO','C03');
 await checkM('MED04 C04 instrucciones alteradas',(f,t,o)=>o.instrucciones=Buffer.from('otras'),'PRE_EXEC','NO-GO','C04');
 await checkM('MED05 C05 revisor omitido',f=>{delete f.revisor;reseal(f)},'PRE_DELIVERY','NO-GO','C05');
 await checkM('MED06 C06 excepción sin justificación',f=>{f.controlMedular.modalidad='DIRECTA_MARCO';reseal(f)},'PRE_EXEC','NO-GO','C06');
 await checkM('MED07 C07 historial externo dice dos errores aunque ficha dice cero',(f,t)=>{t.historialMetodos[0].fallosConsecutivos=2;t.historialMetodos[0].estado='DETENIDO'},'PRE_EXEC','NO-GO','C07');
 await checkM('MED08 C07 método alternativo no vinculado',(f,t)=>{t.historialMetodos.push({idEncargo:f.id,metodoId:'ANTERIOR',huella:'b'.repeat(64),fallosConsecutivos:2,estado:'DETENIDO'})},'PRE_EXEC','NO-GO','C07');
 await checkM('MED09 C07 alternativa distinta y vinculada',(f,t)=>{t.historialMetodos.push({idEncargo:f.id,metodoId:'ANTERIOR',huella:'b'.repeat(64),fallosConsecutivos:2,estado:'DETENIDO'});f.controlMedular.alternativaDe=['ANTERIOR'];f.controlMedular.justificacionAlternativa='cambio a método determinista';sealM(f)},'PRE_EXEC','GO');
 await checkM('MED10 PRE_EXEC permitido',()=>{},'PRE_EXEC','GO');
 await checkM('MED11 PRE_DELIVERY permitido',()=>{},'PRE_DELIVERY','GO');
 await checkM('MED12 restricciones alteradas',(f,t,o)=>o.restricciones=Buffer.from('otras'),'PRE_DELIVERY','NO-GO','C04');
 await checkM('MED13 sin historial de método',(f,t)=>delete t.historialMetodos,'PRE_EXEC','NO-GO','C07');
 await checkM('MED14 C01 editado tras firma',f=>f.controlMedular.complejidad='MEDIA','PRE_EXEC','NO-GO','Gate de Arranque: firma');
 // Direct Marco with same key alias must not waive independent authorization.
 await checkM('MED15 C06 autocertificacion de excepción directa',(f,t)=>{f.ejecutor='marco';f.gateArranque.firmante='marco';t.autorizadores=[{id:'marco',publicKey:key('marco'),rol:'CONTRAPARTE_MARCO'}];t.ejecutores.push({id:'marco',publicKey:key('marco'),especialidades:['tecnologia']});f.controlMedular.modalidad='DIRECTA_MARCO';f.controlMedular.excepcionDirecta={justificacion:'excepción sintética',alternativaDescartada:'delegación indisponible'};reseal(f)},'PRE_EXEC','NO-GO','C06');
 await checkM('MED16 C05 sin plan previo',f=>{delete f.controlMedular.revisionPlanificada;sealM(f)},'PRE_EXEC','NO-GO','C05');
 await checkM('MED17 C05 plan de revisor comparte llave de autorizador',(f,t)=>{t.revisores[0].publicKey=key('andres')},'PRE_EXEC','NO-GO','C05');
 await checkM('MED18 C05 revisor final distinto al plan firmado',(f,t)=>{t.revisores.push({id:'revisor-alterno',publicKey:generateKeyPairSync('ed25519').publicKey.export({type:'spki',format:'pem'})});f.controlMedular.revisionPlanificada.revisor='revisor-alterno';sealM(f)},'PRE_DELIVERY','NO-GO','C05');
 await checkM('MED19 C03 gasto de ficha contradice costo cero',f=>{f.gastoAdicional=true;f.gastoAutorizado=true;f.evidenciaAutorizacion='firmado sintético';f.costo='CLP 50000';sealM(f)},'PRE_EXEC','NO-GO','C03');
 await checkM('MED20 C07 alias con misma huella de método detenido',(f,t)=>{t.historialMetodos[0].fallosConsecutivos=2;t.historialMetodos[0].estado='DETENIDO';t.historialMetodos.push({idEncargo:f.id,metodoId:'ALIAS',huella:huellaMetodo(f),fallosConsecutivos:0,estado:'HABILITADO'});f.controlMedular.eficiencia.metodoId='ALIAS';f.controlMedular.alternativaDe=['M-CAND-01'];f.controlMedular.justificacionAlternativa='solo nombre distinto';sealM(f)},'PRE_EXEC','NO-GO','C07');
 await checkM('MED21 veto Marco no admitido',(f,t)=>{f.gateArranque.firmante='marco';t.autorizadores=[{id:'marco',publicKey:key('marco'),rol:'CONTRAPARTE_MARCO'}];sealM(f)},'PRE_EXEC','NO-GO','veto previo');
 await checkM('MED22 veto alias misma llave de Marco',(f,t)=>{t.autorizadores=[{id:'andres',publicKey:key('marco'),rol:'CONTRAPARTE_MARCO'}];sealM(f);f.gateArranque.firma=sign(null,receiptBytes('ARRANQUE',[...arrivalFields(f),f.gateArranque.id,f.gateArranque.resultado]),keys.marco.privateKey).toString('base64')},'PRE_EXEC','NO-GO','veto previo');
 await checkM('MED23 veto sin registro de contraparte',(f,t)=>delete t.autorizadores[0].rol,'PRE_EXEC','NO-GO','veto previo');
 await checkM('MED34 C02 especialista registrado no cubre tarea requerida',(f,t)=>t.ejecutores[0].especialidades=['finanzas'],'PRE_EXEC','NO-GO','C02');
 await checkM('MED35 veto contraparte comparte llave de ejecutor',(f,t)=>{t.autorizadores[0].publicKey=key('joel');sealM(f);f.gateArranque.firma=sign(null,receiptBytes('ARRANQUE',[...arrivalFields(f),f.gateArranque.id,f.gateArranque.resultado]),keys.joel.privateKey).toString('base64')},'PRE_EXEC','NO-GO','veto previo');
 await checkM('MED36 plan revisor usa llave de Marco',(f,t)=>t.revisores[0].publicKey=key('marco'),'PRE_EXEC','NO-GO','C05');

 const obs={referencia:ref,artefacto:art,instrucciones:instru,restricciones:restr};
 const log=(name,r,expected,count)=>{assert.equal(r.estado,expected,name+' '+JSON.stringify(r.faltan));tests.push({id:name,esperado:expected,obtenido:r.estado,efectos:count,motivos:r.faltan})};
 let count=0;const countAction=()=>++count;
 let ledger=mkdtempSync(join(mdir,'ledger-'));
 let r=await ejecutarMedular(mbase,'PRE_DELIVERY',mtrust,obs,countAction,ledger);log('MED24 PRE_DELIVERY sin PRE_EXEC bloqueado',r,'NO-GO',count);assert.equal(count,0);
 r=await ejecutarMedular(mbase,'PRE_EXEC',mtrust,obs,countAction,ledger);log('MED25 PRE_EXEC consume autorización',r,'GO',count);assert.equal(count,1);
 r=await ejecutarMedular(mbase,'PRE_EXEC',mtrust,obs,countAction,ledger);log('MED26 replay PRE_EXEC bloqueado',r,'NO-GO',count);assert.equal(count,1);
 r=await ejecutarMedular(mbase,'PRE_DELIVERY',mtrust,obs,countAction,ledger);log('MED27 PRE_DELIVERY después de ejecución',r,'GO',count);assert.equal(count,2);
 const trace=JSON.parse(readFileSync(join(ledger,readdirSync(ledger).find(n=>n.endsWith('.json'))),'utf8')).transiciones;
 assert.deepEqual(trace.map(x=>x.estado),['EXEC_STARTED','EXEC_COMPLETED','DELIVERY_STARTED','DELIVERY_COMPLETED']);
 assert(trace.every(x=>x.contraparte==='andres'&&x.ejecutor==='joel'&&x.revisorPlanificado==='revisor'&&Number.isFinite(Date.parse(x.fechaObservada))));
 assert.equal(trace.at(-1).revisorCierre,'revisor');
 tests.push({id:'MED37 traza legible de actores y fechas en ledger',esperado:'cuatro transiciones y actores correctos',obtenido:'cuatro transiciones y actores correctos',transiciones:trace});

 r=await ejecutarMedular(mbase,'PRE_DELIVERY',mtrust,obs,countAction,ledger);log('MED28 replay PRE_DELIVERY bloqueado',r,'NO-GO',count);assert.equal(count,2);
 ledger=mkdtempSync(join(mdir,'ledger-'));r=await ejecutarMedular(mbase,'PRE_EXEC',mtrust,obs,()=>{throw Error('falla sintética')},ledger);log('MED29 acción fallida sin GO',r,'NO-GO',count);
 r=await ejecutarMedular(mbase,'PRE_EXEC',mtrust,obs,countAction,ledger);log('MED30 no reintento luego de falla',r,'NO-GO',count);assert.equal(count,2);
 ledger=mkdtempSync(join(mdir,'ledger-'));r=await ejecutarMedular(mbase,'PRE_EXEC',mtrust,obs,countAction,ledger);log('MED31 autorización base para prueba alteración',r,'GO',count);assert.equal(count,3);
 const altered=structuredClone(mbase);altered.controlMedular.complejidad='MEDIA';sealM(altered);
 r=await ejecutarMedular(altered,'PRE_DELIVERY',mtrust,obs,countAction,ledger);log('MED32 PRE_DELIVERY Gate distinto al consumido',r,'NO-GO',count);assert.equal(count,3);
 r=await ejecutarMedular(mbase,'PRE_EXEC',mtrust,obs,countAction,undefined);log('MED33 sin ledger no hay efecto',r,'NO-GO',count);assert.equal(count,3);


}finally{rmSync(mdir,{recursive:true,force:true})}
console.log(JSON.stringify({tipo:'prueba aislada sintética; llaves efímeras de fixture, sin casos reales, sin auditoría independiente ni despliegue',node:process.version,total:tests.length,pass:tests.length,tests},null,2));
