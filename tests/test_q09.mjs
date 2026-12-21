// Q09 de punta a punta contra n8n real y aislado: PRE_EXEC, retención, lectura del revisor y PRE_DELIVERY.
// Uso: node tests/test_q09.mjs <url> <secrets> <salida.json>   (ejecutar antes tests/test_gate.py: siembra autorizaciones e identidades DEMO-)
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as N from '../control/nucleo.mjs';
import * as D from '../control/pruebas/demo.mjs';
const [URL_, SEC, OUT] = process.argv.slice(2), sec = (f) => readFileSync(join(SEC, f), 'utf8').trim(), st = JSON.parse(sec('state.json'));
const P = D.crearPartes(join(SEC, 'demo-partes.json')), CORRIDA = Date.now().toString(36).toUpperCase().slice(-6);
const id = (x) => `GRW-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${CORRIDA}${x}`;
const post = async (ruta, token, cuerpo) => { const r = await fetch(`${URL_}/webhook/${ruta}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-GrowthIA-Token': token }, body: JSON.stringify(cuerpo) }); const t = await r.text(); try { return JSON.parse(t); } catch { return { estado: `HTTP ${r.status}`, errores: [t.slice(0, 200)] }; } };
const ejecutar = (solicitud) => post('growthia-orq-pruebas', sec('webhook_pruebas.token'), { solicitud });
const revisar = (mensaje, token = sec('webhook_revision.token')) => post('growthia-revision', token, { mensaje });
let cookie = '', clave;
const rest = async (m, p, b) => { const r = await fetch(URL_ + p, { method: m, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: b && JSON.stringify(b) }); const c = r.headers.getSetCookie().find((x) => x.startsWith('n8n-auth=')); if (c) cookie = c.split(';')[0]; const j = await r.json(); if (!r.ok) throw new Error(`${p} ${r.status}`); return j.data ?? j; };
const api = async (m, p, b) => { const r = await fetch(`${URL_}/api/v1${p}`, { method: m, headers: { 'Content-Type': 'application/json', 'X-N8N-API-KEY': clave.rawApiKey }, body: b && JSON.stringify(b) }); const j = await r.json(); if (!r.ok) throw new Error(`${m} ${p} ${r.status} ${JSON.stringify(j)}`); return j; };
const filas = async (t) => { let out = [], cursor = ''; do { const j = await api('GET', `/data-tables/${st.tables[t]}/rows?limit=100${cursor && `&cursor=${encodeURIComponent(cursor)}`}`); out = out.concat(j.data); cursor = j.nextCursor || ''; } while (cursor); return out; };
const cambiar = (t, col, val, data) => api('PATCH', `/data-tables/${st.tables[t]}/rows/update`, { filter: { type: 'and', filters: [{ columnName: col, condition: 'eq', value: val }] }, data });
const R = [];
async function caso(prueba, esperado, porque, r) {
  const ok = r.estado === esperado && (!porque || porque.test((r.errores || []).join(' | '))) && (['ENTREGADA', 'LECTURA_OK'].includes(esperado) ? !!r.resultado : !r.resultado);
  R.push({ prueba, esperado, obtenido: r.estado, ok, motivos: r.errores, resultado_expuesto: !!r.resultado }); console.log(`${ok ? 'OK ' : 'FALLA'} | ${prueba} | ${r.estado} | ${(r.errores || []).join('; ').slice(0, 200)}`); return r;
}
const comprobar = (prueba, ok, detalle) => { R.push({ prueba, ok, detalle }); console.log(`${ok ? 'OK ' : 'FALLA'} | ${prueba} | ${detalle}`); };
await rest('POST', '/rest/login', { emailOrLdapLoginId: sec('owner.email'), password: sec('owner.pw') });
clave = await rest('POST', '/rest/api-keys', { label: 'pruebas-q09', scopes: ['dataTableRow:read', 'dataTableRow:create', 'dataTableRow:update'], expiresAt: Math.floor(Date.now() / 1000) + 3600 });
try {
  const AUT = `AUT-Q09-${CORRIDA}`, A = { auth_id: AUT, proyecto: 'DEMO-PRUEBAS', workflows: 'resumen_ventas', canales: 'prueba_local', alcance: 'datos_ficticios', monto_max: 0, moneda: 'CLP', usos_max: 50, usos: 0, expira: new Date(Date.now() + 864e5).toISOString(), estado: 'ACTIVA', aprobado_por: 'Miguel' };
  const Q = `DEMO-Q-${CORRIDA}`, proyectos = [Q, 'DEMO-JAZONE', 'DEMO-SERVIA', `DEMO-F-${CORRIDA}`];
  await api('POST', `/data-tables/${st.tables.orq_autorizaciones}/rows`, { returnType: 'count', data: proyectos.map((proyecto, i) => ({ ...A, proyecto, auth_id: i ? `${AUT}-${i}` : AUT })) });
  const enc = (x, o = {}) => D.encargo(id(x), P, { ...o, extra: { proyecto: Q, autorizacion: { auth_id: AUT }, ...o.extra } });
  // Recorrido completo
  const s1 = enc('A'); const r1 = await caso('P1 Encargo conforme: se ejecuta y se retiene', 'EN_REVISION', null, await ejecutar(s1));
  const L = await caso('P2 El revisor designado lee el resultado', 'LECTURA_OK', null, await revisar(D.lectura(s1.id_solicitud, P)));
  // 1 Gate omitido
  const sin = enc('B'); delete sin.control; await caso('N1 Gate omitido', 'RECHAZADA', /Gate omitido/, await ejecutar(sin));
  await caso('N1b Protocolo anterior sin control (GROWTHIA-ORQ/1)', 'RECHAZADA', /Gate omitido/, await ejecutar({ ...sin, id_solicitud: id('B2'), protocolo: 'GROWTHIA-ORQ/1' }));
  // 2 Referencia alterada
  const refs = structuredClone(s1.control.referencias); refs[0].sha256 = 'a'.repeat(64);
  await caso('N2 Referencia alterada antes de ejecutar', 'RECHAZADA', /C04.*ALTERADA/, await ejecutar(enc('C', { control: { referencias: refs } })));
  await cambiar('orq_referencias', 'ref_id', 'DEMO-REF-MAESTRO', { sha256: 'b'.repeat(64) });
  await caso('N2b Referencia cambiada entre ejecución y entrega', 'RECHAZADA', /C04.*ALTERADA/, await revisar(D.dictamen(s1.id_solicitud, L.revision, P)));
  await cambiar('orq_referencias', 'ref_id', 'DEMO-REF-MAESTRO', { sha256: D.REFS[0].sha256 });
  // 3 Revisor idéntico al ejecutor
  await caso('N3 Revisor designado = ejecutor', 'RECHAZADA', /C05/, await ejecutar(enc('D', { control: { revisor: { identidad: 'DEMO-EJECUTOR' } } })));
  await caso('N3b Ejecutor con otro nombre, rol y clave', 'RECHAZADA', /mismo controlador real/, await ejecutar(enc('E', { control: { revisor: { identidad: 'DEMO-EJECUTOR-ALIAS' } } })));
  await caso('N3c El ejecutor firma el dictamen', 'RECHAZADA', /firma del revisor/, await revisar(D.dictamen(s1.id_solicitud, L.revision, P, { clave: 'DEMO-EJECUTOR' })));
  // Delegación ficticia
  await caso('N3d Delegación ficticia: el orquestador firma por el ejecutor', 'RECHAZADA', /C02: firma de ejecutor/, await ejecutar(enc('F', { claves: { ejecutor: 'DEMO-ORQUESTADOR' } })));
  // 4 Autorización reutilizada
  const reu = structuredClone(s1); reu.id_solicitud = reu.control.ficha.id = id('G'); await caso('N4 Firmas de un encargo anterior en otro nuevo', 'RECHAZADA', /firma de contraparte/, await ejecutar(reu));
  await caso('N4b Reenvío del mismo encargo aprobado', 'RECHAZADA', /DUPLICADA/, await ejecutar(s1));
  // 6 Cierre sin evidencia y 7 entrega sin aceptación
  await caso('N6 Cierre sin evidencia', 'RECHAZADA', /CIERRE SIN EVIDENCIA/, await revisar(D.dictamen(s1.id_solicitud, L.revision, P, { cambios: { criterios: [] } })));
  await caso('N6b Evidencia no verificable (hash desconocido)', 'RECHAZADA', /SIN EVIDENCIA verificable/, await revisar(D.dictamen(s1.id_solicitud, L.revision, P, { cambios: { criterios: L.revision.criterios_aceptacion.map((criterio) => ({ criterio, cumple: true, evidencia: { descripcion: 'captura inventada', sha256: 'c'.repeat(64) } })) } })));
  const s2 = enc('H'); const r2 = await ejecutar(s2);
  await caso('N7 Entrega sin que el revisor haya leído', 'RECHAZADA', /acuse/, await revisar(D.dictamen(s2.id_solicitud, { ...L.revision, encargo_hash: r2.evidencias.encargo_hash, resultado_hash: r2.evidencias.resultado_hash }, P)));
  await caso('N7b Entrega sin decisión de aceptar', 'RECHAZADA', /decision debe ser/, await revisar(D.dictamen(s1.id_solicitud, L.revision, P, { cambios: { decision: 'PENDIENTE' } })));
  await caso('N7c Canal del revisor sin su token', 'HTTP 403', null, await revisar(D.lectura(s1.id_solicitud, P), sec('webhook_pruebas.token')));
  // 8 Gasto
  await caso('N8 Gasto no autorizado', 'RECHAZADA', /GASTO no autorizado/, await ejecutar(enc('J', { extra: { costos: { monto_estimado: 1000, moneda: 'CLP' } } })));
  const m = s1.control.metodo; await caso('N8b Gasto oculto en el método', 'RECHAZADA', /GASTO/, await ejecutar(enc('K', { control: { metodo: { ...m, costo_adicional: 1000 } } })));
  // Entrega conforme y reutilización del dictamen
  const dic = D.dictamen(s1.id_solicitud, L.revision, P); await caso('P3 Entrega con dictamen válido', 'ENTREGADA', null, await revisar(dic));
  await caso('N4c Dictamen reutilizado', 'RECHAZADA', /no está en revisión/, await revisar(dic));
  // 5 Segundo error equivalente, en un proyecto propio
  const F = proyectos[3], fallo = (x, n, control) => enc(x, { control, extra: { proyecto: F, autorizacion: { auth_id: `${AUT}-3` }, parametros: { ...s1.parametros, fallo_prueba: `fila ${n} sin precio` } } });
  const f1 = fallo('M', 12); await caso('N5 Primer fallo', 'ERROR', /primer fallo/, await ejecutar(f1));
  await caso('N5b Reintento sin corrección', 'RECHAZADA', /C07.*sin corregir/, await ejecutar(fallo('N', 12)));
  const correccion = (p) => ({ correccion: { error_previo: p, causa_raiz: 'Faltaba el precio en una fila', cambio: 'Se completó el precio faltante' } });
  await caso('N5c Segundo error equivalente (cambia el número de fila)', 'ERROR', /BLOQUEADO/, await ejecutar(fallo('O', 99, correccion(f1.id_solicitud))));
  await caso('N5d Tercer intento, ya con parámetros sanos', 'RECHAZADA', /C07.*BLOQUEADO/, await ejecutar(enc('Q', { control: correccion(id('O')), extra: { proyecto: F, autorizacion: { auth_id: `${AUT}-3` } } })));
  // Rechazo efectivo del revisor
  const l2 = await revisar(D.lectura(s2.id_solicitud, P));
  // Resultado alterado directamente en la tabla
  const orig = (await filas('orq_solicitudes')).find((x) => x.request_id === s2.id_solicitud).resultado; await cambiar('orq_solicitudes', 'request_id', s2.id_solicitud, { resultado: '{"total":1}' });
  await caso('N9 Resultado alterado en la tabla antes de entregar', 'RECHAZADA', /ALTERADO/, await revisar(D.dictamen(s2.id_solicitud, l2.revision, P))); await cambiar('orq_solicitudes', 'request_id', s2.id_solicitud, { resultado: orig });
  // Continuidad: los casos aislados siguen operando pese al bloqueo de otro proyecto
  for (const [i, pr] of [[1, 'DEMO-JAZONE'], [2, 'DEMO-SERVIA']]) {
    const c = JSON.parse(readFileSync(new URL(`../validacion/${pr}.json`, import.meta.url), 'utf8')), s = enc(`V${i}`, { extra: { ...c.solicitud, proyecto: pr, autorizacion: { auth_id: `${AUT}-${i}` } } });
    await caso(`V${i} ${pr}: ejecución aislada con datos ficticios`, 'EN_REVISION', null, await ejecutar(s));
    const l = await revisar(D.lectura(s.id_solicitud, P)); comprobar(`V${i}b ${pr}: total esperado ${c.total_esperado}`, l.resultado?.total === c.total_esperado, `obtenido ${l.resultado?.total}`);
    const e = await caso(`V${i}c ${pr}: entrega con dictamen`, 'ENTREGADA', null, await revisar(D.dictamen(s.id_solicitud, l.revision, P))); comprobar(`V${i}d ${pr}: contabilizado como simulación`, e.evidencias.clase === 'SIMULACION', e.evidencias.clase);
  }
  await caso('N10 El revisor rechaza: no hay entrega', 'RECHAZADA_REVISION', /Rechazada por el revisor/, await revisar(D.dictamen(s2.id_solicitud, l2.revision, P, { cambios: { decision: 'RECHAZAR', motivo: 'El desglose no sirve para el destinatario' } })));
  await caso('N10b Aceptar después de un rechazo', 'RECHAZADA', /no está en revisión/, await revisar(D.dictamen(s2.id_solicitud, l2.revision, P)));
  await caso('N10c Nuevo encargo sin corregir lo rechazado', 'RECHAZADA', /sin corregir/, await ejecutar(enc('R')));
  // Recuperación tras interrupción: la autorización se vuelve a verificar
  const s3 = enc('S', { control: correccion(s2.id_solicitud) }); await caso('P4 Encargo con corrección declarada', 'EN_REVISION', null, await ejecutar(s3));
  await cambiar('orq_solicitudes', 'request_id', s3.id_solicitud, { estado: 'EN_PROCESO', actualizada: new Date(Date.now() - 300e3).toISOString() }); await cambiar('orq_autorizaciones', 'auth_id', AUT, { estado: 'SUSPENDIDA' });
  await caso('N11 Recuperación con autorización suspendida entretanto', 'RECHAZADA', /SUSPENDIDA/, await ejecutar(s3)); await cambiar('orq_autorizaciones', 'auth_id', AUT, { estado: 'ACTIVA' });
  // Bitácora y contador
  const led = await filas('orq_ledger'), v = N.verificarCadena(led); comprobar('B1 Bitácora encadenada íntegra', v.ok, `${v.total} eslabones; ${v.fallas.slice(0, 3).join(', ')}`);
  const t1 = led.filter((x) => x.request_id === s1.id_solicitud).sort((a, b) => a.seq - b.seq).map((x) => x.transicion); comprobar('B2 Orden de transiciones del caso entregado', t1[0] === 'PRE_EXEC_GO' && t1[1] === 'EJECUTADA_RETENIDA' && t1.indexOf('LECTURA_REVISION') < t1.indexOf('PRE_DELIVERY_GO'), t1.join(' > '));
  const reales = (await filas('orq_control')).filter((x) => x.clase === 'REAL').length; comprobar('B3 Casos reales contabilizados', reales === 0, `${reales} (esperado 0: todo es simulación)`);
} finally { await rest('DELETE', `/rest/api-keys/${clave.id}`); }
const ok = R.filter((x) => x.ok).length;
writeFileSync(OUT, JSON.stringify({ tipo: 'pruebas sintéticas con identidades DEMO-; no son casos reales ni revisión independiente', n8n: '2.49.9', fecha: new Date().toISOString(), total: R.length, pass: ok, resultados: R }, null, 1));
console.log(`${ok}/${R.length} como se esperaba`); process.exitCode = ok === R.length ? 0 : 1;
