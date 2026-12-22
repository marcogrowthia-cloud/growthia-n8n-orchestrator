// Pruebas unitarias del núcleo Q09. Sintéticas: acreditan la lógica, no casos reales ni independencia humana.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as N from '../nucleo.mjs';
import * as D from './demo.mjs';
const P = D.crearPartes(), IDE = D.filasIdentidad(P), REG = D.REFS, ID = 'GRW-20261221-TEST01';
const pre = (s, o = {}) => N.preExec({ solicitud: s, identidades: IDE, referencias: REG, bloqueos: [], ...o });
const no = (r, re) => { assert.equal(r.go, false); assert.match(r.motivos.join(' | '), re); };
const conIde = (id, c) => IDE.map((x) => (x.identidad === id ? { ...x, ...c } : x));
const enc = (o) => D.encargo(ID, P, o);
function enRevision(o) {
  const s = enc(o), r = pre(s); assert.deepEqual(r.motivos, []);
  const resultado = N.canon({ total: 1, neto: 2 }), rh = N.sha256(resultado);
  return { encargo: { solicitud: s, encargo_hash: r.encargo_hash, huella_revisor: r.huella_revisor, resultado_hash: rh, acuse: 'acuse-1', lectura_emitida: '' }, fila: { estado: 'EN_REVISION', resultado },
    rev: { encargo_hash: r.encargo_hash, resultado_hash: rh, acuse: 'acuse-1', referencias: s.control.referencias, criterios_aceptacion: s.criterios_aceptacion } };
}
const entrega = (x, m, o = {}) => N.preDelivery({ mensaje: m, encargo: x.encargo, fila: x.fila, identidades: IDE, referencias: REG, ...o });

test('PRE_EXEC conforme: GO en C01–C07', () => { const r = pre(enc()); assert.deepEqual(r.motivos, []); assert.ok(Object.values(r.controles).every((x) => x === 'GO')); });
test('Gate omitido', () => no(pre(D.solicitudBase(ID)), /Gate omitido/));
test('registros vacíos (instalación nueva): NO-GO', () => no(pre(enc(), { identidades: [], referencias: [] }), /no registrada/));
test('campo de control extra o faltante', () => { no(pre(enc({ control: { forzar: true } })), /no permitido: forzar/); no(pre(enc({ control: { metodo: undefined } })), /falta control.metodo/); });
test('Gate vencido, futuro o demasiado largo', () => {
  const t = Date.now(), i = (d) => new Date(t + d).toISOString();
  no(pre(enc({ control: { emitido: i(-7200e3), vence: i(-1) } })), /VENCIDO/); no(pre(enc({ control: { emitido: i(3600e3), vence: i(7200e3) } })), /futuro/); no(pre(enc({ control: { vence: i(30 * 3600e3) } })), /24 horas/); });
test('C01 sin clasificación, sin justificación o con otro responsable', () => {
  const c = D.conControl(D.solicitudBase(ID)).control.clasificacion;
  no(pre(enc({ control: { clasificacion: null } })), /C01/); no(pre(enc({ control: { clasificacion: { ...c, justificacion_seleccion: 'corta' } } })), /C01/); no(pre(enc({ control: { clasificacion: { ...c, responsable: 'OTRO' } } })), /C01/); });
test('C02 delegación ficticia: sin firma del ejecutor, firmada por el orquestador, sesión o clave compartida', () => {
  const s = enc(); delete s.control.firmas.ejecutor; no(pre(s), /C02: firma de ejecutor/);
  no(pre(enc({ claves: { ejecutor: 'DEMO-ORQUESTADOR' } })), /C02: firma de ejecutor/);
  no(pre(enc({ control: { ejecutor: { identidad: 'DEMO-EJECUTOR', sesion: 'sesion-orquestador-1' } } })), /comparten sesión/);
  no(pre(enc({ claves: { ejecutor: 'DEMO-ORQUESTADOR' } }), { identidades: conIde('DEMO-EJECUTOR', { clave_publica: IDE[0].clave_publica }) }), /también pertenece a otra identidad/); });
test('C02 ejecutor no registrado, suspendido o sin la especialidad', () => {
  no(pre(enc(), { identidades: IDE.filter((x) => x.identidad !== 'DEMO-EJECUTOR') }), /no registrada/); no(pre(enc(), { identidades: conIde('DEMO-EJECUTOR', { estado: 'SUSPENDIDA' }) }), /SUSPENDIDA/); no(pre(enc(), { identidades: conIde('DEMO-EJECUTOR', { especialidades: 'finanzas' }) }), /especialidad/); });
test('identidad dada de alta por alguien que no es Miguel', () => no(pre(enc(), { identidades: conIde('DEMO-REVISOR', { registrada_por: 'Marco' }) }), /sin alta autorizada/));
test('identidades DEMO- fuera de proyectos DEMO-', () => no(pre(enc({ extra: { proyecto: 'CLIENTE-X' } })), /fuera de un proyecto DEMO/));
test('C03 gasto: cualquier monto supera el presupuesto adicional 0, o se oculta', () => {
  no(pre(enc({ extra: { costos: { monto_estimado: 1, moneda: 'CLP' } } })), /GASTO no autorizado/);
  const m = D.conControl(D.solicitudBase(ID)).control.metodo; no(pre(enc({ control: { metodo: { ...m, costo_adicional: 500 } } })), /GASTO/); no(pre(enc({ control: { metodo: { ...m, creditos: { estado: 'NO_VISIBLE' } } } })), /créditos/); });
test('C03 verificador canónico NO-GO y ficha de otro encargo', () => { const f = D.conControl(D.solicitudBase(ID)).control.ficha; no(pre(enc({ control: { ficha: { ...f, inventario: '' } } })), /canónico NO-GO: inventario/); no(pre(enc({ control: { ficha: { ...f, id: 'OTRO' } } })), /otro encargo/); });
test('C04 referencia alterada, no registrada o sin instrucciones fijadas', () => {
  const r = D.conControl(D.solicitudBase(ID)).control.referencias;
  no(pre(enc({ control: { referencias: [{ ...r[0], sha256: 'a'.repeat(64) }, r[1], r[2]] } })), /ALTERADA/); no(pre(enc(), { referencias: REG.map((x, i) => (i ? x : { ...x, sha256: 'b'.repeat(64) })) }), /ALTERADA/); no(pre(enc({ control: { referencias: [r[0]] } })), /tipo INSTRUCCIONES/); });
test('C05 revisor = ejecutor, alias del ejecutor o rol inadecuado', () => {
  no(pre(enc({ control: { revisor: { identidad: 'DEMO-EJECUTOR' } } })), /se exige REVISOR/); no(pre(enc({ control: { revisor: { identidad: 'DEMO-EJECUTOR-ALIAS' } } })), /mismo controlador real/); });
test('C05 veto: sin contraparte, contraparte suplantada, firma anterior a la delegación, contraparte = revisor', () => {
  let s = enc(); delete s.control.firmas.contraparte; no(pre(s), /C05: firma de contraparte/); no(pre(enc({ claves: { contraparte: 'DEMO-ORQUESTADOR' } })), /C05: firma de contraparte/);
  s = enc(); s.control.firmas.contraparte = N.firmar(D.privada(P, 'DEMO-CONTRAPARTE'), 'PRE_EXEC', 'CONTRAPARTE', ID, N.hashEncargo(s)); no(pre(s), /C05: firma de contraparte/);
  no(pre(enc(), { identidades: conIde('DEMO-CONTRAPARTE', { controlador: 'Demo-Entidad-A ' }) }), /mismo controlador real/);
  // cada identidad tiene un solo rol, y una clave no puede servir a dos identidades
  no(pre(enc({ control: { revisor: { identidad: 'DEMO-CONTRAPARTE' } } })), /se exige REVISOR/);
  no(pre(enc(), { identidades: conIde('DEMO-REVISOR', { clave_publica: IDE.find((x) => x.identidad === 'DEMO-CONTRAPARTE').clave_publica }) }), /también pertenece a otra identidad/); });
test('C06 ejecución directa del orquestador: exige justificación; con ella, GO', () => {
  const c = D.conControl(D.solicitudBase(ID)).control.clasificacion, base = { ejecutor: { identidad: 'DEMO-ORQUESTADOR', sesion: 'sesion-orquestador-1' }, clasificacion: { ...c, responsable: 'DEMO-ORQUESTADOR' } };
  no(pre(enc({ control: base })), /C06/); assert.deepEqual(pre(enc({ control: { ...base, excepcion_directa: { justificacion: 'Ningún especialista registrado estaba disponible hoy', alternativa_descartada: 'Esperar al ejecutor' } } })).motivos, []);
  no(pre(enc({ control: { excepcion_directa: { justificacion: 'x'.repeat(40), alternativa_descartada: 'y'.repeat(20) } } })), /C06/); });
test('C07 primer fallo exige corrección; segundo equivalente bloquea; solo Miguel libera', () => {
  const f1 = N.registrarFallo('Error 500 en fila 12', []); assert.equal(f1.estado, 'ABIERTO');
  const f2 = N.registrarFallo('Error 503 en fila 99', [f1]); assert.equal(f2.estado, 'BLOQUEADO'); assert.equal(N.registrarFallo('Otro problema distinto', [f1]).estado, 'ABIERTO');
  const corr = { error_previo: 'GRW-20261221-PREV', causa_raiz: 'La fila tenía un precio vacío', cambio: 'Se completó el precio antes de enviar' };
  const b1 = [{ ...f1, ultima_solicitud: 'GRW-20261221-PREV' }], b2 = [{ ...f2, ultima_solicitud: 'GRW-20261221-PREV' }];
  no(pre(enc(), { bloqueos: b1 }), /sin corregir/); assert.deepEqual(pre(enc({ control: { correccion: corr } }), { bloqueos: b1 }).motivos, []); no(pre(enc({ control: { correccion: corr } }), { bloqueos: b2 }), /BLOQUEADO/);
  no(pre(enc(), { bloqueos: [{ ...b2[0], estado: 'LIBERADO', liberado_por: 'Marco' }] }), /BLOQUEADO/); assert.deepEqual(pre(enc(), { bloqueos: [{ ...b2[0], estado: 'LIBERADO', liberado_por: 'Miguel' }] }).motivos, []); });
test('autorización reutilizada: firmas de un encargo no sirven para otro id ni para otro contenido', () => {
  const s = enc(), o = structuredClone(s); o.id_solicitud = o.control.ficha.id = 'GRW-20261221-TEST02'; no(pre(o), /firma de orquestador.*firma de ejecutor.*firma de contraparte/);
  const q = structuredClone(s); q.parametros.items[0].cantidad = 999; no(pre(q), /inválida para este encargo/); });

test('lectura: el revisor designado lee; nadie más, ni con lectura reutilizada o antigua', () => {
  const x = enRevision(), l = (m, o = {}) => N.lecturaRevision({ mensaje: m, encargo: x.encargo, fila: x.fila, identidades: IDE, ...o });
  const m = D.lectura(ID, P); assert.deepEqual(l(m).motivos, []);
  no(l(D.lectura(ID, P, { revisor: 'DEMO-REVISOR-2' })), /no es el revisor designado/); no(l(D.lectura(ID, P, { clave: 'DEMO-EJECUTOR' })), /firma del revisor/); no(l(D.lectura(ID, P, { sesion: 'sesion-ejecutor-1' })), /sesión del ejecutor/);
  no(l(D.lectura(ID, P, { emitido: new Date(Date.now() - 3600e3).toISOString() })), /15 minutos/); no(l(m, { encargo: { ...x.encargo, lectura_emitida: m.emitido } }), /REUTILIZADA/); no(l(m, { encargo: null, fila: null }), /no existe un encargo/); });
test('PRE_DELIVERY conforme: ACEPTAR y RECHAZAR', () => { const x = enRevision(); assert.deepEqual(entrega(x, D.dictamen(ID, x.rev, P)).motivos, []); const r = entrega(x, D.dictamen(ID, x.rev, P, { cambios: { decision: 'RECHAZAR', criterios: [], motivo: 'El total no coincide con el recálculo' } })); assert.equal(r.go, true); assert.equal(r.decision, 'RECHAZAR'); });
test('entrega sin aceptación, sin lectura o con acuse ajeno', () => { const x = enRevision(); no(entrega(x, { ...D.dictamen(ID, x.rev, P), decision: undefined }), /decision debe ser/); no(entrega({ ...x, encargo: { ...x.encargo, acuse: '' } }, D.dictamen(ID, x.rev, P)), /acuse/); no(entrega(x, D.dictamen(ID, x.rev, P, { cambios: { acuse: 'otro' } })), /acuse/); });
test('autocertificación: ejecutor, alias u otro revisor firman el dictamen', () => { const x = enRevision();
  no(entrega(x, D.dictamen(ID, x.rev, P, { clave: 'DEMO-EJECUTOR' })), /firma del revisor/); no(entrega(x, D.dictamen(ID, x.rev, P, { revisor: 'DEMO-EJECUTOR' })), /se exige REVISOR/); no(entrega(x, D.dictamen(ID, x.rev, P, { revisor: 'DEMO-EJECUTOR-ALIAS' })), /mismo controlador real/); no(entrega(x, D.dictamen(ID, x.rev, P, { revisor: 'DEMO-REVISOR-2' })), /no es el revisor designado/); });
test('cierre sin evidencia: sin criterios, criterio omitido, incumplido o con hash desconocido', () => { const x = enRevision(), b = D.dictamen(ID, x.rev, P).criterios, d = (criterios) => D.dictamen(ID, x.rev, P, { cambios: { criterios } });
  no(entrega(x, d([])), /CIERRE SIN EVIDENCIA/); no(entrega(x, d([b[0]])), /no cubre exactamente/); no(entrega(x, d([b[0], { ...b[1], cumple: false }])), /no cumplido/); no(entrega(x, d([b[0], { ...b[1], evidencia: { descripcion: 'captura de pantalla', sha256: 'c'.repeat(64) } }])), /SIN EVIDENCIA verificable/); no(entrega(x, D.dictamen(ID, x.rev, P, { cambios: { cierre: undefined } })), /bloque de cierre/); });
test('alteraciones tras PRE_EXEC: resultado, encargo, referencia y clave del revisor', () => { const x = enRevision(), m = D.dictamen(ID, x.rev, P);
  no(entrega({ ...x, fila: { ...x.fila, resultado: '{"total":9}' } }, m), /resultado guardado fue ALTERADO/); const s = structuredClone(x.encargo.solicitud); s.criterios_aceptacion = ['Nada']; no(entrega({ ...x, encargo: { ...x.encargo, solicitud: s } }, m), /encargo guardado fue ALTERADO/);
  no(entrega(x, m, { referencias: REG.map((r, i) => (i ? r : { ...r, version: 'v2', sha256: 'd'.repeat(64) })) }), /ALTERADA/); no(entrega({ ...x, encargo: { ...x.encargo, huella_revisor: 'e'.repeat(64) } }, m), /clave del revisor cambió/); });
test('dictamen reutilizado: el encargo ya no está en revisión', () => { const x = enRevision(); no(entrega({ ...x, fila: { ...x.fila, estado: 'ENTREGADA' } }, D.dictamen(ID, x.rev, P)), /no está en revisión/); });
test('bitácora encadenada: detecta edición, borrado y reordenamiento', () => { const f = []; for (let i = 0; i < 4; i++) f.push(N.eslabon(f.at(-1), { request_id: ID, transicion: 'T' + i, actor: 'a', sesion: 's', datos: { i }, execution_id: i, fecha: '2026-12-21T00:00:00Z' }));
  assert.equal(N.verificarCadena(f).ok, true); assert.equal(N.verificarCadena(f.map((x, i) => (i === 1 ? { ...x, actor: 'b' } : x))).ok, false); assert.equal(N.verificarCadena(f.filter((_, i) => i !== 2)).ok, false); });
test('clase del caso: una simulación nunca es REAL', () => { const a = { clase: 'REAL', aprobado_por: 'Miguel' }; assert.equal(N.claseCaso(a, { alcance: 'datos_ficticios', proyecto: 'X' }, 'drive'), 'SIMULACION'); assert.equal(N.claseCaso(a, { alcance: 'datos_reales', proyecto: 'DEMO-X' }, 'drive'), 'SIMULACION'); assert.equal(N.claseCaso(a, { alcance: 'datos_reales', proyecto: 'X' }, 'prueba_local'), 'SIMULACION'); });
